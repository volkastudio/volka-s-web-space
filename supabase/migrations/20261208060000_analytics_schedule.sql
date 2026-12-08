-- ==============================================================================
-- Migration: 20261208060000_analytics_schedule.sql
-- Description: Make sure the daily totals are really computed.
-- Before this, nothing ran rollup_daily_analytics: the 7/30/90-day views only had today's data.
-- The back office also repairs missing days when the Statistics page is opened, so this is a
-- second safety net, not the only one.
-- ==============================================================================

-- 1. Fill in the days already stored (idempotent: safe to run again)
DO $$
DECLARE
  d date;
BEGIN
  FOR d IN SELECT generate_series(current_date - 30, current_date - 1, interval '1 day')::date LOOP
    PERFORM public.rollup_daily_analytics(d);
  END LOOP;
END;
$$;

-- 2. Run it every night, when pg_cron is available on this project (Supabase: Database > Extensions)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;

    -- Replace any previous schedule with the same name
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'volka-analytics-nightly';

    -- 00:15 UTC: roll up the last 3 finished days first, then purge raw events older than 30 days
    PERFORM cron.schedule(
      'volka-analytics-nightly',
      '15 0 * * *',
      $job$
        SELECT public.rollup_daily_analytics((current_date - 3));
        SELECT public.rollup_daily_analytics((current_date - 2));
        SELECT public.rollup_daily_analytics((current_date - 1));
        SELECT public.purge_old_site_events(30);
      $job$
    );
  ELSE
    RAISE NOTICE 'pg_cron is not available: daily totals are computed when the Statistics page is opened.';
  END IF;
END;
$$;
