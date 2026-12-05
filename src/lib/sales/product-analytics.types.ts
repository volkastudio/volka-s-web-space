export interface ProductAnalyticsRow {
  key: string;
  views: number;
  visitors: number;
  cta_clicks: number;
  outbound: number;
  leads: number;
}

export interface ProductAnalytics {
  days: number;
  totals: {
    views: number;
    visitors: number;
    /** Visitors who scrolled 30 % of the page or stayed 20 seconds. */
    engaged: number;
    cta_clicks: number;
    cta_visitors: number;
    outbound: number;
    outbound_visitors: number;
    leads: number;
  };
  by_day: { day: string; views: number; cta_clicks: number; outbound: number }[];
  source: ProductAnalyticsRow[];
  campaign: ProductAnalyticsRow[];
  device: ProductAnalyticsRow[];
  country: ProductAnalyticsRow[];
  /** One row per hero style ("card" / "photo"), to compare them. */
  style: ProductAnalyticsRow[];
  product: ProductAnalyticsRow[];
  /** Which buy button was clicked (hero or the sticky bar). Only cta_clicks is filled. */
  button: ProductAnalyticsRow[];
  /** Buyers recorded in Acheteurs over the period (manual entries and CSV imports). */
  purchases: { count: number; revenue: Record<string, number> };
}
