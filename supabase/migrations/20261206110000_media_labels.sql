-- ==============================================================================
-- Migration: 20261206110000_media_labels.sql
-- Description: display names for files of the Médiathèque.
--   Renaming a media only changes the name shown in the back office. The file's
--   path in storage (and so its public URL) never changes, so the pages, case
--   studies, posts and products that use it keep working.
-- Read and written by trusted server code (service role); admins may also manage
--   it through RLS, like the other back office tables.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.media_labels (
  path text PRIMARY KEY,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 120),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.media_labels ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage media labels" ON public.media_labels;
CREATE POLICY "Admins manage media labels"
  ON public.media_labels
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
