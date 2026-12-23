import { createHmac, timingSafeEqual } from 'node:crypto'

export type WebhookChallengeResult =
  | { ok: true; challenge: string }
  | { ok: false; status: 403 | 503; error: string }

export type WebhookSignatureResult =
  | { ok: true }
  | { ok: false; status: 401 | 503; error: string }

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

/**
 * Verifies Meta's GET webhook handshake (`hub.mode`, `hub.verify_token`, `hub.challenge`).
 * Fails closed if `META_WEBHOOK_VERIFY_TOKEN` is not configured.
 */
export function verifyMetaWebhookChallenge(
  searchParams: URLSearchParams,
  expectedVerifyToken: string | undefined
): WebhookChallengeResult {
  const expected = expectedVerifyToken?.trim()
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error: 'Webhook verify token is not configured.',
    }
  }

  const mode = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  if (mode !== 'subscribe' || !token || !challenge) {
    return {
      ok: false,
      status: 403,
      error: 'Invalid webhook verification parameters.',
    }
  }

  if (!constantTimeEquals(token, expected)) {
    return {
      ok: false,
      status: 403,
      error: 'Webhook verify token mismatch.',
    }
  }

  return { ok: true, challenge }
}

/**
 * Verifies Meta's `X-Hub-Signature-256` HMAC-SHA256 header against the raw request body.
 * Must be called BEFORE JSON parsing. Fails closed if `META_APP_SECRET` is unset.
 */
export function verifyMetaWebhookSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  appSecret: string | undefined
): WebhookSignatureResult {
  const secret = appSecret?.trim()
  if (!secret) {
    return {
      ok: false,
      status: 503,
      error: 'Meta app secret is not configured.',
    }
  }

  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return {
      ok: false,
      status: 401,
      error: 'Missing or malformed X-Hub-Signature-256 header.',
    }
  }

  const providedHex = signatureHeader.slice('sha256='.length).trim().toLowerCase()
  if (!/^[a-f0-9]{64}$/.test(providedHex)) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid X-Hub-Signature-256 format.',
    }
  }

  const payloadBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8')
  const expectedHex = createHmac('sha256', secret).update(payloadBuffer).digest('hex')

  const providedBuf = Buffer.from(providedHex, 'hex')
  const expectedBuf = Buffer.from(expectedHex, 'hex')
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return {
      ok: false,
      status: 401,
      error: 'Webhook signature mismatch.',
    }
  }

  return { ok: true }
}
