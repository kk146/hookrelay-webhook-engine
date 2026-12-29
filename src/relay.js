import crypto from 'node:crypto';

export function signPayload(payload, secret) {
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

export function verifySignature(payload, signature, secret) {
  const expected = signPayload(payload, secret);
  const a = Buffer.from(signature, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function computeBackoffMs(attempt, baseMs = 500) {
  return Math.min(30_000, baseMs * 2 ** Math.max(0, attempt - 1));
}

export function createWebhookRelay({ secret, maxAttempts = 3, sender }) {
  const seenKeys = new Set();
  const delivered = [];
  const deadLetter = [];

  return {
    async enqueue({ idempotencyKey, url, payload }) {
      if (seenKeys.has(idempotencyKey)) {
        return { duplicate: true, delivered: false };
      }
      seenKeys.add(idempotencyKey);
      const body = JSON.stringify(payload);
      const signature = signPayload(body, secret);
      const attempts = [];

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        const res = await sender({ url, body, headers: { 'x-hookrelay-signature': signature } });
        attempts.push({ attempt, status: res.status, backoffMs: res.status < 300 ? 0 : computeBackoffMs(attempt) });
        if (res.status >= 200 && res.status < 300) {
          const rec = { idempotencyKey, url, payload, attempts };
          delivered.push(rec);
          return { duplicate: false, delivered: true, attempts };
        }
      }

      const failed = { idempotencyKey, url, payload, attempts };
      deadLetter.push(failed);
      return { duplicate: false, delivered: false, deadLettered: true, attempts };
    },
    async replayDeadLetters() {
      const batch = deadLetter.splice(0, deadLetter.length);
      const results = [];
      for (const item of batch) {
        seenKeys.delete(item.idempotencyKey);
        results.push(await this.enqueue(item));
      }
      return results;
    },
    getStats: () => ({ delivered: delivered.length, deadLetter: deadLetter.length }),
  };
}
