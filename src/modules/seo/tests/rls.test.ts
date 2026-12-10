import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

describe('SEO module RLS migration coverage (static)', () => {
  it('enables RLS and defines member policies on seo_audits and seo_pages', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0005_seo_module.sql'
    )
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase()

    for (const table of ['seo_audits', 'seo_pages']) {
      expect(sql).toContain(`alter table public.${table} enable row level security;`)
      expect(sql).toMatch(new RegExp(`create policy\\s+"${table}_select_member"\\s+on\\s+public\\.${table}\\b`))
      expect(sql).toMatch(new RegExp(`create policy\\s+"${table}_insert_member"\\s+on\\s+public\\.${table}\\b`))
      expect(sql).toMatch(new RegExp(`create policy\\s+"${table}_update_member"\\s+on\\s+public\\.${table}\\b`))
      expect(sql).toMatch(new RegExp(`create policy\\s+"${table}_delete_member"\\s+on\\s+public\\.${table}\\b`))
    }
  })

  it('enables RLS and defines member policies on seo_findings', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0006_seo_checks.sql'
    )
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase()

    expect(sql).toContain('alter table public.seo_findings enable row level security;')
    expect(sql).toMatch(/create policy\s+"seo_findings_select_member"\s+on\s+public\.seo_findings\b/)
    expect(sql).toMatch(/create policy\s+"seo_findings_insert_member"\s+on\s+public\.seo_findings\b/)
    expect(sql).toMatch(/create policy\s+"seo_findings_update_member"\s+on\s+public\.seo_findings\b/)
    expect(sql).toMatch(/create policy\s+"seo_findings_delete_member"\s+on\s+public\.seo_findings\b/)
  })

  it('enables RLS and defines member policies on seo_articles', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0009_seo_articles.sql'
    )
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase()

    expect(sql).toContain('alter table public.seo_articles enable row level security;')
    expect(sql).toMatch(/create policy\s+"seo_articles_select_member"\s+on\s+public\.seo_articles\b/)
    expect(sql).toMatch(/create policy\s+"seo_articles_insert_member"\s+on\s+public\.seo_articles\b/)
    expect(sql).toMatch(/create policy\s+"seo_articles_update_member"\s+on\s+public\.seo_articles\b/)
    expect(sql).toMatch(/create policy\s+"seo_articles_delete_member"\s+on\s+public\.seo_articles\b/)
  })

  it('enables RLS and defines member policies on seo_keyword_research', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0011_seo_keywords.sql'
    )
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase()

    expect(sql).toContain('alter table public.seo_keyword_research enable row level security;')
    expect(sql).toMatch(/create policy\s+"seo_keyword_research_select_member"\s+on\s+public\.seo_keyword_research\b/)
    expect(sql).toMatch(/create policy\s+"seo_keyword_research_insert_member"\s+on\s+public\.seo_keyword_research\b/)
    expect(sql).toMatch(/create policy\s+"seo_keyword_research_update_member"\s+on\s+public\.seo_keyword_research\b/)
    expect(sql).toMatch(/create policy\s+"seo_keyword_research_delete_member"\s+on\s+public\.seo_keyword_research\b/)
  })

  it('enables RLS and defines member policies on seo_backlink_opportunities', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0012_seo_backlinks.sql'
    )
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase()

    expect(sql).toContain('alter table public.seo_backlink_opportunities enable row level security;')
    expect(sql).toMatch(/create policy\s+"seo_backlink_opportunities_select_member"\s+on\s+public\.seo_backlink_opportunities\b/)
    expect(sql).toMatch(/create policy\s+"seo_backlink_opportunities_insert_member"\s+on\s+public\.seo_backlink_opportunities\b/)
    expect(sql).toMatch(/create policy\s+"seo_backlink_opportunities_update_member"\s+on\s+public\.seo_backlink_opportunities\b/)
    expect(sql).toMatch(/create policy\s+"seo_backlink_opportunities_delete_member"\s+on\s+public\.seo_backlink_opportunities\b/)
  })
})
