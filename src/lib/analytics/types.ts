// Phase 12: First-party analytics types
export const ALLOWED_EVENT_NAMES = [
  'pageview',
  'read',
  'engagement',
  // Funnel & Conversion events (Phase 12b)
  'cta_start_click',
  'pricing_view',
  'start_step_view',
  'start_submit',
  'audit_start',
  'audit_submit',
  'whatsapp_click',
  'report_view',
  // Sales events (Phase 14 integration)
  'sales_view',
  'sales_cta_click',
  'sales_region_pick',
  'sales_outbound',
  'sales_lead',
  // Content engagement
  'post_cta_click',
  'post_social_click',
  // Recorded automatically from link clicks (see use-page-tracking.ts)
  'outbound_click',
  'contact_click',
] as const;

export type AnalyticsEventName = (typeof ALLOWED_EVENT_NAMES)[number];

export interface ClientEventPayload {
  eventName: AnalyticsEventName;
  path: string;
  entityType?: 'post' | 'case' | 'sales' | 'audit' | 'general';
  entityId?: string;
  source?: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  locale?: 'fr' | 'en';
  durationSeconds?: number;
  scrollDepth?: number;
  sessionId?: string;
  metadata?: Record<string, unknown>;
}

export interface DailyStatPoint {
  date: string;
  views: number;
  visitors: number;
  reads: number;
  avgDurationSeconds: number;
}

export interface AnalyticsOverviewData {
  periodDays: number;
  current: {
    views: number;
    visitors: number;
    reads: number;
    readRate: number;
    pagesPerVisit: number;
    avgDurationSeconds: number;
  };
  previous: {
    views: number;
    visitors: number;
    reads: number;
    readRate: number;
    pagesPerVisit: number;
    avgDurationSeconds: number;
  };
  growth: {
    viewsPercent: number;
    visitorsPercent: number;
    readsPercent: number;
  };
  trend: DailyStatPoint[];
  topPages: Array<{ path: string; views: number; percent: number }>;
  topSources: Array<{ source: string; referrerHost: string; views: number; visitors: number; percent: number }>;
  topCampaigns: Array<{ campaign: string; source: string; views: number }>;
  devices: Array<{ deviceClass: string; views: number; percent: number }>;
  countries: Array<{ country: string; views: number; percent: number }>;
  languages: Array<{ locale: string; views: number; percent: number }>;
}

export interface ContentPerformanceRow {
  entityType: 'post' | 'case';
  entityId: string;
  title: string;
  views: number;
  visitors: number;
  reads: number;
  readRate: number; // percentage 0-100
  avgReadingTimeSeconds: number;
  ctaClicks: number;
  topSource: string;
}

export interface FunnelStepData {
  stepKey: string;
  stepLabel: string;
  count: number;
  conversionFromFirstPercent: number;
  conversionFromPreviousPercent: number;
  dropOffPercent: number;
}

export interface SourcePerformanceRow {
  source: string;
  leads: number;
  won: number;
  lost: number;
  /** Still in play: new, read, replied or proposal. */
  open: number;
  /** Signed value in EUR (deal value, or the offer's starting price when none was entered). */
  wonValue: number;
  openValue: number;
  /** Won ÷ (won + lost), in percent; null until one deal is closed. */
  winRate: number | null;
}

export interface AnalyticsFunnelData {
  periodDays: number;
  /** Raw events are kept 30 days, so the two funnels cover min(periodDays, 30). */
  funnelWindowDays: number;
  projectBriefFunnel: FunnelStepData[];
  auditFunnel: FunnelStepData[];
  /** Channel recorded on each brief when it was sent (Instagram, Google, Direct…). */
  leadsBySource: Array<{ source: string; count: number; percentage: number }>;
  /** Where the prospect says their business is based. */
  leadsByLocation: Array<{ location: string; count: number; percentage: number }>;
  leadsByOffer: Array<{ offer: string; count: number; percentage: number }>;
  sourcePerformance: SourcePerformanceRow[];
  pipelineConversion: {
    newLeads: number;
    inConversation: number;
    proposalSent: number;
    won: number;
    lost: number;
    conversionRate: number;
  };
  lossReasons: Array<{ reason: string; count: number }>;
  /** Average hours from a brief arriving to the first reply; null until one is recorded. */
  avgTimeToReviewHours: number | null;
}

