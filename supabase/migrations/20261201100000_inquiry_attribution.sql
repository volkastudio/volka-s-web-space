-- ==============================================================================
-- Migration: 20261201100000_inquiry_attribution.sql
-- Description: Remember where each brief came from (first source of the visitor's
-- session: Instagram, Google, a Journal post, direct…), so the back office can
-- show leads and signed revenue per channel. Filled by the server at submit time
-- from the anonymous session events; stays empty when the visitor opted out of
-- measurement (Do Not Track / Global Privacy Control).
-- ==============================================================================

ALTER TABLE public.project_inquiries
  ADD COLUMN IF NOT EXISTS first_source text,
  ADD COLUMN IF NOT EXISTS first_referrer_host text,
  ADD COLUMN IF NOT EXISTS first_campaign text,
  ADD COLUMN IF NOT EXISTS first_landing_path text;
