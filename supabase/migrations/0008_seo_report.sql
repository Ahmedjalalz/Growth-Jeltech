-- 0008_seo_report.sql
-- Store LLM SEO report, input hash cache, and support audit history/compare (P3-4).

alter table public.seo_audits
  add column if not exists report_json jsonb,
  add column if not exists report_input_hash text,
  add column if not exists report_generated_at timestamptz;

create index if not exists idx_seo_audits_org_origin_created
  on public.seo_audits(org_id, normalized_origin, created_at desc);
