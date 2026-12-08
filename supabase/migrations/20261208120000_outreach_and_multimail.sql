-- ==============================================================================
-- Migration: 20261208120000_outreach_and_multimail.sql
-- Description: Multi-mailbox SMTP/IMAP accounts, unified header sync, signatures,
--              HTML/text templates, prospects CRM, country rules, suppressed domains,
--              and cold outreach campaigns with sequences, manual tasks & approval.
-- ==============================================================================

-- 1. Mail accounts (credentials encrypted AES-256-GCM; direct client access revoked)
CREATE TABLE IF NOT EXISTS public.mail_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  display_name text NOT NULL DEFAULT '',
  smtp_host text NOT NULL DEFAULT 'smtp.hostinger.com',
  smtp_port integer NOT NULL DEFAULT 465 CHECK (smtp_port IN (465, 587)),
  smtp_secure boolean NOT NULL DEFAULT true,
  imap_host text NOT NULL DEFAULT 'imap.hostinger.com',
  imap_port integer NOT NULL DEFAULT 993 CHECK (imap_port = 993),
  imap_secure boolean NOT NULL DEFAULT true,
  username text NOT NULL,
  password_encrypted text,
  uses_env_fallback boolean NOT NULL DEFAULT false,
  daily_limit integer NOT NULL DEFAULT 30 CHECK (daily_limit BETWEEN 1 AND 200),
  warmup_enabled boolean NOT NULL DEFAULT true,
  warmup_started_at timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'error')),
  pause_reason text,
  last_uid integer NOT NULL DEFAULT 0,
  last_sent_uid integer NOT NULL DEFAULT 0,
  last_synced_at timestamptz,
  last_error text,
  dns_status jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS mail_accounts_email_lower_idx
  ON public.mail_accounts (lower(email));

ALTER TABLE public.mail_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mail_accounts FROM anon, authenticated;

-- 2. Mail signatures
CREATE TABLE IF NOT EXISTS public.mail_signatures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid REFERENCES public.mail_accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  html_body text NOT NULL DEFAULT '',
  text_body text NOT NULL DEFAULT '',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mail_signatures_account_idx
  ON public.mail_signatures (account_id);

ALTER TABLE public.mail_signatures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mail_signatures FROM anon;

DROP POLICY IF EXISTS "owner manages mail signatures" ON public.mail_signatures;
CREATE POLICY "owner manages mail signatures"
  ON public.mail_signatures
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- 3. Mail templates
CREATE TABLE IF NOT EXISTS public.mail_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL DEFAULT 'outreach' CHECK (category IN ('outreach', 'reply', 'proposal', 'follow_up')),
  language text NOT NULL DEFAULT 'fr' CHECK (language IN ('fr', 'en')),
  subject text NOT NULL DEFAULT '',
  html_body text NOT NULL DEFAULT '',
  text_body text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.mail_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mail_templates FROM anon;

