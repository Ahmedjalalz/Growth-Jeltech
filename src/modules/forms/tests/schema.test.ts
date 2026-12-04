import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  createFormFieldInputSchema,
  createFormInputSchema,
  createSubmissionInputSchema,
  updateSubmissionStatusSchema,
} from '../schema'

describe('forms module schema', () => {
  it('validates form, field, and submission inputs', () => {
    const form = createFormInputSchema.parse({
      name: 'Moving Quote Form',
      slug: 'moving-quote',
      quote_formula: { baseMinor: 15000, currencyCode: 'NZD' },
    })
    expect(form.is_published).toBe(true)

    const field = createFormFieldInputSchema.parse({
      field_key: 'property_size',
      label: 'Property Size',
      field_type: 'select',
      required: true,
      schema_json: { options: ['1-Bed', '2-Bed', '3-Bed+'] },
    })
    expect(field.field_type).toBe('select')

    const sub = createSubmissionInputSchema.parse({
      customer_name: 'Alice',
      customer_email: 'alice@example.com',
      answers: { property_size: '2-Bed' },
      estimated_quote_minor: 85000,
      currency_code: 'NZD',
    })
    expect(sub.source).toBe('hosted')

    const status = updateSubmissionStatusSchema.parse({ status: 'contacted' })
    expect(status.status).toBe('contacted')
  })

  it('rejects non-empty honeypot and invalid field keys', () => {
    expect(() =>
      createSubmissionInputSchema.parse({
        customer_name: 'Bot',
        honeypot: 'spam-value',
      })
    ).toThrow()

    expect(() =>
      createFormFieldInputSchema.parse({
        field_key: 'Bad Key!',
        label: 'Bad',
        field_type: 'text',
      })
    ).toThrow()
  })

  it('enables RLS and defines tenant policies on all 3 forms tables in 0003_forms_module.sql', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0003_forms_module.sql'
    )
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase()

    for (const table of ['forms', 'form_fields', 'form_submissions']) {
      expect(sql).toContain(`alter table public.${table} enable row level security;`)
      expect(sql).toMatch(new RegExp(`create policy\\s+"[^"]+"\\s+on\\s+public\\.${table}\\b`))
    }
  })
})
