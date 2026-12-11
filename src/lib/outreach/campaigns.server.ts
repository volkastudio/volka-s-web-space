// Server-only Cold Outreach Campaigns, Sequence Steps, Enrollments, Approval Queue,
// Manual Tasks (WhatsApp / Call), and Campaign/Mailbox Analytics.
// Never import statically from routes or *.functions.ts.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import {
  listMailAccountSummaries,
  listMailSignatures,
  type MailSignatureRow,
} from "@/lib/admin/mail-accounts.server";
import { createUnsubscribeToken } from "@/lib/sales/sales.server";
import {
  appendOutreachUtms,
  buildWhatsAppLink,
  evaluateProspectEligibility,
  renderTemplateText,
  type CountryRuleRecord,
} from "@/lib/outreach/rules";

export type CampaignRow = Database["public"]["Tables"]["outreach_campaigns"]["Row"];
export type StepRow = Database["public"]["Tables"]["outreach_steps"]["Row"];
export type EnrollmentRow = Database["public"]["Tables"]["outreach_enrollments"]["Row"];
export type SendRow = Database["public"]["Tables"]["outreach_sends"]["Row"];

function slugifyUtm(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || `campagne-${Date.now()}`
  );
}

export function buildProspectUnsubscribeUrl(email: string): string {
  const siteUrl = (process.env["SITE_URL"] || "https://volkastudio.com").replace(/\/$/, "");
  const token = createUnsubscribeToken(email);
  return `${siteUrl}/sales/unsubscribe?email=${encodeURIComponent(email.toLowerCase())}${
    token ? `&token=${encodeURIComponent(token)}` : ""
  }`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;");
}

/** Charge les signatures une seule fois pour un lot (aperçu, inscription, envoi). */
export async function loadOutreachSignatures(): Promise<MailSignatureRow[]> {
  try {
    return await listMailSignatures();
  } catch {
    return [];
  }
}

/** Signature par défaut de la boîte (sinon signature globale par défaut), en texte et en HTML. */
export function pickSignature(
  all: MailSignatureRow[],
  accountId: string | null | undefined,
): { text: string; html: string } {
  const row =
    (accountId
      ? (all.find((s) => s.account_id === accountId && s.is_default) ??
        all.find((s) => s.account_id === accountId))
      : undefined) ??
    all.find((s) => !s.account_id && s.is_default) ??
    all.find((s) => s.is_default) ??
    null;
  if (!row) return { text: "", html: "" };
  const text = (row.text_body || "").trim();
  const html = (row.html_body || "").trim() || escapeHtml(text).replace(/\n/g, "<br>");
  return { text, html };
}

export function renderStepForProspect(input: {
  step: Pick<StepRow, "subject" | "body_text" | "body_html">;
  signatureText?: string | undefined;
  signatureHtml?: string | undefined;
  prospect: {
    email: string;
    first_name: string;
    last_name: string;
    company: string;
    job_title: string;
    city: string | null;
    country: string;
    custom_first_line: string;
  };
  utmCampaign: string;
  senderName: string;
  includeUnsubscribe: boolean;
  postalAddress: string;
}): { subject: string; text: string; html: string | null } {
  const siteUrl = (process.env["SITE_URL"] || "https://volkastudio.com").replace(/\/$/, "");
  const unsubUrl = buildProspectUnsubscribeUrl(input.prospect.email);
  const ctx = {
    first_name: input.prospect.first_name,
    last_name: input.prospect.last_name,
    company: input.prospect.company,
    job_title: input.prospect.job_title,
    city: input.prospect.city ?? "",
    country: input.prospect.country,
    custom_first_line: input.prospect.custom_first_line,
    site_url: siteUrl,
    audit_url: `${siteUrl}/audit`,
    sender_name: input.senderName,
    unsubscribe_url: unsubUrl,
    // Sans signature enregistrée, {{signature}} retombe sur le nom de l'expéditeur.
    signature: input.signatureText?.trim() || input.senderName,
  };
  const htmlCtx = {
    ...ctx,
    signature: input.signatureHtml?.trim() || escapeHtml(ctx.signature).replace(/\n/g, "<br>"),
  };
  const safeAddress = escapeHtml(input.postalAddress).replace(/\n/g, "<br>");

  const subject = renderTemplateText(input.step.subject, ctx).replace(/\s+/g, " ").trim();
  const rawText = appendOutreachUtms(
    renderTemplateText(input.step.body_text, ctx),
    input.utmCampaign,
    siteUrl,
  ).trim();
  const footerText = input.includeUnsubscribe
    ? `\n\n---\n${input.postalAddress}\nVous recevez ce message dans le cadre d'une prise de contact professionnelle ciblée.\nNe plus recevoir de message : ${unsubUrl}`
    : `\n\n---\n${input.postalAddress}`;

  const text = `${rawText}${footerText}`;

  let html: string | null = null;
  if (input.step.body_html.trim()) {
    const rawHtml = appendOutreachUtms(
      renderTemplateText(input.step.body_html, htmlCtx),
      input.utmCampaign,
      siteUrl,
    );
    const footerHtml = input.includeUnsubscribe
      ? `<p style="margin-top:24px;padding-top:12px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;">${safeAddress}<br><a href="${escapeHtml(unsubUrl)}" style="color:#6b7280;">Se désinscrire en un clic</a></p>`
      : `<p style="margin-top:24px;padding-top:12px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;">${safeAddress}</p>`;
    html = `${rawHtml}${footerHtml}`;
  }

  return { subject, text, html };
}

