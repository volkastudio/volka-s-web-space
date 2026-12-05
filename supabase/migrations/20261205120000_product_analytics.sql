-- ==============================================================================
-- Migration: 20261205120000_product_analytics.sql
-- Description: Product page analytics (Ventes → Statistiques), built on the existing first-party
--              site_events table. No new table: the product pages send sales_view, engagement,
--              sales_cta_click, sales_outbound and sales_lead events (anonymous, no cookie).
-- ==============================================================================

-- 1. Allow the new event name for direct inserts (the ingest endpoint uses the service role anyway).
DROP POLICY IF EXISTS "Public can record site events" ON public.site_events;
CREATE POLICY "Public can record site events"
  ON public.site_events
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(path) <= 256
    AND char_length(visitor_hash) >= 16
    AND event_name IN (
      'pageview', 'read', 'engagement',
      'cta_start_click', 'pricing_view', 'start_step_view', 'start_submit',
      'audit_start', 'audit_submit', 'whatsapp_click', 'report_view',
      'sales_view', 'sales_cta_click', 'sales_region_pick', 'sales_outbound', 'sales_lead',
      'post_cta_click', 'post_social_click'
    )
  );

-- 2. One call returns everything the Statistiques page shows.
--    Raw events are kept 30 days, so the window is capped at 30 days.
--    Visitors are anonymous daily hashes: someone back on another day counts again.
CREATE OR REPLACE FUNCTION public.product_analytics(p_days integer DEFAULT 30, p_slug text DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH ev AS (
    SELECT
      event_name,
      entity_id AS slug,
      visitor_hash,
      COALESCE(NULLIF(source, ''), 'direct') AS src,
      NULLIF(utm_campaign, '') AS campaign,
      COALESCE(device_class, 'unknown') AS device,
      COALESCE(country, '—') AS country,
      metadata->>'hero_style' AS hero_style,
      COALESCE(metadata->>'location', 'hero') AS location,
      created_at
    FROM public.site_events
    WHERE entity_type = 'sales'
      AND event_name IN ('sales_view', 'engagement', 'sales_cta_click', 'sales_outbound', 'sales_lead')
      AND created_at >= now() - make_interval(days => GREATEST(1, LEAST(COALESCE(p_days, 30), 30)))
      AND (p_slug IS NULL OR entity_id = p_slug)
  ),
  dims AS (
    SELECT 'source' AS dim, src AS key, event_name, visitor_hash FROM ev
    UNION ALL SELECT 'campaign', campaign, event_name, visitor_hash FROM ev WHERE campaign IS NOT NULL
    UNION ALL SELECT 'device', device, event_name, visitor_hash FROM ev
    UNION ALL SELECT 'country', country, event_name, visitor_hash FROM ev
    UNION ALL SELECT 'style', hero_style, event_name, visitor_hash FROM ev WHERE hero_style IS NOT NULL
    UNION ALL SELECT 'product', slug, event_name, visitor_hash FROM ev WHERE slug IS NOT NULL
    UNION ALL SELECT 'button', location, event_name, visitor_hash FROM ev WHERE event_name = 'sales_cta_click'
  ),
  agg AS (
    SELECT
      dim,
      key,
      COUNT(*) FILTER (WHERE event_name = 'sales_view') AS views,
      COUNT(DISTINCT visitor_hash) FILTER (WHERE event_name = 'sales_view') AS visitors,
      COUNT(*) FILTER (WHERE event_name = 'sales_cta_click') AS cta_clicks,
      COUNT(*) FILTER (WHERE event_name = 'sales_outbound') AS outbound,
      COUNT(*) FILTER (WHERE event_name = 'sales_lead') AS leads
    FROM dims
    GROUP BY dim, key
  ),
  ranked AS (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY dim ORDER BY views DESC, cta_clicks DESC) AS rn
    FROM agg
  )
  SELECT jsonb_build_object(
    'totals', (
      SELECT jsonb_build_object(
        'views', COUNT(*) FILTER (WHERE event_name = 'sales_view'),
        'visitors', COUNT(DISTINCT visitor_hash) FILTER (WHERE event_name = 'sales_view'),
        'engaged', COUNT(DISTINCT visitor_hash) FILTER (WHERE event_name = 'engagement'),
        'cta_clicks', COUNT(*) FILTER (WHERE event_name = 'sales_cta_click'),
        'cta_visitors', COUNT(DISTINCT visitor_hash) FILTER (WHERE event_name = 'sales_cta_click'),
        'outbound', COUNT(*) FILTER (WHERE event_name = 'sales_outbound'),
        'outbound_visitors', COUNT(DISTINCT visitor_hash) FILTER (WHERE event_name = 'sales_outbound'),
        'leads', COUNT(*) FILTER (WHERE event_name = 'sales_lead')
      ) FROM ev
    ),
    'by_day', COALESCE((
      SELECT jsonb_agg(d ORDER BY d.day)
      FROM (
        SELECT
          to_char((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD') AS day,
          COUNT(*) FILTER (WHERE event_name = 'sales_view') AS views,
          COUNT(*) FILTER (WHERE event_name = 'sales_cta_click') AS cta_clicks,
          COUNT(*) FILTER (WHERE event_name = 'sales_outbound') AS outbound
        FROM ev
        GROUP BY 1
      ) d
    ), '[]'::jsonb),
    'dims', COALESCE((
      SELECT jsonb_object_agg(g.dim, g.rows)
      FROM (
        SELECT dim, jsonb_agg(to_jsonb(r) - 'dim' - 'rn' ORDER BY r.views DESC, r.cta_clicks DESC) AS rows
        FROM ranked r
        WHERE r.rn <= 12
        GROUP BY dim
      ) g
    ), '{}'::jsonb)
  );
$$;

-- Only the server (service role) may call it.
REVOKE ALL ON FUNCTION public.product_analytics(integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.product_analytics(integer, text) TO service_role;

COMMENT ON FUNCTION public.product_analytics(integer, text) IS
  'Funnel, sources, devices, countries, hero style and button breakdown for product pages, from site_events (30 days).';
