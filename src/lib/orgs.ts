import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'

export const MODULE_KEYS = ['seo', 'ads', 'inbox', 'forms', 'booking', 'rentals'] as const
export type ModuleKey = (typeof MODULE_KEYS)[number]

export interface OrgSummary {
  id: string
  name: string
  slug: string
  timezone: string
  role: 'owner' | 'admin' | 'member'
  modules: Record<ModuleKey, boolean>
}

export const createOrgSchema = z.object({
  name: z.string().trim().min(2, 'Business name must be at least 2 characters').max(120),
  timezone: z.string().trim().min(1).default('Asia/Karachi'),
})

export function slugifyOrgName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  const suffix = Math.random().toString(36).slice(2, 6)
  return `${base || 'workspace'}-${suffix}`
}

const DEFAULT_MODULES: Record<ModuleKey, boolean> = {
  seo: true,
  ads: true,
  inbox: true,
  forms: false,
  booking: false,
  rentals: false,
}

/**
 * Fetches all organizations the signed-in user belongs to, along with their enabled modules.
 */
export async function listUserOrgs(supabase: SupabaseClient): Promise<OrgSummary[]> {
  const { data: memberships, error: memErr } = await supabase
    .from('org_members')
    .select('org_id, role, orgs(id, name, slug, timezone)')
    .order('created_at', { ascending: true })

  if (memErr) throw memErr
  if (!memberships || memberships.length === 0) return []

  const orgIds = memberships.map((m) => m.org_id as string)
  const { data: moduleRows, error: modErr } = await supabase
    .from('org_modules')
    .select('org_id, module_key, enabled')
    .in('org_id', orgIds)

  if (modErr) throw modErr

  const modulesByOrg = new Map<string, Record<ModuleKey, boolean>>()
  for (const id of orgIds) {
    modulesByOrg.set(id, { ...DEFAULT_MODULES })
  }
  for (const row of moduleRows ?? []) {
    const map = modulesByOrg.get(row.org_id as string)
    const key = row.module_key as ModuleKey
    if (map && MODULE_KEYS.includes(key)) {
      map[key] = Boolean(row.enabled)
    }
  }

  return memberships
    .map((m) => {
      const orgRaw = Array.isArray(m.orgs) ? m.orgs[0] : m.orgs
      if (!orgRaw) return null
      const org = orgRaw as { id: string; name: string; slug: string; timezone: string }
      return {
        id: org.id,
        name: org.name,
        slug: org.slug,
        timezone: org.timezone,
        role: m.role as 'owner' | 'admin' | 'member',
        modules: modulesByOrg.get(org.id) ?? { ...DEFAULT_MODULES },
      }
    })
    .filter((item): item is OrgSummary => item !== null)
}

/**
 * Creates a new organization, adds the current user as owner, and seeds default modules.
 */
export async function createOrgWithDefaults(
  supabase: SupabaseClient,
  userId: string,
  input: z.infer<typeof createOrgSchema>
): Promise<OrgSummary> {
  const parsed = createOrgSchema.parse(input)
  const slug = slugifyOrgName(parsed.name)

  const { data: org, error: orgErr } = await supabase
    .from('orgs')
    .insert({
      name: parsed.name,
      slug,
      timezone: parsed.timezone,
      created_by: userId,
    })
    .select('id, name, slug, timezone')
    .single()

  if (orgErr || !org) {
    throw new Error(orgErr?.message ?? 'Failed to create organization')
  }

  const { error: memberErr } = await supabase.from('org_members').insert({
    org_id: org.id,
    user_id: userId,
    role: 'owner',
  })

  if (memberErr) throw new Error(memberErr.message)

  const moduleInserts = MODULE_KEYS.map((module_key) => ({
    org_id: org.id,
    module_key,
    enabled: DEFAULT_MODULES[module_key],
  }))

  const { error: modErr } = await supabase.from('org_modules').insert(moduleInserts)
  if (modErr) throw new Error(modErr.message)

  return {
    id: org.id as string,
    name: org.name as string,
    slug: org.slug as string,
    timezone: org.timezone as string,
    role: 'owner',
    modules: { ...DEFAULT_MODULES },
  }
}

/**
 * Updates a single module toggle for an organization.
 */
export async function setOrgModuleEnabled(
  supabase: SupabaseClient,
  orgId: string,
  moduleKey: ModuleKey,
  enabled: boolean
): Promise<void> {
  const { error } = await supabase
    .from('org_modules')
    .upsert({ org_id: orgId, module_key: moduleKey, enabled }, { onConflict: 'org_id,module_key' })

  if (error) throw error
}
