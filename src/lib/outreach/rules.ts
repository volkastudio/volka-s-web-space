/**
 * Pure shared rules and helpers for Cold Outreach, Prospects CRM, Warmup caps,
 * Compliance / Country rules, Template variable substitution, and Email classification.
 * Safe to import from both browser and server modules.
 */

// ─── Prospect statuses & labels ────────────────────────────────────────────

export const PROSPECT_STATUSES = [
  "new",
  "contacted",
  "replied",
  "qualified",
  "proposal",
  "won",
  "lost",
  "unsubscribed",
  "bounced",
] as const;

export type ProspectStatus = (typeof PROSPECT_STATUSES)[number];

export const PROSPECT_STATUS_META: Record<
  ProspectStatus,
  { label: string; badge: string; dot: string }
> = {
  new: { label: "Nouveau", badge: "bg-gold/20 text-gold-ink border-gold/40", dot: "bg-gold" },
  contacted: {
    label: "Contacté",
    badge: "bg-muted text-foreground border-border",
    dot: "bg-muted-foreground",
  },
  replied: { label: "A répondu", badge: "bg-pine/15 text-pine border-pine/30", dot: "bg-pine" },
  qualified: {
    label: "Qualifié",
    badge: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30",
    dot: "bg-blue-600",
  },
  proposal: { label: "Devis envoyé", badge: "bg-forest text-mint border-forest", dot: "bg-forest" },
  won: {
    label: "Gagné",
    badge: "bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30",
    dot: "bg-green-600",
  },
  lost: {
    label: "Perdu",
    badge: "bg-muted text-muted-foreground border-border",
    dot: "bg-muted-foreground/50",
  },
  unsubscribed: {
    label: "Désinscrit",
    badge: "bg-terracotta/15 text-terracotta border-terracotta/30",
    dot: "bg-terracotta",
  },
  bounced: {
    label: "Rebondi",
    badge: "bg-destructive/15 text-destructive border-destructive/30",
    dot: "bg-destructive",
  },
};

export const PROSPECT_PRIORITIES = ["hot", "warm", "cold"] as const;
export type ProspectPriority = (typeof PROSPECT_PRIORITIES)[number];

export const PROSPECT_LEGAL_BASES = ["legitimate_interest", "consent", "existing_client"] as const;
export type ProspectLegalBasis = (typeof PROSPECT_LEGAL_BASES)[number];

export const PROSPECT_ACTIVITY_KINDS = [
  "note",
  "email",
  "call",
  "whatsapp",
  "meeting",
  "status",
  "follow_up",
  "system",
] as const;
export type ProspectActivityKind = (typeof PROSPECT_ACTIVITY_KINDS)[number];

export const COUNTRY_REGIME_META: Record<
  "allowed" | "consent_required" | "forbidden",
  { label: string; badge: string }
> = {
  allowed: {
    label: "Autorisé (B2B)",
    badge: "bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30",
  },
  consent_required: {
    label: "Accord préalable requis",
    badge: "bg-gold/20 text-gold-ink border-gold/40",
  },
  forbidden: {
    label: "Interdit",
    badge: "bg-destructive/15 text-destructive border-destructive/30",
  },
};

// ─── Warmup & Bounce Safeguards ─────────────────────────────────────────────

export const BOUNCE_PAUSE_THRESHOLD = 0.03; // 3% over last 50 sends
export const BOUNCE_SAMPLE_SIZE = 50;
export const BOUNCE_MIN_SAMPLE = 10;

export function effectiveDailyLimit(
  account: {
    daily_limit: number;
    warmup_enabled: boolean;
    warmup_started_at: string | null;
  },
  nowMs: number = Date.now(),
): number {
  const configured = Math.max(1, account.daily_limit);
  if (!account.warmup_enabled) return configured;

  const startMs = account.warmup_started_at ? new Date(account.warmup_started_at).getTime() : nowMs;
  const elapsedDays = Math.max(0, Math.floor((nowMs - startMs) / 86_400_000));
  // Montée en charge prudente : 5/jour la première semaine, 10/jour la deuxième, puis le plafond.
  if (elapsedDays < 7) return Math.min(configured, 5);
  if (elapsedDays < 14) return Math.min(configured, 10);
  return configured;
}