// ─── Campaign CRUD & Stats ──────────────────────────────────────────────────

export interface CampaignStatsSummary {
  /** Prospects réellement inscrits (hors exclus). */
  enrolled: number;
  /** Prospects refusés à l'inscription (pays, désinscrit, déjà inscrit…). */
  excluded: number;
  active: number;
  sent: number;
  replied: number;
  bounced: number;
  unsubscribed: number;
  pendingApproval: number;
  tasksDue: number;
  tasksDone: number;
  utmVisits: number;
  linkedBriefs: number;
}

export async function listOutreachCampaigns(): Promise<
  Array<CampaignRow & { stats: CampaignStatsSummary; stepsCount: number }>
> {
  const [{ data: campaigns, error }, { data: steps }, { data: enrollments }, { data: sends }] =
    await Promise.all([
      supabaseAdmin
        .from("outreach_campaigns")
        .select("*")
        .order("created_at", { ascending: false }),
      supabaseAdmin.from("outreach_steps").select("id, campaign_id"),
      supabaseAdmin.from("outreach_enrollments").select("campaign_id, status"),
      supabaseAdmin.from("outreach_sends").select("campaign_id, status"),
    ]);

  if (error) throw new Error(error.message);

  // Batch fetch UTM visits + attributed briefs for all campaign utm_campaigns
  const utmList = [...new Set((campaigns ?? []).map((c) => c.utm_campaign).filter(Boolean))];
  const visitsByUtm = new Map<string, Set<string>>();
  const briefsByUtm = new Map<string, number>();

  if (utmList.length > 0) {
    const [{ data: events }, { data: inquiries }] = await Promise.all([
      supabaseAdmin
        .from("site_events")
        .select("utm_campaign, visitor_hash")
        .in("utm_campaign", utmList)
        .eq("event_name", "pageview"),
      supabaseAdmin
        .from("project_inquiries")
        .select("first_campaign")
        .in("first_campaign", utmList),
    ]);

    for (const ev of events ?? []) {
      const key = ev.utm_campaign || "";
      if (!key) continue;
      if (!visitsByUtm.has(key)) visitsByUtm.set(key, new Set());
      visitsByUtm.get(key)?.add(ev.visitor_hash);
    }
    for (const inq of inquiries ?? []) {
      const key = inq.first_campaign || "";
      if (!key) continue;
      briefsByUtm.set(key, (briefsByUtm.get(key) ?? 0) + 1);
    }
  }

  return (campaigns ?? []).map((c) => {
    const cEnroll = (enrollments ?? []).filter((e) => e.campaign_id === c.id);
    const cSends = (sends ?? []).filter((s) => s.campaign_id === c.id);
    const stepsCount = (steps ?? []).filter((st) => st.campaign_id === c.id).length;

    return {
      ...c,
      stepsCount,
      stats: {
        enrolled: cEnroll.filter((e) => e.status !== "excluded").length,
        excluded: cEnroll.filter((e) => e.status === "excluded").length,
        active: cEnroll.filter((e) => e.status === "active" || e.status === "pending").length,
        sent: cSends.filter((s) => s.status === "sent" || s.status === "bounced").length,
        replied: cEnroll.filter((e) => e.status === "replied").length,
        bounced: cEnroll.filter((e) => e.status === "bounced").length,
        unsubscribed: cEnroll.filter((e) => e.status === "unsubscribed").length,
        pendingApproval: cSends.filter((s) => s.status === "pending_approval").length,
        tasksDue: cSends.filter((s) => s.status === "task_due").length,
        tasksDone: cSends.filter((s) => s.status === "task_done").length,
        utmVisits: visitsByUtm.get(c.utm_campaign)?.size ?? 0,
        linkedBriefs: briefsByUtm.get(c.utm_campaign) ?? 0,
      },
    };
  });
}

