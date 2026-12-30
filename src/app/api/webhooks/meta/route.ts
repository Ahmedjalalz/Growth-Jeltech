import { NextResponse } from 'next/server'
import {
  RealMessagingProvider,
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
} from '../../../../integrations/meta'
import { getServerEnv } from '../../../../lib/env'
import { createAdminSupabaseClient } from '../../../../lib/supabase/admin'
import { processMetaWebhookEvents } from '../../../../modules/inbox/service'

const SUPPORTED_WEBHOOK_OBJECTS = new Set(['whatsapp_business_account', 'page', 'instagram'])

export async function GET(request: Request) {
  const url = new URL(request.url)
  const env = getServerEnv()
  const result = verifyMetaWebhookChallenge(url.searchParams, env.META_WEBHOOK_VERIFY_TOKEN)

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status })
  }

  return new Response(result.challenge, {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  })
}

export async function POST(request: Request) {
  const env = getServerEnv()
  const rawBody = await request.text()
  const signatureHeader = request.headers.get('x-hub-signature-256')

  // Always verify HMAC-SHA256 on the raw unparsed body before touching JSON or the database.
  const sigResult = verifyMetaWebhookSignature(rawBody, signatureHeader, env.META_APP_SECRET)
  if (!sigResult.ok) {
    return NextResponse.json({ ok: false, error: sigResult.error }, { status: sigResult.status })
  }

  let payload: unknown
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON webhook payload.' }, { status: 400 })
  }

  const objectType =
    typeof payload === 'object' && payload !== null && 'object' in payload
      ? (payload as { object?: unknown }).object
      : undefined

  if (typeof objectType !== 'string' || !SUPPORTED_WEBHOOK_OBJECTS.has(objectType)) {
    return NextResponse.json({ ok: true, ignored: true, reason: 'unsupported_object' })
  }

  try {
    const admin = createAdminSupabaseClient()
    // Pure payload parsing handles WhatsApp, Messenger, and Instagram regardless of USE_MOCK_PROVIDERS.
    const parserProvider = new RealMessagingProvider({ graphVersion: env.META_GRAPH_VERSION })
    const summary = await processMetaWebhookEvents(admin, payload, parserProvider)
    return NextResponse.json({ ok: true, summary })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Webhook processing failed'
    console.error('[meta-webhook] processing error:', message)
    return NextResponse.json({ ok: false, error: 'Webhook processing failed' }, { status: 500 })
  }
}
