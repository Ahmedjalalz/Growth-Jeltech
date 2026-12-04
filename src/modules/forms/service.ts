import type { SupabaseClient } from '@supabase/supabase-js'
import {
  createFormFieldInputSchema,
  createFormInputSchema,
  createSubmissionInputSchema,
  updateSubmissionStatusSchema,
  type CreateFormFieldInput,
  type CreateFormInput,
  type CreateSubmissionInput,
  type Form,
  type FormField,
  type FormSubmission as DbFormSubmission,
  type SubmissionStatus,
} from './schema'

export function makeSlug(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  const suffix = Math.random().toString(36).slice(2, 6)
  return `${base || 'form'}-${suffix}`
}

export function makeFieldKey(label: string, existingKeys: string[] = []): string {
  let base = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48)
  if (!base || !/^[a-z]/.test(base)) {
    base = `field_${base || 'item'}`
  }

  let candidate = base
  let counter = 2
  while (existingKeys.includes(candidate)) {
    candidate = `${base.slice(0, 56)}_${counter}`
    counter++
  }
  return candidate
}

export function reorderFields<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items
  }
  const copy = [...items]
  const [moved] = copy.splice(fromIndex, 1)
  copy.splice(toIndex, 0, moved)
  return copy
}

export async function listOrgForms(supabase: SupabaseClient, orgId: string): Promise<Form[]> {
  const { data, error } = await supabase
    .from('forms')
    .select('*')
    .eq('org_id', orgId)
    .order('created_at', { ascending: true })

  if (error) throw error
  return (data ?? []) as Form[]
}

export async function createOrgForm(
  supabase: SupabaseClient,
  orgId: string,
  input: CreateFormInput
): Promise<Form> {
  const parsed = createFormInputSchema.parse(input)
  const slug = parsed.slug ?? makeSlug(parsed.name)

  const { data, error } = await supabase
    .from('forms')
    .insert({
      org_id: orgId,
      name: parsed.name,
      slug,
      description: parsed.description ?? null,
      is_published: parsed.is_published,
      quote_formula: parsed.quote_formula ?? {},
    })
    .select('*')
    .single()

  if (error || !data) throw error ?? new Error('Failed to create form')
  return data as Form
}

export async function listFormFields(
  supabase: SupabaseClient,
  orgId: string,
  formId: string
): Promise<FormField[]> {
  const { data, error } = await supabase
    .from('form_fields')
    .select('*')
    .eq('org_id', orgId)
    .eq('form_id', formId)
    .order('sort_order', { ascending: true })

  if (error) throw error
  return (data ?? []) as FormField[]
}

export async function saveFormFields(
  supabase: SupabaseClient,
  orgId: string,
  formId: string,
  fields: CreateFormFieldInput[]
): Promise<FormField[]> {
  const validated = fields.map((f, index) =>
    createFormFieldInputSchema.parse({
      ...f,
      sort_order: index,
    })
  )

  const { error: delErr } = await supabase
    .from('form_fields')
    .delete()
    .eq('org_id', orgId)
    .eq('form_id', formId)

  if (delErr) throw delErr

  if (validated.length === 0) return []

  const rowsToInsert = validated.map((f) => ({
    org_id: orgId,
    form_id: formId,
    sort_order: f.sort_order,
    field_key: f.field_key,
    label: f.label,
    field_type: f.field_type,
    required: f.required,
    schema_json: f.schema_json,
  }))

  const { data, error: insErr } = await supabase
    .from('form_fields')
    .insert(rowsToInsert)
    .select('*')
    .order('sort_order', { ascending: true })

  if (insErr) throw insErr
  return (data ?? []) as FormField[]
}

export interface PublishedFormWithFields {
  form: Form
  fields: FormField[]
}

/**
 * Fetches a published form and its ordered fields by public `slug`.
 */