export async function getOutreachCampaignDetail(campaignId: string) {
  const [
    { data: campaign, error },
    { data: steps },
    { data: enrollments },
    { data: sends },
    accounts,
  ] = await Promise.all([
    supabaseAdmin.from("outreach_campaigns").select("*").eq("id", campaignId).maybeSingle(),
    supabaseAdmin
      .from("outreach_steps")
      .select("*")
      .eq("campaign_id", campaignId)
      .order("position", { ascending: true }),
    supabaseAdmin
      .from("outreach_enrollments")
      .select("*")
      .eq("campaign_id", campaignId)
      .order("enrolled_at", { ascending: false }),
    supabaseAdmin
      .from("outreach_sends")
      .select("*")
      .eq("campaign_id", campaignId)
      .order("scheduled_at", { ascending: true }),
    listMailAccountSummaries(),
  ]);

  if (error || !campaign) throw new Error("Campagne introuvable.");

  const prospectIds = [...new Set((enrollments ?? []).map((e) => e.prospect_id))];
  const prospectMap = new Map<
    string,
    {
      id: string;
      email: string;
      first_name: string;
      last_name: string;
      company: string;
      country: string;
      phone: string | null;
      status: string;
    }
  >();
  if (prospectIds.length > 0) {
    const { data: prospects } = await supabaseAdmin
      .from("prospects")
      .select("id, email, first_name, last_name, company, country, phone, status")
      .in("id", prospectIds);
    for (const p of prospects ?? []) prospectMap.set(p.id, p);
  }

  // Attribution: UTM visits + matching inquiries (either first_campaign OR email match)
  const enrolledEmails = [...prospectMap.values()].map((p) => p.email.toLowerCase());
  const [{ data: utmEvents }, { data: utmInquiries }, { data: emailInquiries }] = await Promise.all(
    [
      supabaseAdmin
        .from("site_events")
        .select("visitor_hash, path, created_at")
        .eq("utm_campaign", campaign.utm_campaign)
        .eq("event_name", "pageview"),
      supabaseAdmin
        .from("project_inquiries")
        .select("id, name, email, company, offer, status, created_at, first_campaign")
        .eq("first_campaign", campaign.utm_campaign),
      enrolledEmails.length > 0
        ? supabaseAdmin
            .from("project_inquiries")
            .select("id, name, email, company, offer, status, created_at, first_campaign")
            .in("email", enrolledEmails)
        : Promise.resolve({ data: [] }),
    ],
  );

  const uniqueVisitors = new Set((utmEvents ?? []).map((e) => e.visitor_hash)).size;
  const pageViews = utmEvents?.length ?? 0;

  const briefMap = new Map<string, NonNullable<typeof utmInquiries>[number]>();
  for (const b of [...(utmInquiries ?? []), ...(emailInquiries ?? [])]) {
    briefMap.set(b.id, b);
  }

  return {
    campaign,
    steps: steps ?? [],
    enrollments: (enrollments ?? []).map((e) => ({
      ...e,
      prospect: prospectMap.get(e.prospect_id) ?? null,
    })),
    sends: (sends ?? []).map((s) => ({
      ...s,
      prospect: prospectMap.get(s.prospect_id) ?? null,
    })),
    accounts,
    attribution: {
      uniqueVisitors,
      pageViews,
      briefs: [...briefMap.values()],
    },
  };
}

export async function saveOutreachCampaign(input: {
  id?: string | undefined;
  name: string;
  utmCampaign?: string | undefined;
  accountIds: string[];
  dailyCap: number;
  sendDays: number[];
  sendWindowStart: string;
  sendWindowEnd: string;
  timezone: string;
  minGapMinutes: number;
  requireApproval: boolean;
  includeUnsubscribe: boolean;
  postalAddress: string;
}): Promise<CampaignRow> {
  const nowIso = new Date().toISOString();
  const utmCampaign = (input.utmCampaign?.trim() || slugifyUtm(input.name)).toLowerCase();

  if (input.id) {
    // Les 3 premières campagnes créées exigent toujours l'approbation manuelle, même après modification.
    const { data: current } = await supabaseAdmin
      .from("outreach_campaigns")
      .select("created_at")
      .eq("id", input.id)
      .maybeSingle();
    let forcedApproval = false;
    if (current) {
      const { count: rank } = await supabaseAdmin
        .from("outreach_campaigns")
        .select("id", { count: "exact", head: true })
        .lte("created_at", current.created_at);
      forcedApproval = (rank ?? 0) <= 3;
    }

    const { data, error } = await supabaseAdmin
      .from("outreach_campaigns")
      .update({
        name: input.name.trim(),
        utm_campaign: utmCampaign,
        account_ids: input.accountIds,
        daily_cap: input.dailyCap,
        send_days: input.sendDays,
        send_window_start: input.sendWindowStart,
        send_window_end: input.sendWindowEnd,
        timezone: input.timezone,
        min_gap_minutes: input.minGapMinutes,
        require_approval: forcedApproval ? true : input.requireApproval,
        include_unsubscribe: input.includeUnsubscribe,
        postal_address: input.postalAddress.trim(),
        updated_at: nowIso,
      })
      .eq("id", input.id)
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message || "Mise à jour campagne impossible.");
    return data;
  }

  // First 3 campaigns default to requiring manual batch approval unless overridden
  const { count: existingCount } = await supabaseAdmin
    .from("outreach_campaigns")
    .select("id", { count: "exact", head: true });
  const defaultApproval = (existingCount ?? 0) < 3 ? true : input.requireApproval;

  const { data, error } = await supabaseAdmin
    .from("outreach_campaigns")
    .insert({
      name: input.name.trim(),
      utm_campaign: utmCampaign,
      status: "draft",
      account_ids: input.accountIds,
      daily_cap: input.dailyCap,
      send_days: input.sendDays,
      send_window_start: input.sendWindowStart,
      send_window_end: input.sendWindowEnd,
      timezone: input.timezone,
      min_gap_minutes: input.minGapMinutes,
      require_approval: defaultApproval,
      include_unsubscribe: input.includeUnsubscribe,
      postal_address: input.postalAddress.trim(),
      updated_at: nowIso,
    })
    .select("*")
    .single();

  if (error || !data) throw new Error(error?.message || "Création campagne impossible.");

  // Seed a sensible 2-step starter sequence
  await supabaseAdmin.from("outreach_steps").insert([
    {
      campaign_id: data.id,
      position: 1,
      delay_days: 0,
      step_type: "email",
      subject: "{{société}} — une question rapide",
      body_text:
        "Bonjour {{prénom}},\n\n{{première_phrase}}\n\nNous accompagnons des équipes comme la vôtre sur l'acquisition et la conversion web : {{lien_site}}\n\nSeriez-vous ouvert à un échange de 15 minutes cette semaine ?\n\nBien à vous,\n{{signature}}",
      body_html: "",
    },
    {
      campaign_id: data.id,
      position: 2,
      delay_days: 4,
      step_type: "email",
      subject: "Re: {{société}} — une question rapide",
      body_text:
        "Bonjour {{prénom}},\n\nJe me permets une courte relance suite à mon message précédent.\n\nSi le sujet n'est pas d'actualité chez {{société}}, dites-le-moi simplement.\n\nBien à vous,\n{{signature}}",
      body_html: "",
    },
  ]);

  return data;
}

