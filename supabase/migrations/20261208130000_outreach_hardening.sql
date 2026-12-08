-- Outreach hardening
-- Le moteur d'envoi des suivis acheteurs verrouille désormais chaque ligne (scheduled -> sending)
-- pour éviter un double envoi si deux passages du cron se chevauchent.
ALTER TABLE public.email_sends
  DROP CONSTRAINT IF EXISTS email_sends_status_check;
ALTER TABLE public.email_sends
  ADD CONSTRAINT email_sends_status_check
    CHECK (status IN ('scheduled', 'sending', 'sent', 'failed', 'skipped', 'cancelled'));