DROP POLICY IF EXISTS "owner manages mail templates" ON public.mail_templates;
CREATE POLICY "owner manages mail templates"
  ON public.mail_templates
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- 4. Prospects CRM
CREATE TABLE IF NOT EXISTS public.prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  first_name text NOT NULL DEFAULT '',
  last_name text NOT NULL DEFAULT '',
  company text NOT NULL DEFAULT '',
  job_title text NOT NULL DEFAULT '',
  website text,
  linkedin_url text,
  instagram_handle text,
  phone text,
  country text NOT NULL,
  city text,
  language text NOT NULL DEFAULT 'fr' CHECK (language IN ('fr', 'en')),
  sector text,
  company_size text,
  source text NOT NULL,
  collected_at timestamptz NOT NULL DEFAULT now(),
  legal_basis text NOT NULL DEFAULT 'legitimate_interest'
    CHECK (legal_basis IN ('legitimate_interest', 'consent', 'existing_client')),
  tags text[] NOT NULL DEFAULT '{}'::text[],
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'replied', 'qualified', 'proposal', 'won', 'lost', 'unsubscribed', 'bounced')),
  priority text NOT NULL DEFAULT 'warm' CHECK (priority IN ('hot', 'warm', 'cold')),
  email_status text NOT NULL DEFAULT 'unverified'
    CHECK (email_status IN ('unverified', 'valid', 'risky', 'invalid', 'bounced')),
  custom_first_line text NOT NULL DEFAULT '',
  internal_notes text,
  preferred_account_id uuid REFERENCES public.mail_accounts(id) ON DELETE SET NULL,
  last_contacted_at timestamptz,
  last_replied_at timestamptz,
  follow_up_at timestamptz,
  import_batch_id uuid REFERENCES public.import_batches(id) ON DELETE SET NULL,
  linked_inquiry_id uuid REFERENCES public.project_inquiries(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS prospects_email_lower_idx
  ON public.prospects (lower(email));
CREATE INDEX IF NOT EXISTS prospects_status_idx
  ON public.prospects (status);
CREATE INDEX IF NOT EXISTS prospects_country_idx
  ON public.prospects (upper(country));
CREATE INDEX IF NOT EXISTS prospects_follow_up_idx
  ON public.prospects (follow_up_at)
  WHERE follow_up_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS prospects_import_batch_idx
  ON public.prospects (import_batch_id)
  WHERE import_batch_id IS NOT NULL;

ALTER TABLE public.prospects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.prospects FROM anon;

DROP POLICY IF EXISTS "owner manages prospects" ON public.prospects;
CREATE POLICY "owner manages prospects"
  ON public.prospects
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- 5. Prospect activity timeline
CREATE TABLE IF NOT EXISTS public.prospect_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.prospects(id) ON DELETE CASCADE,
  kind text NOT NULL
    CHECK (kind IN ('note', 'email', 'call', 'whatsapp', 'meeting', 'status', 'follow_up', 'system')),
  body text NOT NULL DEFAULT '',
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS prospect_activity_prospect_idx
  ON public.prospect_activity (prospect_id, created_at DESC);

ALTER TABLE public.prospect_activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.prospect_activity FROM anon;

DROP POLICY IF EXISTS "owner manages prospect activity" ON public.prospect_activity;
CREATE POLICY "owner manages prospect activity"
  ON public.prospect_activity
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- 6. Synced message headers (mailbox stays source of truth for full bodies)
CREATE TABLE IF NOT EXISTS public.mail_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.mail_accounts(id) ON DELETE CASCADE,
  folder text NOT NULL DEFAULT 'INBOX',
  uid integer NOT NULL,
  message_id text,
  in_reply_to text,
  references_ids text[] NOT NULL DEFAULT '{}'::text[],
  thread_key text NOT NULL DEFAULT '',
  direction text NOT NULL DEFAULT 'inbound' CHECK (direction IN ('inbound', 'outbound')),
  from_name text NOT NULL DEFAULT '',
  from_address text NOT NULL DEFAULT '',
  to_addresses jsonb NOT NULL DEFAULT '[]'::jsonb,
  reply_to_address text,
  contact_address text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  snippet text NOT NULL DEFAULT '',
  sent_at timestamptz,
  seen boolean NOT NULL DEFAULT false,
  flagged boolean NOT NULL DEFAULT false,
  kind text NOT NULL DEFAULT 'normal' CHECK (kind IN ('normal', 'bounce', 'auto_reply')),
  prospect_id uuid REFERENCES public.prospects(id) ON DELETE SET NULL,
  inquiry_id uuid REFERENCES public.project_inquiries(id) ON DELETE SET NULL,
  buyer_id uuid REFERENCES public.buyers(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, folder, uid)
);

