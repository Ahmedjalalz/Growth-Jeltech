import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { requireServerEnv } from '../env'

/**
 * Server-only Supabase admin client using the service_role key (bypasses RLS).
 * Never import or call this from Client Components.
 */
export function createAdminSupabaseClient(): SupabaseClient {
  if (typeof window !== 'undefined') {
    throw new Error('createAdminSupabaseClient() must only be called on the server.')
  }

  const url = requireServerEnv('NEXT_PUBLIC_SUPABASE_URL')
  const serviceRoleKey = requireServerEnv('SUPABASE_SERVICE_ROLE_KEY')

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}
