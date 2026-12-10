-- 0007_seo_pagespeed.sql
-- Store PageSpeed Insights / Core Web Vitals metrics on seo_audits (P3-3).

alter table public.seo_audits
  add column if not exists core_web_vitals jsonb;
