import { z } from 'zod'

const publicEnvSchema = z.object({
  APP_URL: z.string().url().default('http://localhost:3000'),
  SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
})

const serverEnvSchema = z.object({
  USE_MOCK_PROVIDERS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((val) => val === 'true'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).default('gemini-4-hydrogen'),
  META_GRAPH_VERSION: z
    .string()
    .regex(/^v\d+\.\d+$/, 'META_GRAPH_VERSION must look like v21.0')
    .default('v21.0'),
  META_APP_ID: z.string().min(1).optional(),
  META_APP_SECRET: z.string().min(1).optional(),
  META_WEBHOOK_VERIFY_TOKEN: z.string().min(1).optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().min(1).optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().min(1).optional(),
  META_PAGE_ACCESS_TOKEN: z.string().min(1).optional(),
  META_PAGE_ID: z.string().min(1).optional(),
  PAGESPEED_API_KEY: z.string().min(1).optional(),
  GOOGLE_GSC_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_GSC_CLIENT_SECRET: z.string().min(1).optional(),
  GOOGLE_GSC_REFRESH_TOKEN: z.string().min(1).optional(),
  OPENPAGERANK_API_KEY: z.string().min(1).optional(),
  CRON_SECRET: z.string().min(1).optional(),
})

export type PublicEnv = z.infer<typeof publicEnvSchema>
export type ServerEnv = z.infer<typeof serverEnvSchema> & PublicEnv

function emptyToUndefined(value: string | undefined): string | undefined {
  return value && value.trim().length > 0 ? value.trim() : undefined
}

/**
 * Validates and returns public `NEXT_PUBLIC_*` environment variables.
 * Safe to call in both Server and Client Components.
 */
export function getPublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    APP_URL: emptyToUndefined(process.env.APP_URL),
    SUPABASE_URL: emptyToUndefined(process.env.SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: emptyToUndefined(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  })

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ')
    throw new Error(`Invalid public environment configuration: ${details}`)
  }

  return parsed.data
}

/**
 * Validates and returns all server + public environment variables.
 * Throws if called from a browser bundle so secrets never leak to the client.
 */
export function getServerEnv(): ServerEnv {
  if (typeof window !== 'undefined') {
    throw new Error('getServerEnv() must only be called on the server.')
  }

  const pub = getPublicEnv()
  const parsed = serverEnvSchema.safeParse({
    USE_MOCK_PROVIDERS: emptyToUndefined(process.env.USE_MOCK_PROVIDERS),
    SUPABASE_SERVICE_ROLE_KEY: emptyToUndefined(process.env.SUPABASE_SERVICE_ROLE_KEY),
    GEMINI_API_KEY: emptyToUndefined(process.env.GEMINI_API_KEY),
    GEMINI_MODEL: emptyToUndefined(process.env.GEMINI_MODEL),
    META_GRAPH_VERSION: emptyToUndefined(process.env.META_GRAPH_VERSION),
    META_APP_ID: emptyToUndefined(process.env.META_APP_ID),
    META_APP_SECRET: emptyToUndefined(process.env.META_APP_SECRET),
    META_WEBHOOK_VERIFY_TOKEN: emptyToUndefined(process.env.META_WEBHOOK_VERIFY_TOKEN),
    WHATSAPP_ACCESS_TOKEN: emptyToUndefined(process.env.WHATSAPP_ACCESS_TOKEN),
    WHATSAPP_PHONE_NUMBER_ID: emptyToUndefined(process.env.WHATSAPP_PHONE_NUMBER_ID),
    META_PAGE_ACCESS_TOKEN: emptyToUndefined(process.env.META_PAGE_ACCESS_TOKEN),
    META_PAGE_ID: emptyToUndefined(process.env.META_PAGE_ID),
    PAGESPEED_API_KEY: emptyToUndefined(process.env.PAGESPEED_API_KEY),
    GOOGLE_GSC_CLIENT_ID: emptyToUndefined(process.env.GOOGLE_GSC_CLIENT_ID),
    GOOGLE_GSC_CLIENT_SECRET: emptyToUndefined(process.env.GOOGLE_GSC_CLIENT_SECRET),
    GOOGLE_GSC_REFRESH_TOKEN: emptyToUndefined(process.env.GOOGLE_GSC_REFRESH_TOKEN),
    OPENPAGERANK_API_KEY: emptyToUndefined(process.env.OPENPAGERANK_API_KEY),
    CRON_SECRET: emptyToUndefined(process.env.CRON_SECRET),
  })

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ')
    throw new Error(`Invalid server environment configuration: ${details}`)
  }

  return { ...pub, ...parsed.data }
}

/**
 * Requires a specific server env key at runtime (e.g. when a live integration is invoked).
 */
export function requireServerEnv<K extends keyof ServerEnv>(key: K): NonNullable<ServerEnv[K]> {
  const env = getServerEnv()
  const value = env[key]
  if (value === undefined || value === null || value === '') {
    throw new Error(`Missing required environment variable: ${String(key)}`)
  }
  return value as NonNullable<ServerEnv[K]>
}