export async function saveOutreachSteps(
  campaignId: string,
  steps: Array<{
    id?: string | undefined;
    position: number;
    delayDays: number;
    stepType: "email" | "manual_whatsapp" | "manual_call";
    subject: string;
    bodyText: string;
    bodyHtml: string;
  }>,
): Promise<StepRow[]> {
  // Check if any sends already exist; if none, replace cleanly
  const { count: sendsCount } = await supabaseAdmin
    .from("outreach_sends")
    .select("id", { count: "exact", head: true })
    .eq("campaign_id", campaignId);

  if ((sendsCount ?? 0) === 0) {
    await supabaseAdmin.from("outreach_steps").delete().eq("campaign_id", campaignId);
    if (steps.length === 0) return [];
    const { data, error } = await supabaseAdmin
      .from("outreach_steps")
      .insert(
        steps.map((s, idx) => ({
          campaign_id: campaignId,
          position: idx + 1,
          delay_days: s.delayDays,
          step_type: s.stepType,
          subject: s.subject,
          body_text: s.bodyText,
          body_html: s.bodyHtml,
        })),
      )
      .select("*")
      .order("position", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  }

  // Update existing steps in-place and append new ones
  const saved: StepRow[] = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]!;
    if (s.id) {
      const { data, error } = await supabaseAdmin
        .from("outreach_steps")
        .update({
          position: i + 1,
          delay_days: s.delayDays,
          step_type: s.stepType,
          subject: s.subject,
          body_text: s.bodyText,
          body_html: s.bodyHtml,
        })
        .eq("id", s.id)
        .eq("campaign_id", campaignId)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      if (data) saved.push(data);
    } else {
      const { data, error } = await supabaseAdmin
        .from("outreach_steps")
        .insert({
          campaign_id: campaignId,
          position: i + 1,
          delay_days: s.delayDays,
          step_type: s.stepType,
          subject: s.subject,
          body_text: s.bodyText,
          body_html: s.bodyHtml,
        })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      if (data) saved.push(data);
    }
  }
  return saved;
}

export async function updateOutreachCampaignStatus(
  campaignId: string,
  status: "draft" | "active" | "paused" | "completed" | "archived",
): Promise<void> {
  const patch: Database["public"]["Tables"]["outreach_campaigns"]["Update"] = {
    status,
    updated_at: new Date().toISOString(),
  };
  if (status === "active") {
    // Garde-fous : on n'active pas une campagne qui ne peut pas partir proprement.
    const [{ data: campaign }, { count: stepCount }, accounts] = await Promise.all([
      supabaseAdmin
        .from("outreach_campaigns")
        .select("account_ids, include_unsubscribe, postal_address, starts_at")
        .eq("id", campaignId)
        .maybeSingle(),
      supabaseAdmin
        .from("outreach_steps")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", campaignId),
      listMailAccountSummaries(),
    ]);
    if (!campaign) throw new Error("Campagne introuvable.");
    if ((stepCount ?? 0) === 0) throw new Error("Ajoutez au moins une étape avant d'activer.");
    const usable = accounts.filter(
      (a) =>
        a.status === "active" &&
        a.hasPassword &&
        (campaign.account_ids.length === 0 || campaign.account_ids.includes(a.id)),
    );
    if (usable.length === 0) {
      throw new Error("Aucune boîte d'envoi active avec mot de passe n'est liée à cette campagne.");
    }
    if (!campaign.include_unsubscribe || !campaign.postal_address.trim()) {
      throw new Error("Le lien de désinscription et l'adresse postale sont obligatoires.");
    }
    if (!createUnsubscribeToken("verif@example.com")) {
      throw new Error(
        "SECRET_SALT n'est pas défini sur le serveur : les liens de désinscription seraient invalides.",
      );
    }
    // On ne réinitialise la date de début qu'au premier lancement (pas à chaque reprise après pause).
    if (!campaign.starts_at) patch.starts_at = new Date().toISOString();
  }
  const { error } = await supabaseAdmin
    .from("outreach_campaigns")
    .update(patch)
    .eq("id", campaignId);
  if (error) throw new Error(error.message);
}

// ─── Enrollment Preview, Exclusions, Pre-launch Checklist & Commit ──────────