export async function getPublishedFormBySlug(
  adminClient: SupabaseClient,
  slug: string
): Promise<PublishedFormWithFields | null> {
  const { data: form, error: formErr } = await adminClient
    .from('forms')
    .select('*')
    .eq('slug', slug)
    .eq('is_published', true)
    .maybeSingle()

  if (formErr) throw formErr
  if (!form) return null

  const { data: fields, error: fieldsErr } = await adminClient
    .from('form_fields')
    .select('*')
    .eq('org_id', form.org_id)
    .eq('form_id', form.id)
    .order('sort_order', { ascending: true })

  if (fieldsErr) throw fieldsErr

  return {
    form: form as Form,
    fields: (fields ?? []) as FormField[],
  }
}

/**
 * Validates and records a public form submission (hosted page or embed).
 */
export async function submitPublicForm(
  adminClient: SupabaseClient,
  slug: string,
  rawInput: CreateSubmissionInput
): Promise<{ submissionId: string; orgId: string; formId: string }> {
  const parsed = createSubmissionInputSchema.parse(rawInput)
  if (parsed.honeypot && parsed.honeypot.length > 0) {
    throw new Error('Spam check failed')
  }

  const published = await getPublishedFormBySlug(adminClient, slug)
  if (!published) {
    throw new Error('Form not found or not published')
  }

  for (const field of published.fields) {
    if (!field.required) continue
    const val = parsed.answers[field.field_key]
    const empty =
      val === undefined ||
      val === null ||
      (typeof val === 'string' && val.trim().length === 0)
    if (empty) {
      throw new Error(`Missing required field: ${field.label}`)
    }
  }

  const customerName =
    parsed.customer_name ??
    (typeof parsed.answers.customer_name === 'string' ? parsed.answers.customer_name : undefined)
  const customerEmail =
    parsed.customer_email ??
    (typeof parsed.answers.customer_email === 'string' ? parsed.answers.customer_email : undefined)
  const customerPhone =
    parsed.customer_phone ??
    (typeof parsed.answers.customer_phone === 'string' ? parsed.answers.customer_phone : undefined)

  const { data, error } = await adminClient
    .from('form_submissions')
    .insert({
      org_id: published.form.org_id,
      form_id: published.form.id,
      customer_name: customerName ?? null,
      customer_email: customerEmail ?? null,
      customer_phone: customerPhone ?? null,
      answers: parsed.answers,
      estimated_quote_minor: parsed.estimated_quote_minor ?? null,
      currency_code: parsed.currency_code,
      status: 'new',
      source: parsed.source,
    })
    .select('id')
    .single()

  if (error || !data) {
    throw error ?? new Error('Failed to save submission')
  }

  return {
    submissionId: data.id as string,
    orgId: published.form.org_id,
    formId: published.form.id,
  }
}

export async function listOrgSubmissions(
  supabase: SupabaseClient,
  orgId: string
): Promise<DbFormSubmission[]> {
  const { data, error } = await supabase
    .from('form_submissions')
    .select('*')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data ?? []) as DbFormSubmission[]
}

export async function updateSubmissionStatus(
  supabase: SupabaseClient,
  orgId: string,
  submissionId: string,
  status: SubmissionStatus
): Promise<void> {
  const parsed = updateSubmissionStatusSchema.parse({ status })
  const { error } = await supabase
    .from('form_submissions')
    .update({ status: parsed.status })
    .eq('org_id', orgId)
    .eq('id', submissionId)

  if (error) throw error
}

export interface CsvSubmissionRow {
  id: string
  formName: string
  customerName: string
  customerEmail: string
  detailsSummary: string
  estimatedQuote: string
  status: string
  submittedAt: string
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function submissionsToCsv(rows: CsvSubmissionRow[]): string {
  const headers = [
    'ID',
    'Form',
    'Customer Name',
    'Customer Email',
    'Summary',
    'Estimated Quote',
    'Status',
    'Submitted',
  ]
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.id,
        r.formName,
        r.customerName,
        r.customerEmail,
        r.detailsSummary,
        r.estimatedQuote,
        r.status,
        r.submittedAt,
      ]
        .map((cell) => escapeCsvCell(String(cell ?? '')))
        .join(',')
    ),
  ]
  return lines.join('\r\n')
}