export function shouldAutoPauseForBounces(recentOutcomes: Array<{ bounced: boolean }>): boolean {
  const sample = recentOutcomes.slice(0, BOUNCE_SAMPLE_SIZE);
  if (sample.length < BOUNCE_MIN_SAMPLE) return false;
  const bounceCount = sample.filter((s) => s.bounced).length;
  return bounceCount / sample.length >= BOUNCE_PAUSE_THRESHOLD;
}

// ─── Sending Window Check ───────────────────────────────────────────────────

/**
 * Checks whether `now` falls inside the campaign's configured days & time window in its timezone.
 */
export function isWithinSendWindow(
  opts: {
    sendDays: number[]; // 1=Mon .. 7=Sun
    windowStart: string; // "HH:MM"
    windowEnd: string; // "HH:MM"
    timezone: string;
  },
  now: Date = new Date(),
): boolean {
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: opts.timezone || "Europe/Paris",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const weekdayStr = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
    const hourStr = parts.find((p) => p.type === "hour")?.value ?? "00";
    const minuteStr = parts.find((p) => p.type === "minute")?.value ?? "00";

    const dayMap: Record<string, number> = {
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
      Sun: 7,
    };
    const isoDay = dayMap[weekdayStr] ?? 1;
    if (!opts.sendDays.includes(isoDay)) return false;

    // Certains moteurs renvoient « 24 » pour minuit avec hour12:false.
    const currentMinutes = (Number(hourStr) % 24) * 60 + Number(minuteStr);
    const [sh, sm] = opts.windowStart.split(":").map(Number);
    const [eh, em] = opts.windowEnd.split(":").map(Number);
    const startMinutes = (sh ?? 8) * 60 + (sm ?? 0);
    const endMinutes = (eh ?? 18) * 60 + (em ?? 0);
    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  } catch {
    return true;
  }
}

// ─── Country & Exclusion Rules ──────────────────────────────────────────────

export interface CountryRuleRecord {
  country_code: string;
  country_name: string;
  regime: "allowed" | "consent_required" | "forbidden";
  note: string;
}

export function normalizeCountryCode(raw: string): string {
  const clean = raw.trim().toUpperCase();
  const aliases: Record<string, string> = {
    FRANCE: "FR",
    "ROYAUME-UNI": "GB",
    "ROYAUME UNI": "GB",
    UK: "GB",
    "UNITED KINGDOM": "GB",
    ALLEMAGNE: "DE",
    GERMANY: "DE",
    BELGIQUE: "BE",
    BELGIUM: "BE",
    SUISSE: "CH",
    SWITZERLAND: "CH",
    BENIN: "BJ",
    BÉNIN: "BJ",
    SENEGAL: "SN",
    SÉNÉGAL: "SN",
    "COTE D'IVOIRE": "CI",
    "CÔTE D'IVOIRE": "CI",
    TOGO: "TG",
    CANADA: "CA",
    USA: "US",
    "ETATS-UNIS": "US",
    "ÉTATS-UNIS": "US",
  };
  return aliases[clean] ?? clean.slice(0, 2);
}

export function evaluateProspectEligibility(input: {
  email: string;
  country: string;
  legalBasis: string;
  status: string;
  emailStatus: string;
  suppressedEmails: ReadonlySet<string>;
  suppressedDomains: ReadonlySet<string>;
  existingClientEmails: ReadonlySet<string>;
  countryRules: ReadonlyMap<string, CountryRuleRecord>;
  allowExistingClients?: boolean;
}): { eligible: boolean; reason: string | null } {
  const email = input.email.trim().toLowerCase();
  const domain = email.split("@")[1] ?? "";

  if (!email || !domain) return { eligible: false, reason: "Email invalide" };
  if (input.status === "unsubscribed" || input.suppressedEmails.has(email)) {
    return { eligible: false, reason: "Adresse désinscrite ou en liste de suppression" };
  }
  if (
    input.status === "bounced" ||
    input.emailStatus === "bounced" ||
    input.emailStatus === "invalid"
  ) {
    return { eligible: false, reason: "Adresse invalide ou rebondie" };
  }
  if (suppressedDomainMatches(domain, input.suppressedDomains)) {
    return { eligible: false, reason: `Domaine bloqué (${domain})` };
  }
  if (
    input.status === "replied" ||
    input.status === "qualified" ||
    input.status === "proposal" ||
    input.status === "won" ||
    input.status === "lost"
  ) {
    return { eligible: false, reason: "Prospect déjà en échange ou dossier clos" };
  }
  if (!input.allowExistingClients && input.existingClientEmails.has(email)) {
    return { eligible: false, reason: "Déjà client ou brief existant" };
  }

  const code = normalizeCountryCode(input.country);
  const rule = input.countryRules.get(code);
  if (!rule) {
    return {
      eligible: false,
      reason: `Pays « ${code || "?"} » absent de la table des règles légales`,
    };
  }
  if (rule.regime === "forbidden") {
    return { eligible: false, reason: `Prospection interdite (${rule.country_name})` };
  }
  if (
    rule.regime === "consent_required" &&
    input.legalBasis !== "consent" &&
    input.legalBasis !== "existing_client"
  ) {
    return {
      eligible: false,
      reason: `Accord préalable requis pour ${rule.country_name}`,
    };
  }

  return { eligible: true, reason: null };
}

