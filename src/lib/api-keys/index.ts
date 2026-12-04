import crypto from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { checkRateLimit } from '../rate-limit'
import { createAdminSupabaseClient } from '../supabase/admin'

export interface GeneratedApiKey {
  rawKey: string
  keyPrefix: string
  keyHash: string
}

export type ApiKeyAuthResult =
  | { ok: true; keyId: string; orgId: string; scopes: string[] }
  | { ok: false; status: 401 | 403 | 429; error: string }

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey.trim()).digest('hex')
}

export function generateApiKey(prefix = 'amp_live_'): GeneratedApiKey {
  const random = crypto.randomBytes(24).toString('base64url')
  const rawKey = `${prefix}${random}`
  return {
    rawKey,
    keyPrefix: rawKey.slice(0, 16),
    keyHash: hashApiKey(rawKey),
  }
}

function extractRawApiKey(request: Request): string | null {
  const auth = request.headers.get('authorization')
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim()
    if (token) return token
  }
  const headerKey = request.headers.get('x-api-key')?.trim()
  return headerKey || null
}

/**
 * Authenticates an incoming `/api/v1/*` request via hashed API key,
 * verifies the required scope, and enforces per-key rate limiting.
 */
export async function authenticateApiKey(
  request: Request,
  requiredScope: string,
  client?: SupabaseClient
): Promise<ApiKeyAuthResult> {
  const rawKey = extractRawApiKey(request)
  if (!rawKey) {
    return { ok: false, status: 401, error: 'Missing API key' }
  }

  const supabase = client ?? createAdminSupabaseClient()
  const keyHash = hashApiKey(rawKey)

  const { data: keyRow, error } = await supabase
    .from('api_keys')
    .select('id, org_id, scopes, rate_limit_per_min, revoked_at')
    .eq('key_hash', keyHash)
    .is('revoked_at', null)
    .maybeSingle()

  if (error || !keyRow) {
    return { ok: false, status: 401, error: 'Invalid or revoked API key' }
  }

  const scopes = (keyRow.scopes ?? []) as string[]
  if (!scopes.includes(requiredScope) && !scopes.includes('*')) {
    return {
      ok: false,
      status: 403,
      error: `Missing required scope: ${requiredScope}`,
    }
  }

  const rate = checkRateLimit(`apikey:${keyRow.id as string}`, {
    maxRequests: (keyRow.rate_limit_per_min as number) || 60,
    windowMs: 60_000,
  })

  if (!rate.allowed) {
    return {
      ok: false,
      status: 429,
      error: 'API key rate limit exceeded',
    }
  }

  // Best-effort last_used_at update
  void supabase
    .from('api_keys')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', keyRow.id)

  return {
    ok: true,
    keyId: keyRow.id as string,
    orgId: keyRow.org_id as string,
    scopes,
  }
}
