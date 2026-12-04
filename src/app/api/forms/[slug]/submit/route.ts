import { NextResponse } from 'next/server'
import { checkRateLimit } from '../../../../../lib/rate-limit'
import { createAdminSupabaseClient } from '../../../../../lib/supabase/admin'
import { createSubmissionInputSchema } from '../../../../../modules/forms/schema'
import { submitPublicForm } from '../../../../../modules/forms/service'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown'
  }
  return request.headers.get('x-real-ip') ?? 'unknown'
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS })
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params
  const ip = getClientIp(request)

  const rate = checkRateLimit(`form-submit:${slug}:${ip}`, {
    maxRequests: 10,
    windowMs: 60_000,
  })

  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many submissions. Please wait a minute and try again.' },
      { status: 429, headers: CORS_HEADERS }
    )
  }

  try {
    const rawBody: unknown = await request.json()
    const parsed = createSubmissionInputSchema.safeParse(rawBody)
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => i.message).join('; ')
      return NextResponse.json(
        { error: `Invalid submission: ${details}` },
        { status: 400, headers: CORS_HEADERS }
      )
    }

    const admin = createAdminSupabaseClient()
    const saved = await submitPublicForm(admin, slug, parsed.data)

    return NextResponse.json(
      { ok: true, submissionId: saved.submissionId },
      { status: 201, headers: CORS_HEADERS }
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to submit form'
    const status = message.includes('not found') ? 404 : message.includes('Missing required') ? 400 : 500
    return NextResponse.json({ ok: false, error: message }, { status, headers: CORS_HEADERS })
  }
}