function suppressedDomainMatches(domain: string, suppressedDomains: ReadonlySet<string>): boolean {
  if (suppressedDomains.has(domain)) return true;
  const parts = domain.split(".");
  for (let i = 1; i < parts.length - 1; i++) {
    const parent = parts.slice(i).join(".");
    if (suppressedDomains.has(parent)) return true;
  }
  return false;
}

// ─── Template Rendering & UTM Injection ─────────────────────────────────────

export interface TemplateContext {
  first_name?: string;
  last_name?: string;
  company?: string;
  job_title?: string;
  city?: string;
  country?: string;
  custom_first_line?: string;
  site_url?: string;
  audit_url?: string;
  sender_name?: string;
  unsubscribe_url?: string;
  signature?: string;
}

export function renderTemplateText(template: string, ctx: TemplateContext): string {
  const siteUrl = (ctx.site_url || "https://volkastudio.com").replace(/\/$/, "");
  const auditUrl = ctx.audit_url || `${siteUrl}/audit`;
  const vars: Record<string, string> = {
    prénom: ctx.first_name ?? "",
    prenom: ctx.first_name ?? "",
    first_name: ctx.first_name ?? "",
    nom: ctx.last_name ?? "",
    last_name: ctx.last_name ?? "",
    société: ctx.company ?? "",
    societe: ctx.company ?? "",
    company: ctx.company ?? "",
    poste: ctx.job_title ?? "",
    job_title: ctx.job_title ?? "",
    ville: ctx.city ?? "",
    city: ctx.city ?? "",
    pays: ctx.country ?? "",
    country: ctx.country ?? "",
    première_phrase: ctx.custom_first_line ?? "",
    premiere_phrase: ctx.custom_first_line ?? "",
    custom_first_line: ctx.custom_first_line ?? "",
    lien_site: siteUrl,
    site_url: siteUrl,
    lien_audit: auditUrl,
    audit_url: auditUrl,
    expéditeur: ctx.sender_name ?? "Volka Studio",
    expediteur: ctx.sender_name ?? "Volka Studio",
    lien_desinscription: ctx.unsubscribe_url ?? `${siteUrl}/sales/unsubscribe`,
    signature: ctx.signature ?? "",
  };

  return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_match, rawKey: string) => {
    const key = rawKey.trim().toLowerCase();
    return vars[key] ?? "";
  });
}

/**
 * Appends UTM parameters (`utm_source=outreach`, `utm_medium=email`, `utm_campaign=<slug>`)
 * to any Volka Studio URL inside text or HTML, skipping unsubscribe links.
 */
export function appendOutreachUtms(
  input: string,
  utmCampaign: string,
  siteBaseUrl = "https://volkastudio.com",
): string {
  let host = "volkastudio.com";
  try {
    host = new URL(siteBaseUrl).hostname.replace(/^www\./, "");
  } catch {
    host = "volkastudio.com";
  }

  return input.replace(/https?:\/\/[^\s<>"')]+/gi, (rawUrl) => {
    try {
      const parsed = new URL(rawUrl);
      const targetHost = parsed.hostname.replace(/^www\./, "");
      if (targetHost !== host && !targetHost.endsWith(`.${host}`)) return rawUrl;
      if (parsed.pathname.includes("/unsubscribe")) return rawUrl;
      if (!parsed.searchParams.has("utm_source")) parsed.searchParams.set("utm_source", "outreach");
      if (!parsed.searchParams.has("utm_medium")) parsed.searchParams.set("utm_medium", "email");
      if (!parsed.searchParams.has("utm_campaign") && utmCampaign) {
        parsed.searchParams.set("utm_campaign", utmCampaign);
      }
      return parsed.toString();
    } catch {
      return rawUrl;
    }
  });
}