export async function evaluateProspectsForCampaign(campaignId: string, prospectIds: string[]) {
  const [
    { data: campaign },
    { data: steps },
    { data: prospects },
    { data: suppressions },
    { data: suppressedDomains },
    { data: countryRules },
    { data: buyers },
    { data: inquiries },
    { data: existingEnrollments },
    accounts,
  ] = await Promise.all([
    supabaseAdmin.from("outreach_campaigns").select("*").eq("id", campaignId).single(),
    supabaseAdmin
      .from("outreach_steps")
      .select("*")
      .eq("campaign_id", campaignId)
      .order("position", { ascending: true }),
    supabaseAdmin.from("prospects").select("*").in("id", prospectIds),
    supabaseAdmin.from("email_suppressions").select("email"),
    supabaseAdmin.from("suppressed_domains").select("domain"),
    supabaseAdmin.from("country_rules").select("*"),
    supabaseAdmin.from("buyers").select("email"),
    supabaseAdmin.from("project_inquiries").select("email"),
    supabaseAdmin.from("outreach_enrollments").select("prospect_id, campaign_id, status"),
    listMailAccountSummaries(),
  ]);

  if (!campaign) throw new Error("Campagne introuvable.");
  const step1 = (steps ?? [])[0] ?? null;
  const signatures = await loadOutreachSignatures();

  const suppressedEmailSet = new Set((suppressions ?? []).map((s) => s.email.toLowerCase()));
  const suppressedDomainSet = new Set((suppressedDomains ?? []).map((d) => d.domain.toLowerCase()));
  const clientEmailSet = new Set([
    ...(buyers ?? []).map((b) => b.email.toLowerCase()),
    ...(inquiries ?? []).map((i) => i.email.toLowerCase()),
  ]);
  const ruleMap = new Map<string, CountryRuleRecord>(
    (countryRules ?? []).map((r) => [
      r.country_code.toUpperCase(),
      {
        country_code: r.country_code,
        country_name: r.country_name,
        regime: r.regime as CountryRuleRecord["regime"],
        note: r.note,
      },
    ]),
  );

  const activeCampaignProspects = new Set(
    (existingEnrollments ?? [])
      .filter(
        (e) =>
          // Une exclusion passée (pays, domaine…) ne bloque pas une nouvelle tentative après correction.
          (e.campaign_id === campaignId && e.status !== "excluded") ||
          e.status === "active" ||
          e.status === "pending",
      )
      .map((e) => e.prospect_id),
  );

  // Seules les boîtes actives avec identifiants reçoivent des prospects (une boîte en pause ou en erreur
  // bloquerait les envois qui lui sont assignés).
  const eligibleAccountIds = accounts
    .filter(
      (a) =>
        a.status === "active" &&
        a.hasPassword &&
        (campaign.account_ids.length === 0 || campaign.account_ids.includes(a.id)),
    )
    .map((a) => a.id);
  const accountById = new Map(accounts.map((a) => [a.id, a]));

  let rr = 0;
  const previews = (prospects ?? []).map((p) => {
    let reason: string | null = null;
    if (activeCampaignProspects.has(p.id)) {
      reason = "Déjà inscrit à cette campagne ou une autre campagne active";
    } else {
      const check = evaluateProspectEligibility({
        email: p.email,
        country: p.country,
        legalBasis: p.legal_basis,
        status: p.status,
        emailStatus: p.email_status,
        suppressedEmails: suppressedEmailSet,
        suppressedDomains: suppressedDomainSet,
        existingClientEmails: clientEmailSet,
        countryRules: ruleMap,
      });
      if (!check.eligible) reason = check.reason;
    }

    const assignedAccountId =
      p.preferred_account_id && eligibleAccountIds.includes(p.preferred_account_id)
        ? p.preferred_account_id
        : eligibleAccountIds.length > 0
          ? (eligibleAccountIds[rr++ % eligibleAccountIds.length] ?? null)
          : null;
    const assignedAccount = assignedAccountId ? accountById.get(assignedAccountId) : null;

    const sig = pickSignature(signatures, assignedAccountId);
    const rendered = step1
      ? renderStepForProspect({
          step: step1,
          signatureText: sig.text,
          signatureHtml: sig.html,
          prospect: p,
          utmCampaign: campaign.utm_campaign,
          senderName: assignedAccount?.displayName || "Volka Studio",
          includeUnsubscribe: campaign.include_unsubscribe,
          postalAddress: campaign.postal_address,
        })
      : { subject: "", text: "", html: null };

    return {
      prospectId: p.id,
      email: p.email,
      name: `${p.first_name} ${p.last_name}`.trim() || p.email,
      company: p.company,
      country: p.country,
      eligible: reason === null && assignedAccountId !== null,
      excludeReason: reason ?? (assignedAccountId ? null : "Aucune boîte mail active assignée"),
      assignedAccountId,
      assignedAccountEmail: assignedAccount?.email ?? null,
      previewSubject: rendered.subject,
      previewBody: rendered.text,
    };
  });

  // Pre-launch checklist
  const activeAccounts = accounts.filter((a) => eligibleAccountIds.includes(a.id));
  const checklist = [
    {
      key: "accounts",
      ok: activeAccounts.some((a) => a.status === "active" && a.hasPassword),
      label: `${activeAccounts.filter((a) => a.status === "active" && a.hasPassword).length} boîte(s) d'envoi active(s) avec identifiants`,
    },
    {
      key: "dns",
      ok: activeAccounts.every((a) => a.dnsStatus?.spf.ok && a.dnsStatus?.dmarc.ok),
      label: "SPF & DMARC vérifiés sur les domaines expéditeurs",
    },
    {
      key: "steps",
      ok: (steps ?? []).length > 0,
      label: `${(steps ?? []).length} étape(s) configurée(s) dans la séquence`,
    },
    {
      key: "unsubscribe",
      ok:
        campaign.include_unsubscribe &&
        Boolean(campaign.postal_address.trim()) &&
        Boolean(createUnsubscribeToken("verif@example.com")),
      label: "Lien de désinscription en un clic + adresse postale présents",
    },
    {
      key: "approval",
      ok: campaign.require_approval,
      label: campaign.require_approval
        ? "Approbation manuelle active : rien ne part avant votre validation"
        : "Envoi automatique sans approbation (à réserver aux campagnes éprouvées)",
    },
  ];

  return { previews, checklist };
}

