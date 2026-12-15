-- ==============================================================================
-- Migration: 20261214100000_media_cache_control.sql
-- Description: Long browser/CDN caching for files already in the "media" bucket.
--   File names carry a timestamp, so a file never changes after upload. Supabase serves the
--   cacheControl stored on each object; the default is "no-cache", which forces every repeat
--   visit to download every image again. New uploads set this from the back office
--   (src/lib/admin/storage-upload.ts); this updates the existing ones.
--
-- If your role cannot update storage.objects, run the same statement in the Supabase SQL editor.
-- ==============================================================================

UPDATE storage.objects
SET metadata = COALESCE(metadata, '{}'::jsonb)
  || jsonb_build_object('cacheControl', 'max-age=31536000, immutable')
WHERE bucket_id = 'media'
  AND COALESCE(metadata ->> 'cacheControl', '') <> 'max-age=31536000, immutable';
