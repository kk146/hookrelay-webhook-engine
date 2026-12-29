# HookRelay — Webhook Delivery Engine

Resilient webhook delivery engine demonstrating distributed-systems reliability patterns.

## Features
- HMAC-SHA256 payload signing & timing-safe verification
- Idempotency key deduplication
- Exponential backoff retry calculation with jitter
- Dead-letter queue (DLQ) and manual replay

## Test
```bash
npm test
```
