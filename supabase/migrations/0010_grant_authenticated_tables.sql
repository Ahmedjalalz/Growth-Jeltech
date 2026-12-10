-- 0010_grant_authenticated_tables.sql
-- Ensure `authenticated` (and `anon` for public forms) have table-level SQL grants
-- so Row Level Security policies control row access instead of failing with `permission denied`.

grant usage on schema public to authenticated, anon;
grant execute on function public.is_org_member(uuid) to authenticated;

grant select, insert, update, delete on table
  public.orgs,
  public.org_members,
  public.org_modules,
  public.audit_log,
  public.ai_runs,
  public.jobs,
  public.forms,
  public.form_fields,
  public.form_submissions,
  public.api_keys,
  public.seo_audits,
  public.seo_pages,
  public.seo_findings,
  public.seo_articles
to authenticated;

grant select on table
  public.forms,
  public.form_fields
to anon;

grant insert on table
  public.form_submissions
to anon;