CREATE INDEX IF NOT EXISTS mail_messages_sent_at_idx
  ON public.mail_messages (sent_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS mail_messages_account_idx
  ON public.mail_messages (account_id, folder, sent_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS mail_messages_thread_idx
  ON public.mail_messages (thread_key)
  WHERE thread_key <> '';
CREATE INDEX IF NOT EXISTS mail_messages_contact_idx
  ON public.mail_messages (lower(contact_address));
CREATE INDEX IF NOT EXISTS mail_messages_message_id_idx
  ON public.mail_messages (message_id)
  WHERE message_id IS NOT NULL;

ALTER TABLE public.mail_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mail_messages FROM anon;

DROP POLICY IF EXISTS "owner manages mail messages" ON public.mail_messages;
CREATE POLICY "owner manages mail messages"
  ON public.mail_messages
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- 7. Internal notes on mail conversations
CREATE TABLE IF NOT EXISTS public.mail_thread_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_key text NOT NULL,
  contact_email text,
  body text NOT NULL,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS mail_thread_notes_key_idx
  ON public.mail_thread_notes (thread_key, created_at DESC);

ALTER TABLE public.mail_thread_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mail_thread_notes FROM anon;

DROP POLICY IF EXISTS "owner manages mail thread notes" ON public.mail_thread_notes;
CREATE POLICY "owner manages mail thread notes"
  ON public.mail_thread_notes
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- 8. Country rules for legal prospecting compliance
CREATE TABLE IF NOT EXISTS public.country_rules (
  country_code text PRIMARY KEY,
  country_name text NOT NULL,
  regime text NOT NULL CHECK (regime IN ('allowed', 'consent_required', 'forbidden')),
  note text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.country_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.country_rules FROM anon;

DROP POLICY IF EXISTS "owner manages country rules" ON public.country_rules;
CREATE POLICY "owner manages country rules"
  ON public.country_rules
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

INSERT INTO public.country_rules (country_code, country_name, regime, note)
VALUES
  ('FR', 'France', 'allowed', 'B2B permis sans accord préalable si adresse professionnelle, objet lié à la fonction et opposition simple (CNIL).'),
  ('GB', 'Royaume-Uni', 'allowed', 'B2B permis pour les sociétés (limited companies / LLP) ; les entrepreneurs individuels (sole traders) relèvent du consentement.'),
  ('DE', 'Allemagne', 'consent_required', 'Accord préalable requis (UWG §7).'),
  ('BE', 'Belgique', 'allowed', 'B2B permis sur adresse professionnelle générique ou liée à la fonction.'),
  ('CH', 'Suisse', 'allowed', 'B2B permis avec lien d''opposition et identité complète.'),
  ('BJ', 'Bénin', 'consent_required', 'Afrique de l''Ouest (Code du Numérique) : à activer après validation juridique locale.'),
  ('SN', 'Sénégal', 'consent_required', 'Afrique de l''Ouest (CDP) : à activer après validation juridique locale.'),
  ('CI', 'Côte d''Ivoire', 'consent_required', 'Afrique de l''Ouest (ARTCI) : à activer après validation juridique locale.'),
  ('TG', 'Togo', 'consent_required', 'Afrique de l''Ouest (IPDCP) : à activer après validation juridique locale.'),
  ('US', 'États-Unis', 'allowed', 'CAN-SPAM : adresse postale et désinscription obligatoire.'),
  ('CA', 'Canada', 'consent_required', 'LCAP (CASL) : consentement requis sauf relation d''affaires existante.')
ON CONFLICT (country_code) DO NOTHING;

-- 9. Suppressed domains
CREATE TABLE IF NOT EXISTS public.suppressed_domains (
  domain text PRIMARY KEY,
  reason text NOT NULL DEFAULT 'manual',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.suppressed_domains ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.suppressed_domains FROM anon;

DROP POLICY IF EXISTS "owner manages suppressed domains" ON public.suppressed_domains;
CREATE POLICY "owner manages suppressed domains"
  ON public.suppressed_domains
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- 10. Outreach campaigns
CREATE TABLE IF NOT EXISTS public.outreach_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  utm_campaign text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused', 'completed', 'archived')),
  account_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  daily_cap integer NOT NULL DEFAULT 30 CHECK (daily_cap BETWEEN 1 AND 500),
  send_days integer[] NOT NULL DEFAULT '{1,2,3,4,5}'::integer[],
  send_window_start text NOT NULL DEFAULT '08:30',
  send_window_end text NOT NULL DEFAULT '17:30',
  timezone text NOT NULL DEFAULT 'Europe/Paris',
  min_gap_minutes integer NOT NULL DEFAULT 4 CHECK (min_gap_minutes BETWEEN 1 AND 120),
  require_approval boolean NOT NULL DEFAULT true,
  include_unsubscribe boolean NOT NULL DEFAULT true,
  postal_address text NOT NULL DEFAULT 'Volka Studio — Cotonou, Bénin · hello@volkastudio.com',
  starts_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.outreach_campaigns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.outreach_campaigns FROM anon;

DROP POLICY IF EXISTS "owner manages outreach campaigns" ON public.outreach_campaigns;
CREATE POLICY "owner manages outreach campaigns"
  ON public.outreach_campaigns
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- 11. Outreach steps
CREATE TABLE IF NOT EXISTS public.outreach_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.outreach_campaigns(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position >= 1),
  delay_days smallint NOT NULL DEFAULT 0 CHECK (delay_days >= 0),
  step_type text NOT NULL DEFAULT 'email' CHECK (step_type IN ('email', 'manual_whatsapp', 'manual_call')),
  subject text NOT NULL DEFAULT '',
  body_text text NOT NULL DEFAULT '',
  body_html text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, position)
);

ALTER TABLE public.outreach_steps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.outreach_steps FROM anon;

DROP POLICY IF EXISTS "owner manages outreach steps" ON public.outreach_steps;
CREATE POLICY "owner manages outreach steps"
  ON public.outreach_steps
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- 12. Outreach enrollments
CREATE TABLE IF NOT EXISTS public.outreach_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.outreach_campaigns(id) ON DELETE CASCADE,
  prospect_id uuid NOT NULL REFERENCES public.prospects(id) ON DELETE CASCADE,
  account_id uuid REFERENCES public.mail_accounts(id) ON DELETE SET NULL,
  current_step smallint NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'replied', 'bounced', 'unsubscribed', 'completed', 'paused', 'excluded')),
  exclude_reason text,
  next_run_at timestamptz,
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  stopped_at timestamptz,
  UNIQUE (campaign_id, prospect_id)
);

