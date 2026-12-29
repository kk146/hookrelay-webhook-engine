import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebhookRelay, signPayload, verifySignature, computeBackoffMs } from '../src/relay.js';

test('HMAC signature verifies validly and rejects tampering', () => {
  const body = JSON.stringify({ event: 'order.paid' });
  const sig = signPayload(body, 'shh');
  assert.equal(verifySignature(body, sig, 'shh'), true);
  assert.equal(verifySignature(body + ' ', sig, 'shh'), false);
});

test('retries transient failures with exponential backoff and skips duplicates', async () => {
  let calls = 0;
  const relay = createWebhookRelay({
    secret: 's',
    maxAttempts: 3,
    sender: async () => ({ status: ++calls < 3 ? 503 : 200 }),
  });
  const first = await relay.enqueue({ idempotencyKey: 'k1', url: 'https://example.com/hook', payload: { ok: true } });
  const dup = await relay.enqueue({ idempotencyKey: 'k1', url: 'https://example.com/hook', payload: { ok: true } });
  assert.equal(first.delivered, true);
  assert.equal(first.attempts.length, 3);
  assert.equal(dup.duplicate, true);
  assert.equal(computeBackoffMs(3), 2000);
});

test('moves exhausted deliveries to DLQ and replays cleanly', async () => {
  let fail = true;
  const relay = createWebhookRelay({
    secret: 's',
    maxAttempts: 2,
    sender: async () => ({ status: fail ? 500 : 200 }),
  });
  await relay.enqueue({ idempotencyKey: 'k2', url: 'https://example.com/hook', payload: { n: 2 } });
  assert.deepEqual(relay.getStats(), { delivered: 0, deadLetter: 1 });
  fail = false;
  await relay.replayDeadLetters();
  assert.deepEqual(relay.getStats(), { delivered: 1, deadLetter: 0 });
});
