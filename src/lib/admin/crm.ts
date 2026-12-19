/**
 * Shared CRM vocabulary and pure helpers for the back office: pipeline stages,
 * follow-up logic, lead priority, deal value and the dashboard roll-up.
 *
 * Keep this file free of server-only imports: it is used by the browser (list,
 * board, panel) and by the server functions that build the overview.
 */
import type { Database } from "@/integrations/supabase/types";
import { offers } from "@/data/offers";

export type InquiryRow = Database["public"]["Tables"]["project_inquiries"]["Row"];
export type ActivityRow = Database["public"]["Tables"]["inquiry_activity"]["Row"];

/* ── Stages ────────────────────────────────────────────────────────────── */

export const PIPELINE_STAGES = ["new", "read", "replied", "proposal", "won"] as const;
export const OPEN_STAGES = ["new", "read", "replied", "proposal"] as const;
export const ALL_STATUSES = ["new", "read", "replied", "proposal", "won", "lost", "spam"] as const;

export type InquiryStatus = (typeof ALL_STATUSES)[number];
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export const STATUS_META: Record<
  InquiryStatus,
  { label: string; short: string; hint: string; dot: string; badge: string }
> = {
  new: {
    label: "Nouveau",
    short: "Nouveau",
    hint: "Pas encore ouvert",
    dot: "bg-gold",
    badge: "bg-gold/20 text-gold-ink border-gold/40",
  },
  read: {
    label: "En analyse",
    short: "Analyse",
    hint: "Brief lu, qualification en cours",
    dot: "bg-muted-foreground",
    badge: "bg-muted text-foreground border-border",
  },
  replied: {
    label: "Échange en cours",
    short: "Échange",
    hint: "Première réponse envoyée",
    dot: "bg-pine",
    badge: "bg-pine/15 text-pine border-pine/30",
  },
  proposal: {
    label: "Devis envoyé",
    short: "Devis",
    hint: "Proposition en attente de décision",
    dot: "bg-forest",
    badge: "bg-forest text-mint border-forest",
  },
  won: {
    label: "Gagné",
    short: "Gagné",
    hint: "Projet signé",
    dot: "bg-green-600",
    badge: "bg-green-500/15 text-green-700 border-green-500/30 dark:text-green-400",
  },
  lost: {
    label: "Perdu",
    short: "Perdu",
    hint: "Refusé ou sans suite",
    dot: "bg-muted-foreground/50",
    badge: "bg-muted text-muted-foreground border-border",
  },
  spam: {
    label: "Spam",
    short: "Spam",
    hint: "Hors sujet ou robot",
    dot: "bg-destructive",
    badge: "bg-destructive/15 text-destructive border-destructive/30",
  },
};

const STATUS_SET: ReadonlySet<string> = new Set(ALL_STATUSES);
const OPEN_SET: ReadonlySet<string> = new Set(OPEN_STAGES);

export function asStatus(value: string): InquiryStatus {
  return STATUS_SET.has(value) ? (value as InquiryStatus) : "new";
}

export function isOpen(status: string): boolean {
  return OPEN_SET.has(status);
}

export function nextStage(status: string): PipelineStage | null {
  const i = (PIPELINE_STAGES as readonly string[]).indexOf(status);
  return i >= 0 && i < PIPELINE_STAGES.length - 1 ? (PIPELINE_STAGES[i + 1] ?? null) : null;
}

export const LOST_REASONS = [
  "Budget trop faible",
  "Pas le bon moment",
  "A choisi un autre prestataire",
  "Plus de nouvelles",
  "Hors périmètre",
] as const;

/** What can be logged by hand on the timeline. */
export const CONTACT_KINDS = ["call", "email", "whatsapp", "meeting"] as const;
export const LOG_KINDS = ["note", "call", "email", "whatsapp", "meeting"] as const;
export type LogKind = (typeof LOG_KINDS)[number];

