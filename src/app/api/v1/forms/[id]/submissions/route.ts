import { NextResponse } from 'next/server'
import { authenticateApiKey } from '@/lib/api-keys'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'
import { createSubmissionInputSchema } from '@/modules/forms/schema'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key',
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS })
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateApiKey(request, 'forms:read')
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status, headers: CORS_HEADERS })
  }

  const { id: formId } = await context.params
  const url = new URL(request.url)
  const limitParam = Number(url.searchParams.get('limit') ?? '50')
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(1, Math.trunc(limitParam)), 100) : 50

  const admin = createAdminSupabaseClient()

  // Verify form belongs to the API key's org
  const { data: form, error: formErr } = await admin
    .from('forms')
    .select('id, org_id')
    .eq('id', formId)
    .eq('org_id', auth.orgId)
    .maybeSingle()

  if (formErr) {
    return NextResponse.json({ error: formErr.message }, { status: 500, headers: CORS_HEADERS })
  }
  if (!form) {
    return NextResponse.json({ error: 'Form not found' }, { status: 404, headers: CORS_HEADERS })
  }

  const { data: submissions, error: subErr } = await admin
    .from('form_submissions')
    .select('id, form_id, customer_name, customer_email, customer_phone, answers, estimated_quote_minor, currency_code, status, source, created_at')
    .eq('org_id', auth.orgId)
    .eq('form_id', formId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (subErr) {
    return NextResponse.json({ error: subErr.message }, { status: 500, headers: CORS_HEADERS })
  }

  return NextResponse.json(
    { ok: true, data: submissions ?? [] },
    { status: 200, headers: CORS_HEADERS }
  )
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateApiKey(request, 'forms:write')
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status, headers: CORS_HEADERS })
  }

  const { id: formId } = await context.params

  try {
    const rawBody: unknown = await request.json()
    const parsed = createSubmissionInputSchema.safeParse({
      ...(typeof rawBody === 'object' && rawBody !== null ? rawBody : {}),
      source: 'api',
    })

    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => i.message).join('; ')
      return NextResponse.json(
        { error: `Invalid payload: ${details}` },
        { status: 400, headers: CORS_HEADERS }
      )
    }

    const admin = createAdminSupabaseClient()

    const { data: form, error: formErr } = await admin
      .from('forms')
      .select('id, org_id')
      .eq('id', formId)
      .eq('org_id', auth.orgId)
      .maybeSingle()

    if (formErr) {
      return NextResponse.json({ error: formErr.message }, { status: 500, headers: CORS_HEADERS })
    }
    if (!form) {
      return NextResponse.json({ error: 'Form not found' }, { status: 404, headers: CORS_HEADERS })
    }

    const { data: fields, error: fieldsErr } = await admin
      .from('form_fields')
      .select('field_key, label, required')
      .eq('org_id', auth.orgId)
      .eq('form_id', formId)

    if (fieldsErr) {
      return NextResponse.json({ error: fieldsErr.message }, { status: 500, headers: CORS_HEADERS })
    }

    for (const field of fields ?? []) {
      if (!field.required) continue
      const val = parsed.data.answers[field.field_key as string]
      const empty =
        val === undefined ||
        val === null ||
        (typeof val === 'string' && val.trim().length === 0)
      if (empty) {
        return NextResponse.json(
          { error: `Missing required field: ${String(field.label)}` },
          { status: 400, headers: CORS_HEADERS }
        )
      }
    }

    const customerName =
      parsed.data.customer_name ??
      (typeof parsed.data.answers.customer_name === 'string'
        ? parsed.data.answers.customer_name
        : undefined)
    const customerEmail =
      parsed.data.customer_email ??
      (typeof parsed.data.answers.customer_email === 'string'
        ? parsed.data.answers.customer_email
        : undefined)
    const customerPhone =
      parsed.data.customer_phone ??
      (typeof parsed.data.answers.customer_phone === 'string'
        ? parsed.data.answers.customer_phone
        : undefined)

    const { data: inserted, error: insErr } = await admin
      .from('form_submissions')
      .insert({
        org_id: auth.orgId,
        form_id: formId,
        customer_name: customerName ?? null,
        customer_email: customerEmail ?? null,
        customer_phone: customerPhone ?? null,
        answers: parsed.data.answers,
        estimated_quote_minor: parsed.data.estimated_quote_minor ?? null,
        currency_code: parsed.data.currency_code,
        status: 'new',
        source: 'api',
      })
      .select('id, status, created_at')
      .single()

    if (insErr || !inserted) {
      return NextResponse.json(
        { error: insErr?.message ?? 'Failed to record submission' },
        { status: 500, headers: CORS_HEADERS }
      )
    }

    return NextResponse.json(
      { ok: true, data: inserted },
      { status: 201, headers: CORS_HEADERS }
    )
  } catch {
    return NextResponse.json({ error: 'Malformed JSON body' }, { status: 400, headers: CORS_HEADERS })
  }
}
