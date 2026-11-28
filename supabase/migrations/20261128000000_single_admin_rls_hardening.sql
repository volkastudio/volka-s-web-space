-- ==============================================================================
-- Migration: 20261128000000_single_admin_rls_hardening.sql
-- Description: Hardens RLS policies to require owner role via public.has_role('owner')
--              and removes direct client writes to security/audit/health log tables
--              and direct client reads of ig_connection (protects Meta access_token).
-- ==============================================================================

-- 0. Make public.has_role VOLATILE (matches is_admin() fix in Phase 5)
CREATE OR REPLACE FUNCTION public.has_role(required_role text)
RETURNS boolean
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users
    WHERE user_id = auth.uid()
      AND (
        role = required_role
        OR (required_role = 'editor' AND role IN ('owner', 'editor'))
        OR (required_role = 'sales' AND role IN ('owner', 'sales'))
        OR role = 'owner'
      )
  );
$$;

-- 1. Security, Health, Login & Audit Logs:
--    Written exclusively by trusted server code (service_role).
--    Owner may read via RLS; no client INSERT/UPDATE/DELETE allowed.
DROP POLICY IF EXISTS "admin reads security events" ON public.security_events;
DROP POLICY IF EXISTS "admin inserts security events" ON public.security_events;
CREATE POLICY "owner reads security events"
  ON public.security_events
  FOR SELECT
  TO authenticated
  USING (public.has_role('owner'));

DROP POLICY IF EXISTS "admin reads health checks" ON public.health_checks;
DROP POLICY IF EXISTS "admin manages health checks" ON public.health_checks;
CREATE POLICY "owner reads health checks"
  ON public.health_checks
  FOR SELECT
  TO authenticated
  USING (public.has_role('owner'));

DROP POLICY IF EXISTS "admin reads login attempts" ON public.login_attempts;
DROP POLICY IF EXISTS "admin inserts login attempts" ON public.login_attempts;
CREATE POLICY "owner reads login attempts"
  ON public.login_attempts
  FOR SELECT
  TO authenticated
  USING (public.has_role('owner'));

DROP POLICY IF EXISTS "admin reads audit log" ON public.admin_audit_log;
DROP POLICY IF EXISTS "admin inserts audit log" ON public.admin_audit_log;
CREATE POLICY "owner reads audit log"
  ON public.admin_audit_log
  FOR SELECT
  TO authenticated
  USING (public.has_role('owner'));

-- 2. Instagram Connection & Automation:
--    ig_connection contains Meta access_token; revoke direct browser table access
--    completely (server functions read/write via service_role and strip access_token).
REVOKE ALL ON public.ig_connection FROM anon, authenticated;
DROP POLICY IF EXISTS "Admins can view ig_connection" ON public.ig_connection;
DROP POLICY IF EXISTS "Admins can update ig_connection" ON public.ig_connection;

DROP POLICY IF EXISTS "Admins manage ig_automations" ON public.ig_automations;
CREATE POLICY "owner manages ig_automations"
  ON public.ig_automations
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "Admins manage ig_automation_targets" ON public.ig_automation_targets;
CREATE POLICY "owner manages ig_automation_targets"
  ON public.ig_automation_targets
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "Admins can view ig_events" ON public.ig_events;
DROP POLICY IF EXISTS "Admins can update ig_events" ON public.ig_events;
CREATE POLICY "owner manages ig_events"
  ON public.ig_events
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "Admins can view and edit ig_contacts" ON public.ig_contacts;
CREATE POLICY "owner manages ig_contacts"
  ON public.ig_contacts
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

-- 3. Site Settings & Content Tables: restrict admin mutations to owner
DROP POLICY IF EXISTS "admin manages settings" ON public.site_settings;
CREATE POLICY "owner manages settings"
  ON public.site_settings
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin all" ON public.case_studies;
CREATE POLICY "owner manages case_studies"
  ON public.case_studies
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin all posts" ON public.posts;
CREATE POLICY "owner manages posts"
  ON public.posts
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin writes media" ON storage.objects;
CREATE POLICY "owner writes media"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (bucket_id = 'media' AND public.has_role('owner'))
  WITH CHECK (bucket_id = 'media' AND public.has_role('owner'));

-- 4. Inquiries, Audits, Sales & Analytics: restrict admin access to owner
DROP POLICY IF EXISTS "admin reads inquiries" ON public.project_inquiries;
CREATE POLICY "owner reads inquiries"
  ON public.project_inquiries
  FOR SELECT
  TO authenticated
  USING (public.has_role('owner'));

DROP POLICY IF EXISTS "admin updates inquiries" ON public.project_inquiries;
CREATE POLICY "owner updates inquiries"
  ON public.project_inquiries
  FOR UPDATE
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin reads audit requests" ON public.audit_requests;
DROP POLICY IF EXISTS "admin manages audit requests" ON public.audit_requests;
CREATE POLICY "owner manages audit requests"
  ON public.audit_requests
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin manages findings library" ON public.audit_findings_library;
CREATE POLICY "owner manages findings library"
  ON public.audit_findings_library
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin manages audit reports" ON public.audit_reports;
CREATE POLICY "owner manages audit reports"
  ON public.audit_reports
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin manages products" ON public.digital_products;
CREATE POLICY "owner manages products"
  ON public.digital_products
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin manages product regions" ON public.product_regions;
CREATE POLICY "owner manages product regions"
  ON public.product_regions
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin manages buyers" ON public.buyers;
CREATE POLICY "owner manages buyers"
  ON public.buyers
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin manages suppressions" ON public.email_suppressions;
CREATE POLICY "owner manages suppressions"
  ON public.email_suppressions
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin manages import batches" ON public.import_batches;
CREATE POLICY "owner manages import batches"
  ON public.import_batches
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin manages email sequences" ON public.email_sequences;
CREATE POLICY "owner manages email sequences"
  ON public.email_sequences
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin manages sequence steps" ON public.email_sequence_steps;
CREATE POLICY "owner manages sequence steps"
  ON public.email_sequence_steps
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin manages email sends" ON public.email_sends;
CREATE POLICY "owner manages email sends"
  ON public.email_sends
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin manages webhook events" ON public.webhook_events;
CREATE POLICY "owner manages webhook events"
  ON public.webhook_events
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "admin manages product contacts" ON public.product_contacts;
CREATE POLICY "owner manages product contacts"
  ON public.product_contacts
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "Admins can read site events" ON public.site_events;
CREATE POLICY "owner reads site events"
  ON public.site_events
  FOR SELECT
  TO authenticated
  USING (public.has_role('owner'));

DROP POLICY IF EXISTS "Admins can read daily stats" ON public.daily_stats;
DROP POLICY IF EXISTS "Admins can modify daily stats" ON public.daily_stats;
CREATE POLICY "owner manages daily stats"
  ON public.daily_stats
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "Admins can read daily sources" ON public.daily_sources;
DROP POLICY IF EXISTS "Admins can modify daily sources" ON public.daily_sources;
CREATE POLICY "owner manages daily sources"
  ON public.daily_sources
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));

DROP POLICY IF EXISTS "Admins can read daily entity stats" ON public.daily_entity_stats;
DROP POLICY IF EXISTS "Admins can modify daily entity stats" ON public.daily_entity_stats;
CREATE POLICY "owner manages daily entity stats"
  ON public.daily_entity_stats
  FOR ALL
  TO authenticated
  USING (public.has_role('owner'))
  WITH CHECK (public.has_role('owner'));