export async function enrollProspectsInCampaign(input: {
  campaignId: string;
  prospectIds: string[];
  actorId: string;
}): Promise<{
  enrolledCount: number;
  excludedCount: number;
  excludedReasons: Array<{ reason: string; count: number }>;
  firstSendAt: string | null;
  lastSendAt: string | null;
}> {
  const { previews } = await evaluateProspectsForCampaign(input.campaignId, input.prospectIds);
  const [{ data: campaign }, { data: steps }, { data: prospects }] = await Promise.all([
    supabaseAdmin.from("outreach_campaigns").select("*").eq("id", input.campaignId).single(),
    supabaseAdmin
      .from("outreach_steps")
      .select("*")
      .eq("campaign_id", input.campaignId)
      .order("position", { ascending: true }),
    supabaseAdmin.from("prospects").select("*").in("id", input.prospectIds),
  ]);

  if (!campaign) throw new Error("Campagne introuvable.");
  const step1 = (steps ?? [])[0];
  if (!step1) throw new Error("Ajoutez au moins une étape avant d'inscrire des prospects.");

  const prospectById = new Map((prospects ?? []).map((p) => [p.id, p]));
  const accounts = await listMailAccountSummaries();
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const signatures = await loadOutreachSignatures();

  let enrolledCount = 0;
  let excludedCount = 0;
  const reasonCounts = new Map<string, number>();
  let firstSendMs: number | null = null;
  let lastSendMs: number | null = null;
  const nowMs = Date.now();
  // La pause minimale s'applique par boîte : on échelonne donc les envois boîte par boîte.
  const slotByAccount = new Map<string, number>();

  for (const item of previews) {
    if (!item.eligible) {
      excludedCount++;
      const reasonLabel = item.excludeReason ?? "Exclu";
      reasonCounts.set(reasonLabel, (reasonCounts.get(reasonLabel) ?? 0) + 1);
      await supabaseAdmin.from("outreach_enrollments").upsert(
        {
          campaign_id: campaign.id,
          prospect_id: item.prospectId,
          account_id: item.assignedAccountId,
          status: "excluded",
          exclude_reason: item.excludeReason,
        },
        { onConflict: "campaign_id,prospect_id" },
      );
      continue;
    }

    const prospect = prospectById.get(item.prospectId);
    if (!prospect) continue;

    // Schedule first step with staggered gap + jitter
    const jitterSec = Math.floor(Math.random() * 90);
    const slotKey = item.assignedAccountId ?? "none";
    const slotOffset = slotByAccount.get(slotKey) ?? 0;
    const delayMs =
      step1.delay_days * 86_400_000 +
      slotOffset * campaign.min_gap_minutes * 60_000 +
      jitterSec * 1000;
    const scheduledIso = new Date(nowMs + delayMs).toISOString();
    slotByAccount.set(slotKey, slotOffset + 1);

    const { data: enrollment, error: enrollErr } = await supabaseAdmin
      .from("outreach_enrollments")
      .upsert(
        {
          campaign_id: campaign.id,
          prospect_id: prospect.id,
          account_id: item.assignedAccountId,
          current_step: 1,
          status: "active",
          next_run_at: scheduledIso,
        },
        { onConflict: "campaign_id,prospect_id" },
      )
      .select("id")
      .single();

    if (enrollErr || !enrollment) continue;

    const senderAcc = item.assignedAccountId ? accountById.get(item.assignedAccountId) : null;
    const sig = pickSignature(signatures, item.assignedAccountId);
    const rendered = renderStepForProspect({
      step: step1,
      signatureText: sig.text,
      signatureHtml: sig.html,
      prospect,
      utmCampaign: campaign.utm_campaign,
      senderName: senderAcc?.displayName || "Volka Studio",
      includeUnsubscribe: campaign.include_unsubscribe,
      postalAddress: campaign.postal_address,
    });

    const initialSendStatus =
      step1.step_type === "email"
        ? campaign.require_approval
          ? "pending_approval"
          : "scheduled"
        : "task_due";

    await supabaseAdmin.from("outreach_sends").upsert(
      {
        campaign_id: campaign.id,
        enrollment_id: enrollment.id,
        step_id: step1.id,
        prospect_id: prospect.id,
        account_id: item.assignedAccountId,
        step_type: step1.step_type,
        status: initialSendStatus,
        scheduled_at: scheduledIso,
        rendered_subject: rendered.subject,
        rendered_body: rendered.text,
      },
      { onConflict: "enrollment_id,step_id", ignoreDuplicates: true },
    );

    enrolledCount++;
    const scheduledMs = new Date(scheduledIso).getTime();
    firstSendMs = firstSendMs === null ? scheduledMs : Math.min(firstSendMs, scheduledMs);
    lastSendMs = lastSendMs === null ? scheduledMs : Math.max(lastSendMs, scheduledMs);
  }

  return {
    enrolledCount,
    excludedCount,
    excludedReasons: [...reasonCounts.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    firstSendAt: firstSendMs === null ? null : new Date(firstSendMs).toISOString(),
    lastSendAt: lastSendMs === null ? null : new Date(lastSendMs).toISOString(),
  };
}

// ─── One-Click Batch Approval ───────────────────────────────────────────────

export async function approveCampaignSends(input: {
  campaignId: string;
  sendIds?: string[] | undefined;
}): Promise<{ approvedCount: number }> {
  let query = supabaseAdmin
    .from("outreach_sends")
    .select("id, step_type")
    .eq("campaign_id", input.campaignId)
    .eq("status", "pending_approval");

  if (input.sendIds && input.sendIds.length > 0) {
    query = query.in("id", input.sendIds);
  }

  const { data: pending, error } = await query;
  if (error) throw new Error(error.message);
  if (!pending || pending.length === 0) return { approvedCount: 0 };

  const nowIso = new Date().toISOString();
  const emailIds = pending.filter((p) => p.step_type === "email").map((p) => p.id);
  const taskIds = pending.filter((p) => p.step_type !== "email").map((p) => p.id);

  if (emailIds.length > 0) {
    await supabaseAdmin
      .from("outreach_sends")
      .update({ status: "scheduled", approved_at: nowIso })
      .in("id", emailIds);
  }
  if (taskIds.length > 0) {
    await supabaseAdmin
      .from("outreach_sends")
      .update({ status: "task_due", approved_at: nowIso })
      .in("id", taskIds);
  }

  return { approvedCount: pending.length };
}

// ─── Manual Tasks Queue (WhatsApp / Call) ───────────────────────────────────

export interface ManualTaskItem {
  sendId: string;
  campaignId: string;
  campaignName: string;
  enrollmentId: string;
  stepType: string;
  scheduledAt: string;
  renderedMessage: string;
  whatsappUrl: string | null;
  prospect: {
    id: string;
    name: string;
    company: string;
    email: string;
    phone: string | null;
  };
}

export async function listDueManualTasks(campaignId?: string): Promise<ManualTaskItem[]> {
  let query = supabaseAdmin
    .from("outreach_sends")
    .select("*")
    .eq("status", "task_due")
    // Seules les tâches arrivées à échéance s'affichent (une relance à J+4 ne doit pas apparaître dès J0).
    .lte("scheduled_at", new Date().toISOString())
    .order("scheduled_at", { ascending: true })
    .limit(50);

  if (campaignId) query = query.eq("campaign_id", campaignId);

  const { data: tasks, error } = await query;
  if (error) throw new Error(error.message);
  if (!tasks || tasks.length === 0) return [];

  const prospectIds = [...new Set(tasks.map((t) => t.prospect_id))];
  const campaignIds = [...new Set(tasks.map((t) => t.campaign_id))];

  const [{ data: prospects }, { data: campaigns }] = await Promise.all([
    supabaseAdmin
      .from("prospects")
      .select("id, email, first_name, last_name, company, phone")
      .in("id", prospectIds),
    supabaseAdmin.from("outreach_campaigns").select("id, name").in("id", campaignIds),
  ]);

  const pMap = new Map((prospects ?? []).map((p) => [p.id, p]));
  const cMap = new Map((campaigns ?? []).map((c) => [c.id, c.name]));

  return tasks.map((t) => {
    const p = pMap.get(t.prospect_id);
    const fullName = p ? `${p.first_name} ${p.last_name}`.trim() || p.email : "Prospect";
    return {
      sendId: t.id,
      campaignId: t.campaign_id,
      campaignName: cMap.get(t.campaign_id) ?? "Campagne",
      enrollmentId: t.enrollment_id,
      stepType: t.step_type,
      scheduledAt: t.scheduled_at,
      renderedMessage: t.rendered_body,
      whatsappUrl:
        t.step_type === "manual_whatsapp" ? buildWhatsAppLink(p?.phone, t.rendered_body) : null,
      prospect: {
        id: t.prospect_id,
        name: fullName,
        company: p?.company ?? "",
        email: p?.email ?? "",
        phone: p?.phone ?? null,
      },
    };
  });
}

export async function advanceEnrollmentToNextStep(input: {
  enrollmentId: string;
  currentStepId: string;
  actorId?: string | null;
}): Promise<void> {
  const { data: enrollment } = await supabaseAdmin
    .from("outreach_enrollments")
    .select("*")
    .eq("id", input.enrollmentId)
    .maybeSingle();

  if (!enrollment || enrollment.status !== "active") return;

  const [{ data: campaign }, { data: steps }, { data: prospect }] = await Promise.all([
    supabaseAdmin.from("outreach_campaigns").select("*").eq("id", enrollment.campaign_id).single(),
    supabaseAdmin
      .from("outreach_steps")
      .select("*")
      .eq("campaign_id", enrollment.campaign_id)
      .order("position", { ascending: true }),
    supabaseAdmin.from("prospects").select("*").eq("id", enrollment.prospect_id).single(),
  ]);

  if (!campaign || !steps || !prospect) return;

  const currentIdx = steps.findIndex((s) => s.id === input.currentStepId);
  const nextStep = currentIdx >= 0 ? steps[currentIdx + 1] : undefined;

  if (!nextStep) {
    await supabaseAdmin
      .from("outreach_enrollments")
      .update({ status: "completed", stopped_at: new Date().toISOString(), next_run_at: null })
      .eq("id", enrollment.id);
    return;
  }

  const nextRunMs = Date.now() + Math.max(0, nextStep.delay_days) * 86_400_000;
  const nextRunIso = new Date(nextRunMs).toISOString();

  await supabaseAdmin
    .from("outreach_enrollments")
    .update({ current_step: nextStep.position, next_run_at: nextRunIso })
    .eq("id", enrollment.id);

  const accounts = await listMailAccountSummaries();
  const senderAcc = enrollment.account_id
    ? accounts.find((a) => a.id === enrollment.account_id)
    : undefined;
  const sig = pickSignature(await loadOutreachSignatures(), enrollment.account_id);

  const rendered = renderStepForProspect({
    step: nextStep,
    signatureText: sig.text,
    signatureHtml: sig.html,
    prospect,
    utmCampaign: campaign.utm_campaign,
    senderName: senderAcc?.displayName || "Volka Studio",
    includeUnsubscribe: campaign.include_unsubscribe,
    postalAddress: campaign.postal_address,
  });

  const nextStatus =
    nextStep.step_type === "email"
      ? campaign.require_approval
        ? "pending_approval"
        : "scheduled"
      : "task_due";

  await supabaseAdmin.from("outreach_sends").upsert(
    {
      campaign_id: campaign.id,
      enrollment_id: enrollment.id,
      step_id: nextStep.id,
      prospect_id: prospect.id,
      account_id: enrollment.account_id,
      step_type: nextStep.step_type,
      status: nextStatus,
      scheduled_at: nextRunIso,
      rendered_subject: rendered.subject,
      rendered_body: rendered.text,
    },
    // Ne jamais écraser une ligne déjà existante (envoyée, annulée ou en cours).
    { onConflict: "enrollment_id,step_id", ignoreDuplicates: true },
  );
}

export async function completeManualTask(input: {
  sendId: string;
  note?: string | undefined;
  actorId: string;
}): Promise<void> {
  const { data: task, error } = await supabaseAdmin
    .from("outreach_sends")
    .select("*")
    .eq("id", input.sendId)
    .maybeSingle();

  if (error || !task) throw new Error("Tâche introuvable.");
  if (task.status === "task_done") return;
  const nowIso = new Date().toISOString();

  // Verrou atomique : un double clic ne doit pas avancer la séquence deux fois.
  const { data: claimed } = await supabaseAdmin
    .from("outreach_sends")
    .update({ status: "task_done", sent_at: nowIso })
    .eq("id", task.id)
    .eq("status", "task_due")
    .select("id")
    .maybeSingle();
  if (!claimed) return;

  await supabaseAdmin.from("prospect_activity").insert({
    prospect_id: task.prospect_id,
    kind: task.step_type === "manual_whatsapp" ? "whatsapp" : "call",
    body:
      input.note?.trim() ||
      (task.step_type === "manual_whatsapp"
        ? "Message WhatsApp envoyé (tâche manuelle)"
        : "Appel effectué (tâche manuelle)"),
    actor_id: input.actorId,
  });

  await supabaseAdmin
    .from("prospects")
    .update({ last_contacted_at: nowIso, updated_at: nowIso })
    .eq("id", task.prospect_id);

  await supabaseAdmin
    .from("prospects")
    .update({ status: "contacted" })
    .eq("id", task.prospect_id)
    .eq("status", "new");

  await advanceEnrollmentToNextStep({
    enrollmentId: task.enrollment_id,
    currentStepId: task.step_id,
    actorId: input.actorId,
  });
}

// ─── Mailbox Stats (Étape 5) ────────────────────────────────────────────────

export async function getOutreachMailboxStats() {
  const [accounts, { data: sends }, { data: enrollments }] = await Promise.all([
    listMailAccountSummaries(),
    supabaseAdmin.from("outreach_sends").select("account_id, status"),
    supabaseAdmin.from("outreach_enrollments").select("account_id, status"),
  ]);

  return accounts.map((acc) => {
    const accSends = (sends ?? []).filter((s) => s.account_id === acc.id);
    const accEnroll = (enrollments ?? []).filter((e) => e.account_id === acc.id);
    const sent = accSends.filter((s) => s.status === "sent" || s.status === "bounced").length;
    const bounced = accSends.filter((s) => s.status === "bounced").length;
    const replied = accEnroll.filter((e) => e.status === "replied").length;
    const bounceRate = sent > 0 ? Math.round((bounced / sent) * 1000) / 10 : 0;

    return {
      accountId: acc.id,
      email: acc.email,
      status: acc.status,
      pauseReason: acc.pauseReason,
      sentToday: acc.sentToday,
      effectiveDailyLimit: acc.effectiveDailyLimit,
      totalSent: sent,
      replied,
      bounced,
      bounceRate,
    };
  });
}
