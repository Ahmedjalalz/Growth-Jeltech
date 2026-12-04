import { z } from 'zod'

export const FORM_FIELD_TYPES = [
  'text',
  'email',
  'phone',
  'select',
  'date',
  'file',
  'textarea',
  'number',
] as const

export const SUBMISSION_STATUSES = ['new', 'contacted', 'won', 'lost'] as const
export const SUBMISSION_SOURCES = ['hosted', 'embed', 'api'] as const

export const formFieldSchemaJsonSchema = z.object({
  placeholder: z.string().max(200).optional(),
  helpText: z.string().max(300).optional(),
  options: z.array(z.string().min(1).max(120)).optional(),
  minLength: z.number().int().min(0).optional(),
  maxLength: z.number().int().min(1).optional(),
  quoteMultiplierMinor: z.number().int().min(0).optional(),
})

export const formFieldSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  form_id: z.string().uuid(),
  sort_order: z.number().int().min(0),
  field_key: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/),
  label: z.string().trim().min(1).max(140),
  field_type: z.enum(FORM_FIELD_TYPES),
  required: z.boolean(),
  schema_json: formFieldSchemaJsonSchema.default({}),
  created_at: z.string(),
  updated_at: z.string(),
})

export const createFormFieldInputSchema = z.object({
  field_key: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/, 'Key must be snake_case starting with a-z'),
  label: z.string().trim().min(1).max(140),
  field_type: z.enum(FORM_FIELD_TYPES),
  required: z.boolean().default(false),
  sort_order: z.number().int().min(0).default(0),
  schema_json: formFieldSchemaJsonSchema.default({}),
})

export const formQuoteFormulaSchema = z.object({
  baseMinor: z.number().int().min(0).default(0),
  currencyCode: z.string().length(3).default('USD'),
})

export const formSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  name: z.string().trim().min(1).max(140),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().nullable(),
  is_published: z.boolean(),
  quote_formula: formQuoteFormulaSchema.or(z.record(z.string(), z.unknown())),
  created_at: z.string(),
  updated_at: z.string(),
})

export const createFormInputSchema = z.object({
  name: z.string().trim().min(2).max(140),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens')
    .optional(),
  description: z.string().trim().max(500).optional(),
  is_published: z.boolean().default(true),
  quote_formula: formQuoteFormulaSchema.optional(),
})

export const formSubmissionSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  form_id: z.string().uuid(),
  customer_name: z.string().nullable(),
  customer_email: z.string().nullable(),
  customer_phone: z.string().nullable(),
  answers: z.record(z.string(), z.unknown()),
  estimated_quote_minor: z.number().int().min(0).nullable(),
  currency_code: z.string().length(3),
  status: z.enum(SUBMISSION_STATUSES),
  source: z.enum(SUBMISSION_SOURCES),
  created_at: z.string(),
  updated_at: z.string(),
})

export const createSubmissionInputSchema = z.object({
  customer_name: z.string().trim().min(1).max(140).optional(),
  customer_email: z.string().trim().email().optional(),
  customer_phone: z.string().trim().min(4).max(40).optional(),
  answers: z.record(z.string(), z.unknown()).default({}),
  estimated_quote_minor: z.number().int().min(0).optional(),
  currency_code: z.string().length(3).default('USD'),
  source: z.enum(SUBMISSION_SOURCES).default('hosted'),
  honeypot: z.string().max(0).optional(),
})

export const updateSubmissionStatusSchema = z.object({
  status: z.enum(SUBMISSION_STATUSES),
})

export type FormFieldType = (typeof FORM_FIELD_TYPES)[number]
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number]
export type SubmissionSource = (typeof SUBMISSION_SOURCES)[number]
export type FormField = z.infer<typeof formFieldSchema>
export type CreateFormFieldInput = z.infer<typeof createFormFieldInputSchema>
export type Form = z.infer<typeof formSchema>
export type CreateFormInput = z.infer<typeof createFormInputSchema>
export type FormSubmission = z.infer<typeof formSubmissionSchema>
export type CreateSubmissionInput = z.infer<typeof createSubmissionInputSchema>
