-- ==============================================================================
-- Migration: 20261130100000_crm_pipeline.sql
-- Description: CRM upgrade for project_inquiries.
--   * new pipeline stage "proposal" (devis envoyé)
--   * follow-up date, estimated deal value, lost reason, contact timestamps
--   * inquiry_activity: a timeline of notes, calls, emails and stage changes
-- Written only by trusted server code (service role); the owner may read and
-- manage the timeline through RLS, like the other CRM tables.
-- ==============================================================================

-- 1. New stage "proposal"
ALTER TABLE public.project_inquiries
  DROP CONSTRAINT IF EXISTS project_inquiries_status_check;
ALTER TABLE public.project_inquiries
  ADD CONSTRAINT project_inquiries_status_check
  CHECK (status IN ('new', 'read', 'replied', 'proposal', 'won', 'lost', 'spam'));

-- 2. CRM columns
ALTER TABLE public.project_inquiries
  ADD COLUMN IF NOT EXISTS follow_up_at timestamptz,
  ADD COLUMN IF NOT EXISTS deal_value_eur integer,
  ADD COLUMN IF NOT EXISTS lost_reason text,
  ADD COLUMN IF NOT EXISTS last_contacted_at timestamptz,
  ADD COLUMN IF NOT EXISTS first_response_at timestamptz,
  ADD COLUMN IF NOT EXISTS status_changed_at timestamptz;

UPDATE public.project_inquiries
  SET status_changed_at = created_at
  WHERE status_changed_at IS NULL;

ALTER TABLE public.project_inquiries
  ALTER COLUMN status_changed_at SET DEFAULT now(),
  ALTER COLUMN status_changed_at SET NOT NULL;

ALTER TABLE public.project_inquiries
  DROP CONSTRAINT IF EXISTS project_inquiries_deal_value_check;
ALTER TABLE public.project_inquiries
  ADD CONSTRAINT project_inquiries_deal_value_check
  CHECK (deal_value_eur IS NULL OR deal_value_eur >= 0);

CREATE INDEX IF NOT EXISTS project_inquiries_follow_up_idx
  ON public.project_inquiries (follow_up_at)
  WHERE follow_up_at IS NOT NULL;

-- 3. Activity timeline
CREATE TABLE IF NOT EXISTS public.inquiry_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_id uuid NOT NULL REFERENCES public.project_inquiries(id) ON DELETE CASCADE,
  kind text NOT NULL
    CHECK (kind IN ('note', 'call', 'email', 'whatsapp', 'meeting', 'status', 'follow_up', 'system')),
  body text NOT NULL DEFAULT '',
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS inquiry_activity_inquiry_idx
  ON public.inquiry_activity (inquiry_id, created_at DESC);

ALTER TABLE public.inquiry_activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inquiry_activity FROM anon;

DROP POLICY IF EXISTS "owner manages inquiry activity" ON public.inquiry_activity;
CREATE POLICY "owner manages inquiry activity"
  ON public.inquiry_activity
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- 4. Make the API see the new columns and table straight away
NOTIFY pgrst, 'reload schema';
