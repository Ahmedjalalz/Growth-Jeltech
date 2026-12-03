import fs from 'node:fs'
import path from 'node:path'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createOrgWithDefaults } from '../orgs'
import { createAdminSupabaseClient } from './admin'

function loadLocalEnvFiles(): void {
  const root = process.cwd()
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.join(root, filename)
    if (!fs.existsSync(filePath)) continue
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/)
    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#')) continue
      const eqIdx = line.indexOf('=')
      if (eqIdx <= 0) continue
      const key = line.slice(0, eqIdx).trim()
      let val = line.slice(eqIdx + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      if (!process.env[key] && val) {
        process.env[key] = val
      }
    }
  }
}

loadLocalEnvFiles()

function isValidHttpUrl(value: string | undefined): value is string {
  if (!value) return false
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

const hasLiveSupabase =
  isValidHttpUrl(process.env.SUPABASE_URL) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()) &&
  Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim())

describe('RLS migration coverage (static)', () => {
  it('enables RLS and defines policies on all 6 core tables', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0001_core_multi_tenant.sql'
    )
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase()

    const coreTables = ['orgs', 'org_members', 'org_modules', 'audit_log', 'ai_runs', 'jobs']
    for (const table of coreTables) {
      expect(sql).toContain(`alter table public.${table} enable row level security;`)
      expect(sql).toMatch(new RegExp(`create policy\\s+"[^"]+"\\s+on\\s+public\\.${table}\\b`))
    }
  })
})

describe.skipIf(!hasLiveSupabase)('RLS live tenant isolation (User A vs Org B)', () => {
  let admin: SupabaseClient
  let clientA: SupabaseClient
  let clientB: SupabaseClient
  let userAId = ''
  let userBId = ''
  let orgAId = ''
  let orgBId = ''

  beforeAll(async () => {
    const url = process.env.SUPABASE_URL!
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    admin = createAdminSupabaseClient()

    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const emailA = `rls-a-${stamp}@example.com`
    const emailB = `rls-b-${stamp}@example.com`
    const password = `RlsTest!${stamp}`

    const { data: uA, error: errA } = await admin.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
    })
    if (errA || !uA.user) throw errA ?? new Error('Failed to create User A')
    userAId = uA.user.id

    const { data: uB, error: errB } = await admin.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
    })
    if (errB || !uB.user) throw errB ?? new Error('Failed to create User B')
    userBId = uB.user.id

    clientA = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    clientB = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { error: signInAErr } = await clientA.auth.signInWithPassword({
      email: emailA,
      password,
    })
    if (signInAErr) throw signInAErr

    const { error: signInBErr } = await clientB.auth.signInWithPassword({
      email: emailB,
      password,
    })
    if (signInBErr) throw signInBErr

    const orgA = await createOrgWithDefaults(clientA, userAId, {
      name: `RLS Org A ${stamp}`,
      timezone: 'Asia/Karachi',
    })
    orgAId = orgA.id

    const orgB = await createOrgWithDefaults(clientB, userBId, {
      name: `RLS Org B ${stamp}`,
      timezone: 'Asia/Karachi',
    })
    orgBId = orgB.id

    // Seed org B rows across audit_log, ai_runs, and jobs
    await clientB.from('audit_log').insert({
      org_id: orgBId,
      actor_user_id: userBId,
      actor_type: 'user',
      action: 'test.seed',
      entity_type: 'org',
      entity_id: orgBId,
    })
    await admin.from('ai_runs').insert({
      org_id: orgBId,
      prompt_id: 'rls.seed.v1',
      model: 'mock',
      ok: true,
    })
    await clientB.from('jobs').insert({
      org_id: orgBId,
      type: 'system.noop',
      status: 'queued',
    })
  }, 30_000)

  afterAll(async () => {
    if (!admin) return
    // Delete orgs first because orgs.created_by has ON DELETE RESTRICT
    if (orgAId) await admin.from('orgs').delete().eq('id', orgAId)
    if (orgBId) await admin.from('orgs').delete().eq('id', orgBId)
    if (userAId) await admin.auth.admin.deleteUser(userAId)
    if (userBId) await admin.auth.admin.deleteUser(userBId)
  }, 30_000)

  it('allows User A to read and update Org A', async () => {
    const { data: ownOrg, error: orgErr } = await clientA
      .from('orgs')
      .select('id, name')
      .eq('id', orgAId)
      .single()

    expect(orgErr).toBeNull()
    expect(ownOrg?.id).toBe(orgAId)

    const { error: modErr } = await clientA
      .from('org_modules')
      .update({ enabled: true })
      .eq('org_id', orgAId)
      .eq('module_key', 'forms')

    expect(modErr).toBeNull()
  })

  it('prevents User A from reading Org B rows in any core table', async () => {
    const orgsRes = await clientA.from('orgs').select('id').eq('id', orgBId)
    expect(orgsRes.data).toEqual([])

    const membersRes = await clientA.from('org_members').select('org_id').eq('org_id', orgBId)
    expect(membersRes.data).toEqual([])

    const modulesRes = await clientA.from('org_modules').select('org_id').eq('org_id', orgBId)
    expect(modulesRes.data).toEqual([])

    const auditRes = await clientA.from('audit_log').select('id').eq('org_id', orgBId)
    expect(auditRes.data).toEqual([])

    const aiRes = await clientA.from('ai_runs').select('id').eq('org_id', orgBId)
    expect(aiRes.data).toEqual([])

    const jobsRes = await clientA.from('jobs').select('id').eq('org_id', orgBId)
    expect(jobsRes.data).toEqual([])
  })

  it('prevents User A from inserting, updating, or deleting Org B rows', async () => {
    const insertMember = await clientA.from('org_members').insert({
      org_id: orgBId,
      user_id: userAId,
      role: 'owner',
    })
    expect(insertMember.error).not.toBeNull()

    const insertModule = await clientA.from('org_modules').insert({
      org_id: orgBId,
      module_key: 'seo',
      enabled: false,
    })
    expect(insertModule.error).not.toBeNull()

    const insertAudit = await clientA.from('audit_log').insert({
      org_id: orgBId,
      actor_user_id: userAId,
      actor_type: 'user',
      action: 'evil.write',
      entity_type: 'org',
      entity_id: orgBId,
    })
    expect(insertAudit.error).not.toBeNull()

    const insertJob = await clientA.from('jobs').insert({
      org_id: orgBId,
      type: 'system.noop',
      status: 'queued',
    })
    expect(insertJob.error).not.toBeNull()

    const updateOrgB = await clientA
      .from('orgs')
      .update({ name: 'Hacked Org B' })
      .eq('id', orgBId)
      .select('id')
    expect(updateOrgB.data ?? []).toEqual([])

    const deleteModB = await clientA
      .from('org_modules')
      .delete()
      .eq('org_id', orgBId)
      .select('org_id')
    expect(deleteModB.data ?? []).toEqual([])
  })
})
