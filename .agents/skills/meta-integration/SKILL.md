---
name: meta-integration
description: Use for anything involving Meta APIs (Marketing API ads, WhatsApp Cloud API, Instagram/Messenger messaging, webhooks, OAuth tokens) — enforces adapter + mock pattern, webhook security, token handling and dev-mode limits.
---

# Meta integration rules

## Pattern
- Define an interface in `src/integrations/meta/types.ts` (e.g. `AdsProvider`, `MessagingProvider`).
- Provide `real.ts` and `mock.ts`; `index.ts` picks based on `USE_MOCK_PROVIDERS`.
- The mock must return realistic data (varied performance, 24h-window behaviour) so demos work offline.

## Security
- Webhooks: handle the GET verification challenge with `META_VERIFY_TOKEN`; on POST verify `X-Hub-Signature-256` (HMAC-SHA256 of the raw body with the app secret) **before** parsing. Reject otherwise.
- Store access tokens encrypted at rest; never log tokens or full payloads containing personal data.
- Use the pinned `META_GRAPH_VERSION` env value in every URL.

## Behaviour
- Never invent endpoints, fields or permissions. Read the official Meta developer docs for the pinned version; if unsure, stop and say so.
- Ask only for the minimum permissions per feature (over-requesting causes review rejection).
- While the app is in development mode, calls only work for assets where the connected user has a role. Surface a clear "dev mode" notice in the UI instead of failing silently.
- WhatsApp: free-form replies are only allowed within 24 hours of the customer's last message; otherwise use an approved template. Enforce this in the service layer.
- Handle Graph API errors and rate limits with backoff; make webhook processing idempotent (dedupe by message id).
- Campaign creation always starts **PAUSED**.