export interface InquiryPatch {
  status?: InquiryStatus;
  internal_notes?: string | null;
  follow_up_at?: string | null;
  deal_value_eur?: number | null;
  lost_reason?: string | null;
}

/* ── Time ──────────────────────────────────────────────────────────────── */

export const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function endOfToday(now: Date = new Date()): Date {
  const x = new Date(now);
  x.setHours(23, 59, 59, 999);
  return x;
}

/** A follow-up is always set for 09:00 local time on the chosen day. */
export function inDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
}

/** yyyy-mm-dd in local time, for <input type="date">. */
export function toDateInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function fromDateInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(`${value}T09:00:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

const rtf = new Intl.RelativeTimeFormat("fr", { numeric: "auto" });

export function relTime(iso: string, now: number = Date.now()): string {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return "à l'instant";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86_400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86_400 * 30) return rtf.format(Math.round(diff / 86_400), "day");
  return rtf.format(Math.round(diff / (86_400 * 30)), "month");
}

export function formatDate(iso: string, withTime = false): string {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export const formatEUR = (n: number): string =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n);

/* ── Follow-up ─────────────────────────────────────────────────────────── */

export type FollowUpTone = "overdue" | "today" | "soon";

export interface FollowUpInfo {
  tone: FollowUpTone;
  label: string;
  className: string;
}

export function followUpInfo(
  inquiry: Pick<InquiryRow, "status" | "follow_up_at">,
  now: Date = new Date(),
): FollowUpInfo | null {
  if (!inquiry.follow_up_at || !isOpen(inquiry.status)) return null;
  const due = startOfDay(new Date(inquiry.follow_up_at)).getTime();
  const today = startOfDay(now).getTime();
  const days = Math.round((due - today) / DAY_MS);
  if (days < 0) {
    return {
      tone: "overdue",
      label: days === -1 ? "Relance : hier" : `Relance en retard de ${-days} j`,
      className: "bg-terracotta/15 text-terracotta border-terracotta/30",
    };
  }
  if (days === 0) {
    return {
      tone: "today",
      label: "Relance aujourd'hui",
      className: "bg-gold/20 text-gold-ink border-gold/40",
    };
  }
  return {
    tone: "soon",
    label:
      days === 1
        ? "Relance demain"
        : `Relance ${new Date(inquiry.follow_up_at).toLocaleDateString("fr-FR", {
            day: "numeric",
            month: "short",
          })}`,
    className: "bg-muted text-muted-foreground border-border",
  };
}

export const UNANSWERED_AFTER_HOURS = 48;

export function isUnanswered(
  inquiry: Pick<InquiryRow, "status" | "created_at">,
  now: number = Date.now(),
): boolean {
  return (
    (inquiry.status === "new" || inquiry.status === "read") &&
    now - new Date(inquiry.created_at).getTime() > UNANSWERED_AFTER_HOURS * HOUR_MS
  );
}

/* ── Value and priority ────────────────────────────────────────────────── */

export function offerLabel(offerId: string): string {
  return offers.find((o) => o.id === offerId)?.translations.fr.name ?? offerId;
}

/** Starting price of the chosen offer (monthly offers count three months). */
export function estimateValue(inquiry: Pick<InquiryRow, "offer">): number | null {
  const offer = offers.find((o) => o.id === inquiry.offer);
  if (!offer) return null;
  return offer.amounts.monthly ? offer.amounts.eur * 3 : offer.amounts.eur;
}

export function effectiveValue(inquiry: Pick<InquiryRow, "offer" | "deal_value_eur">): number {
  return inquiry.deal_value_eur ?? estimateValue(inquiry) ?? 0;
}

/** Largest amount mentioned in a free-text budget such as "2 500 – 5 000 €". */
export function budgetCeiling(budget: string): number {
  const matches = budget.match(/\d{1,3}(?:[\s  .,]\d{3})+|\d+/g);
  if (!matches) return 0;
  return Math.max(...matches.map((m) => Number(m.replace(/[\s  .,]/g, ""))));
}

export type PriorityLabel = "Chaud" | "Tiède" | "Froid";

export function leadPriority(
  inquiry: Pick<
    InquiryRow,
    "offer" | "budget_range" | "timeline" | "phone" | "company" | "vision" | "referral_source"
  >,
): { score: number; label: PriorityLabel; className: string } {
  let score = 0;
  const budget = budgetCeiling(inquiry.budget_range);
  score += budget >= 2500 ? 35 : budget >= 750 ? 22 : 8;
  const offer = offers.find((o) => o.id === inquiry.offer);
  if (offer) score += offer.amounts.monthly ? 22 : offer.amounts.eur >= 2000 ? 25 : 15;
  if (/urgent|imm[ée]diat|asap|semaine|1 mois|30 jours|ce mois/i.test(inquiry.timeline)) score += 15;
  if (inquiry.phone) score += 5;
  if (inquiry.company) score += 5;
  if (inquiry.vision.length > 200) score += 10;
  if (inquiry.referral_source) score += 5;
  score = Math.min(100, score);
  if (score >= 65) {
    return { score, label: "Chaud", className: "bg-terracotta/15 text-terracotta border-terracotta/30" };
  }
  if (score >= 40) {
    return { score, label: "Tiède", className: "bg-gold/20 text-gold-ink border-gold/40" };
  }
  return { score, label: "Froid", className: "bg-muted text-muted-foreground border-border" };
}

/* ── Where a brief came from ───────────────────────────────────────────── */

export const UNKNOWN_SOURCE = "Non détecté";

/** Groups raw sources (utm values, referrer hosts) into readable channels. */
export function normalizeSource(raw: string | null | undefined): string {
  const s = (raw ?? "").trim().toLowerCase();
  if (!s) return UNKNOWN_SOURCE;
  if (s === "direct" || s === "(direct)" || s === "no-js") return "Direct";
  if (/instagram|^ig$|^ig[-_]/.test(s)) return "Instagram";
  if (/(^|\.)google\./.test(s) || s === "google") return "Google";
  if (/linkedin|^lnkd/.test(s)) return "LinkedIn";
  if (/facebook|^fb$|^fb[-_]|^m\.me$/.test(s)) return "Facebook";
  if (/whatsapp|^wa\.me$|^wa$/.test(s)) return "WhatsApp";
  if (/tiktok/.test(s)) return "TikTok";
  if (/youtube|^youtu\.be$/.test(s)) return "YouTube";
  if (/^t\.co$|twitter|^x\.com$/.test(s)) return "X";
  if (/bing\.|duckduckgo|ecosia|qwant/.test(s)) return "Moteurs de recherche";
  if (/volkastudio\.com$/.test(s)) return "Site Volka";
  return s.replace(/^www\./, "");
}

/** "Instagram · campagne x · arrivé sur /journal/…", or "Non détecté". */
export function sourceLabel(
  inquiry: Pick<
    InquiryRow,
    "first_source" | "first_referrer_host" | "first_campaign" | "first_landing_path"
  >,
): string {
  const channel = normalizeSource(inquiry.first_source ?? inquiry.first_referrer_host);
  const parts = [channel];
  if (inquiry.first_campaign) parts.push(`campagne ${inquiry.first_campaign}`);
  if (inquiry.first_landing_path) parts.push(`arrivé sur ${inquiry.first_landing_path}`);
  return parts.join(" · ");
}

/** The /start form stores the visitor's town in referral_source as "Localisation: …". */
export function inquiryLocation(
  inquiry: Pick<InquiryRow, "referral_source">,
): string | null {
  const raw = inquiry.referral_source?.replace(/^Localisation\s*:\s*/i, "").trim();
  return raw ? raw : null;
}

/* ── Dashboard roll-up ─────────────────────────────────────────────────── */

export interface CrmTodoItem {
  id: string;
  name: string;
  company: string | null;
  offer: string;
  status: InquiryStatus;
  created_at: string;
  follow_up_at: string | null;
  value: number;
  reason: "overdue" | "today" | "unanswered";
}

export interface CrmOverview {
  total: number;
  counts: Record<InquiryStatus, number>;
  openValue: number;
  wonValue: number;
  wonLast30: number;
  /** Won ÷ (won + lost), in percent. */
  winRate: number | null;
  /** Average hours between a brief arriving and the first reply. */
  avgResponseHours: number | null;
  dueCount: number;
  unansweredCount: number;
  todo: CrmTodoItem[];
  /** Briefs received per week, oldest to newest (8 weeks). */
  weekly: number[];
  byOffer: { offer: string; count: number }[];
}

export function buildCrmOverview(
  rows: InquiryRow[],
  endOfTodayMs: number,
  nowMs: number = Date.now(),
): CrmOverview {
  const counts = Object.fromEntries(ALL_STATUSES.map((s) => [s, 0])) as Record<InquiryStatus, number>;
  const startTodayMs = endOfTodayMs - DAY_MS + 1;
  const weekly: number[] = Array.from({ length: 8 }, () => 0);
  const offerCounts = new Map<string, number>();
  const todo: CrmTodoItem[] = [];
  let openValue = 0;
  let wonValue = 0;
  let wonLast30 = 0;
  let responseSum = 0;
  let responseN = 0;
  let dueCount = 0;
  let unansweredCount = 0;

  for (const r of rows) {
    const status = asStatus(r.status);
    counts[status] += 1;
    if (status === "spam") continue;

    const createdMs = new Date(r.created_at).getTime();
    const value = effectiveValue(r);
    if (isOpen(status)) openValue += value;
    if (status === "won") {
      wonValue += value;
      if (nowMs - new Date(r.status_changed_at).getTime() <= 30 * DAY_MS) wonLast30 += 1;
    }

    if (r.first_response_at) {
      const hours = (new Date(r.first_response_at).getTime() - createdMs) / HOUR_MS;
      if (hours >= 0) {
        responseSum += hours;
        responseN += 1;
      }
    }

    const weekIndex = Math.floor((nowMs - createdMs) / (7 * DAY_MS));
    if (weekIndex >= 0 && weekIndex < 8) weekly[7 - weekIndex] = (weekly[7 - weekIndex] ?? 0) + 1;
    offerCounts.set(r.offer, (offerCounts.get(r.offer) ?? 0) + 1);

    if (!isOpen(status)) continue;
    const dueMs = r.follow_up_at ? new Date(r.follow_up_at).getTime() : null;
    const due = dueMs !== null && dueMs <= endOfTodayMs;
    const unanswered = isUnanswered(r, nowMs);
    if (due) dueCount += 1;
    if (unanswered) unansweredCount += 1;
    if (due || unanswered) {
      todo.push({
        id: r.id,
        name: r.name,
        company: r.company,
        offer: r.offer,
        status,
        created_at: r.created_at,
        follow_up_at: r.follow_up_at,
        value,
        reason: due ? (dueMs !== null && dueMs < startTodayMs ? "overdue" : "today") : "unanswered",
      });
    }
  }

  const rank = { overdue: 0, today: 1, unanswered: 2 } as const;
  todo.sort(
    (a, b) =>
      rank[a.reason] - rank[b.reason] ||
      new Date(a.follow_up_at ?? a.created_at).getTime() -
        new Date(b.follow_up_at ?? b.created_at).getTime(),
  );

  const closed = counts.won + counts.lost;
  return {
    total: rows.length - counts.spam,
    counts,
    openValue,
    wonValue,
    wonLast30,
    winRate: closed > 0 ? Math.round((counts.won / closed) * 100) : null,
    avgResponseHours: responseN > 0 ? Math.round((responseSum / responseN) * 10) / 10 : null,
    dueCount,
    unansweredCount,
    todo: todo.slice(0, 8),
    weekly,
    byOffer: [...offerCounts.entries()]
      .map(([offer, count]) => ({ offer, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4),
  };
}