CREATE INDEX IF NOT EXISTS outreach_enrollments_campaign_idx
  ON public.outreach_enrollments (campaign_id, status);
CREATE INDEX IF NOT EXISTS outreach_enrollments_prospect_idx
  ON public.outreach_enrollments (prospect_id, status);

ALTER TABLE public.outreach_enrollments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.outreach_enrollments FROM anon;

DROP POLICY IF EXISTS "owner manages outreach enrollments" ON public.outreach_enrollments;
CREATE POLICY "owner manages outreach enrollments"
  ON public.outreach_enrollments
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- 13. Outreach sends log (unique per enrollment + step to prevent double send)
CREATE TABLE IF NOT EXISTS public.outreach_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.outreach_campaigns(id) ON DELETE CASCADE,
  enrollment_id uuid NOT NULL REFERENCES public.outreach_enrollments(id) ON DELETE CASCADE,
  step_id uuid NOT NULL REFERENCES public.outreach_steps(id) ON DELETE CASCADE,
  prospect_id uuid NOT NULL REFERENCES public.prospects(id) ON DELETE CASCADE,
  account_id uuid REFERENCES public.mail_accounts(id) ON DELETE SET NULL,
  step_type text NOT NULL DEFAULT 'email' CHECK (step_type IN ('email', 'manual_whatsapp', 'manual_call')),
  status text NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'scheduled', 'sending', 'sent', 'failed', 'skipped', 'cancelled', 'bounced', 'task_due', 'task_done')),
  scheduled_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  sent_at timestamptz,
  message_id text,
  rendered_subject text NOT NULL DEFAULT '',
  rendered_body text NOT NULL DEFAULT '',
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (enrollment_id, step_id)
);

CREATE INDEX IF NOT EXISTS outreach_sends_due_idx
  ON public.outreach_sends (status, scheduled_at);
CREATE INDEX IF NOT EXISTS outreach_sends_account_sent_idx
  ON public.outreach_sends (account_id, sent_at DESC)
  WHERE sent_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS outreach_sends_message_id_idx
  ON public.outreach_sends (message_id)
  WHERE message_id IS NOT NULL;

ALTER TABLE public.outreach_sends ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.outreach_sends FROM anon;

DROP POLICY IF EXISTS "owner manages outreach sends" ON public.outreach_sends;
CREATE POLICY "owner manages outreach sends"
  ON public.outreach_sends
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
