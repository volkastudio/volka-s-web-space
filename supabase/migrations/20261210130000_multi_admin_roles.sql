-- ==============================================================================
-- Migration: 20261210130000_multi_admin_roles.sql
-- Description: Several administrators with different roles.
--   * new roles « admin » (everything except team management) and « viewer » (read only)
--   * admins can be deactivated without being deleted (active) and have a display name
--   * database guard: the last active owner can never be removed, demoted or deactivated
--   * admin_users can only be written by trusted server code (service role)
-- ==============================================================================

-- 1. Allow the two new roles (drop whatever CHECK currently constrains "role", then recreate it)
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.admin_users'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.admin_users DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.admin_users
  ADD CONSTRAINT admin_users_role_check
  CHECK (role IN ('owner', 'admin', 'sales', 'editor', 'viewer'));

-- 2. Account state and labels
ALTER TABLE public.admin_users
  ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS display_name text,
  ADD COLUMN IF NOT EXISTS invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- 3. has_role(): « admin » passes every role check used by the existing RLS policies
--    (the policies stay owner-level; server functions enforce the finer permissions).
--    A deactivated account never passes.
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
      AND active
      AND (
        role = required_role
        OR (required_role = 'editor' AND role IN ('owner', 'admin', 'editor'))
        OR (required_role = 'sales' AND role IN ('owner', 'admin', 'sales'))
        OR role IN ('owner', 'admin')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users WHERE user_id = auth.uid() AND active
  );
$$;

-- 4. The last active owner can never disappear
CREATE OR REPLACE FUNCTION public.guard_last_owner()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.role = 'owner' AND OLD.active THEN
    IF TG_OP = 'DELETE' OR NEW.role <> 'owner' OR NEW.active = false THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.admin_users
        WHERE role = 'owner' AND active AND user_id <> OLD.user_id
      ) THEN
        RAISE EXCEPTION 'Au moins un propriétaire actif est requis.';
      END IF;
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS admin_users_guard_last_owner ON public.admin_users;
CREATE TRIGGER admin_users_guard_last_owner
  BEFORE UPDATE OR DELETE ON public.admin_users
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_last_owner();

-- 5. Writes to admin_users only through server code (service role). Each admin may still read his own row.
REVOKE INSERT, UPDATE, DELETE ON public.admin_users FROM anon, authenticated;