export function buildWhatsAppLink(
  phone: string | null | undefined,
  prefilledText: string,
): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 6) return null;
  const text = prefilledText.trim();
  return text
    ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
    : `https://wa.me/${digits}`;
}

// ─── Header Classification & Threading ──────────────────────────────────────

export function classifyEmailHeaders(input: {
  fromAddress: string;
  subject: string;
  autoSubmitted?: string | null | undefined;
  autoResponseSuppress?: string | null | undefined;
  contentType?: string | null | undefined;
  bodyText?: string | undefined;
}): "normal" | "bounce" | "auto_reply" {
  const from = input.fromAddress.toLowerCase();
  const subject = input.subject.toLowerCase();
  const autoSub = (input.autoSubmitted ?? "").trim().toLowerCase();
  const autoSuppress = (input.autoResponseSuppress ?? "").trim().toLowerCase();
  const contentType = (input.contentType ?? "").toLowerCase();
  const body = (input.bodyText ?? "").toLowerCase();

  // Bounce / DSN detection first
  if (
    from.startsWith("mailer-daemon@") ||
    from.startsWith("postmaster@") ||
    contentType.includes("report-type=delivery-status") ||
    /undelivered mail|mail delivery failed|delivery status notification|undeliverable|returned mail|failure notice|address not found|550 5\.1\.1/i.test(
      `${subject}\n${body.slice(0, 600)}`,
    )
  ) {
    return "bounce";
  }

  // Out-of-office / auto-reply detection
  if (
    (autoSub && autoSub !== "no") ||
    autoSuppress.includes("all") ||
    autoSuppress.includes("oof") ||
    /^(automatic reply|auto:|réponse automatique|out of office|absence du bureau|ooo:)/i.test(
      subject,
    )
  ) {
    return "auto_reply";
  }

  return "normal";
}

/**
 * Rebond « temporaire » (boîte pleine, serveur indisponible…) : ne doit pas mettre l'adresse en liste noire.
 */
export function isSoftBounce(text: string): boolean {
  const t = text.toLowerCase();
  if (/\bstatus\s*:\s*4\.\d+\.\d+/.test(t)) return true;
  if (/\bstatus\s*:\s*5\.\d+\.\d+/.test(t)) return false;
  return /mailbox (is )?full|over quota|quota exceeded|temporarily|try again later|delayed/.test(t);
}

/**
 * Extrait l'adresse en échec d'un message de rebond. Le repli « première adresse du corps » a été
 * retiré (il pouvait viser la mauvaise personne) : sans en-tête explicite, on n'accepte que les
 * adresses de `knownRecipients` (destinataires réels de nos envois).
 */
export function extractBouncedRecipientEmail(
  bodyText: string,
  ownAddresses: ReadonlySet<string>,
  knownRecipients?: ReadonlySet<string>,
): string | null {
  const explicitMatch = bodyText.match(
    /(?:Final-Recipient|Original-Recipient)\s*:\s*(?:rfc822\s*;\s*)?([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i,
  );
  if (explicitMatch?.[1] && !ownAddresses.has(explicitMatch[1].toLowerCase())) {
    return explicitMatch[1].toLowerCase();
  }

  if (!knownRecipients || knownRecipients.size === 0) return null;
  const allEmails = bodyText.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? [];
  for (const candidate of allEmails) {
    const lower = candidate.toLowerCase();
    if (
      knownRecipients.has(lower) &&
      !ownAddresses.has(lower) &&
      !lower.startsWith("mailer-daemon@") &&
      !lower.startsWith("postmaster@")
    ) {
      return lower;
    }
  }
  return null;
}

export function computeThreadKey(input: {
  messageId?: string | null;
  inReplyTo?: string | null;
  references?: string[];
  subject: string;
  contactAddress: string;
}): string {
  const rootRef = input.references?.[0] || input.inReplyTo || input.messageId;
  if (rootRef) {
    return rootRef.replace(/^<|>$/g, "").trim().toLowerCase();
  }
  const cleanSubj = input.subject
    .replace(/^(re|fwd|fw|tr)\s*:\s*/gi, "")
    .trim()
    .toLowerCase();
  return `subj:${cleanSubj || "(none)"}:${input.contactAddress.trim().toLowerCase()}`;
}
