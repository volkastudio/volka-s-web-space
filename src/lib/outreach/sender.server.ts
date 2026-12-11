// Server-only scheduled sending engine for cold outreach campaigns and buyer follow-up sequences.
// Never import statically from routes or *.functions.ts.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getResolvedMailAccount, listMailAccountSummaries } from "@/lib/admin/mail-accounts.server";
import { sendAccountEmail } from "@/lib/admin/mail.server";
import { createUnsubscribeToken } from "@/lib/sales/sales.server";
import {
  advanceEnrollmentToNextStep,
  loadOutreachSignatures,
  pickSignature,
  renderStepForProspect,
} from "@/lib/outreach/campaigns.server";
import {
  evaluateProspectEligibility,
  isWithinSendWindow,
  type CountryRuleRecord,
} from "@/lib/outreach/rules";

export interface SendRunnerResult {
  processed: number;
  sent: number;
  skipped: number;
  failed: number;
  buyerEmailsSent: number;
  errors: string[];
  /** Explications lisibles : pourquoi rien (ou peu) n'est parti lors de ce passage. */
  notes: string[];
}

const DAY_LABELS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];

function describeWindow(c: {
  send_days: number[];
  send_window_start: string;
  send_window_end: string;
  timezone: string;
}): string {
  const days = [...c.send_days]
    .sort((a, b) => a - b)
    .map((d) => DAY_LABELS[d - 1] ?? String(d))
    .join(", ");
  return `${days} de ${c.send_window_start} à ${c.send_window_end} (${c.timezone})`;
}

function formatInZone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("fr-FR", {
      timeZone: timeZone || "Europe/Paris",
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

/** Lien de désinscription en un clic (RFC 8058) : POST direct sur l'API, sans passer par une page. */
function buildOneClickUnsubscribeUrl(rawEmail: string): string | null {
  const email = rawEmail.trim().toLowerCase();
  const token = createUnsubscribeToken(email);
  if (!token) return null;
  const siteUrl = (process.env["SITE_URL"] || "https://volkastudio.com").replace(/\/$/, "");
  return `${siteUrl}/api/unsubscribe?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;
}

const MAX_SEND_ATTEMPTS = 3;
const STUCK_SENDING_MINUTES = 15;
const RETRY_PREFIX = /^\[essai (\d+)\]/;

function describeSendError(err: unknown): { message: string; permanent: boolean } {
  const raw = err instanceof Error ? err.message : String(err);
  const code = (err as { responseCode?: number } | null)?.responseCode;
  // 550/551/553 = destinataire inconnu ou refusé définitivement ; 5.1.x = adresse inexistante.
  const permanent =
    code === 550 ||
    code === 551 ||
    code === 553 ||
    /\b5\.1\.[0-9]\b|user unknown|no such user|mailbox unavailable|recipient (address )?rejected/i.test(
      raw,
    );
  return { message: raw.slice(0, 280), permanent };
}

export async function processDueOutreachSends(maxPerRun = 12): Promise<SendRunnerResult> {
  const now = new Date();
  const nowIso = now.toISOString();

  // Envois restés bloqués en « sending » (fonction interrompue) : on ne renvoie JAMAIS automatiquement
  // (risque de doublon), on les marque en échec pour que l'admin vérifie le dossier Envoyés.
  const stuckBeforeIso = new Date(Date.now() - STUCK_SENDING_MINUTES * 60_000).toISOString();
  await supabaseAdmin
    .from("outreach_sends")
    .update({
      status: "failed",
      error: "Envoi interrompu : vérifiez le dossier Envoyés avant de relancer.",
    })
    .eq("status", "sending")
    .lt("scheduled_at", stuckBeforeIso);
  await supabaseAdmin
    .from("email_sends")
    .update({
      status: "failed",
      error: "Envoi interrompu : vérifiez le dossier Envoyés avant de relancer.",
    })
    .eq("status", "sending")
    .lt("scheduled_at", stuckBeforeIso);
  const result: SendRunnerResult = {
    processed: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    buyerEmailsSent: 0,
    errors: [],
    notes: [],
  };
  // Raisons des envois ignorés, regroupées pour rester lisibles.
  const skipReasons = new Map<string, number>();
  const bumpSkip = (reason: string) => skipReasons.set(reason, (skipReasons.get(reason) ?? 0) + 1);
  let minGapWaitMinutes: number | null = null;

  // 1. Load active campaigns
  const { data: activeCampaigns } = await supabaseAdmin
    .from("outreach_campaigns")
    .select("*")
    .eq("status", "active");

  if (!activeCampaigns || activeCampaigns.length === 0) {
    result.notes.push(
      "Aucune campagne active : passez la campagne en « Active » pour que les envois partent.",
    );
  }

  if (activeCampaigns && activeCampaigns.length > 0) {
    const eligibleCampaignIds = activeCampaigns
      .filter((c) => {
        const open = isWithinSendWindow(
          {
            sendDays: c.send_days,
            windowStart: c.send_window_start,
            windowEnd: c.send_window_end,
            timezone: c.timezone,
          },
          now,
        );
        if (!open) {
          result.notes.push(
            `« ${c.name} » : hors fenêtre d'envoi (${describeWindow(c)}). Il est ${formatInZone(now, c.timezone)} là-bas.`,
          );
        }
        return open;
      })
      .map((c) => c.id);

    if (eligibleCampaignIds.length > 0) {
      const [
        { data: dueSends },
        accounts,
        { data: suppressions },
        { data: suppressedDomains },
        { data: countryRules },
        { data: buyers },
        { data: inquiries },
      ] = await Promise.all([
        supabaseAdmin
          .from("outreach_sends")
          .select("*")
          .in("campaign_id", eligibleCampaignIds)
          .eq("status", "scheduled")
          .eq("step_type", "email")
          .lte("scheduled_at", nowIso)
          .order("scheduled_at", { ascending: true })
          // On lit plus large que le quota du passage : un envoi bloqué (boîte au plafond, pause
          // entre envois) ne doit pas empêcher les suivants de partir.
          .limit(maxPerRun * 5),
        listMailAccountSummaries(),
        supabaseAdmin.from("email_suppressions").select("email"),
        supabaseAdmin.from("suppressed_domains").select("domain"),
        supabaseAdmin.from("country_rules").select("*"),
        supabaseAdmin.from("buyers").select("email"),
        supabaseAdmin.from("project_inquiries").select("email"),
      ]);

      const signatures = await loadOutreachSignatures();
      const campaignMap = new Map(activeCampaigns.map((c) => [c.id, c]));
      const accountMap = new Map(accounts.map((a) => [a.id, a]));
      const sentTodayByAccount = new Map(accounts.map((a) => [a.id, a.sentToday]));
      const suppressedEmails = new Set((suppressions ?? []).map((s) => s.email.toLowerCase()));
      const suppressedDomainSet = new Set(
        (suppressedDomains ?? []).map((d) => d.domain.toLowerCase()),
      );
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

      // Check campaign daily sent count today
      const startOfDayIso = new Date();
      startOfDayIso.setUTCHours(0, 0, 0, 0);
      const { data: campaignTodayRows } = await supabaseAdmin
        .from("outreach_sends")
        .select("campaign_id")
        .in("campaign_id", eligibleCampaignIds)
        .eq("status", "sent")
        .gte("sent_at", startOfDayIso.toISOString());

      const campaignSentToday = new Map<string, number>();
      for (const row of campaignTodayRows ?? []) {
        campaignSentToday.set(row.campaign_id, (campaignSentToday.get(row.campaign_id) ?? 0) + 1);
      }

      // Check last sent timestamp per account to respect min_gap_minutes
      const lastSentByAccount = new Map<string, number>();
      for (const acc of accounts) {
        const { data: lastRow } = await supabaseAdmin
          .from("outreach_sends")
          .select("sent_at")
          .eq("account_id", acc.id)
          .eq("status", "sent")
          .order("sent_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (lastRow?.sent_at) {
          lastSentByAccount.set(acc.id, new Date(lastRow.sent_at).getTime());
        }
      }

      if (!dueSends || dueSends.length === 0) {
        const [{ data: nextRows }, { count: waitingApproval }] = await Promise.all([
          supabaseAdmin
            .from("outreach_sends")
            .select("scheduled_at, campaign_id")
            .in("campaign_id", eligibleCampaignIds)
            .eq("status", "scheduled")
            .eq("step_type", "email")
            .order("scheduled_at", { ascending: true })
            .limit(1),
          supabaseAdmin
            .from("outreach_sends")
            .select("id", { count: "exact", head: true })
            .in("campaign_id", eligibleCampaignIds)
            .eq("status", "pending_approval"),
        ]);
        const next = nextRows?.[0];
        if (next) {
          const nextCampaign = activeCampaigns.find((c) => c.id === next.campaign_id);
          result.notes.push(
            `Aucun envoi à faire pour l'instant. Prochain envoi prévu : ${formatInZone(new Date(next.scheduled_at), nextCampaign?.timezone ?? "Europe/Paris")}.`,
          );
        } else {
          result.notes.push("Aucun envoi planifié dans les campagnes actives.");
        }
        if ((waitingApproval ?? 0) > 0) {
          result.notes.push(
            `${waitingApproval} envoi(s) attendent encore votre approbation (onglet Approbation).`,
          );
        }
      }

      for (const send of dueSends ?? []) {
        if (result.sent >= maxPerRun) break;
        result.processed++;
        const campaign = campaignMap.get(send.campaign_id);
        const acc = send.account_id ? accountMap.get(send.account_id) : undefined;
        if (!campaign || !acc || acc.status !== "active" || !acc.hasPassword) {
          result.skipped++;
          bumpSkip(
            !acc
              ? "boîte d'envoi introuvable ou non assignée"
              : acc.status !== "active"
                ? `boîte ${acc.email} en pause ou en erreur`
                : `boîte ${acc.email} sans mot de passe enregistré`,
          );
          continue;
        }

        const accToday = sentTodayByAccount.get(acc.id) ?? 0;
        if (accToday >= acc.effectiveDailyLimit) {
          result.skipped++;
          bumpSkip(
            `${acc.email} a atteint sa limite du jour (${accToday}/${acc.effectiveDailyLimit}${acc.warmupEnabled ? ", montée en charge" : ""}) : reprise demain`,
          );
          continue;
        }

        const campToday = campaignSentToday.get(campaign.id) ?? 0;
        if (campToday >= campaign.daily_cap) {
          result.skipped++;
          bumpSkip(`« ${campaign.name} » a atteint son plafond du jour (${campToday}/${campaign.daily_cap})`);
          continue;
        }

        const lastMs = lastSentByAccount.get(acc.id) ?? 0;
        // Tolérance d'une minute : le planificateur passe toutes les 5 min, sans elle un délai de
        // 6 min fait attendre deux passages (10 min) entre chaque envoi.
        const gapMs = Math.max(0, campaign.min_gap_minutes * 60_000 - 60_000);
        if (lastMs > 0 && Date.now() - lastMs < gapMs) {
          result.skipped++;
          const waitMin = Math.max(1, Math.ceil((gapMs - (Date.now() - lastMs)) / 60_000));
          minGapWaitMinutes = minGapWaitMinutes === null ? waitMin : Math.min(minGapWaitMinutes, waitMin);
          bumpSkip(`délai de ${campaign.min_gap_minutes} min entre deux envois d'une même boîte`);
          continue;
        }

        // Load enrollment, prospect, and step fresh
        const [{ data: enrollment }, { data: prospect }, { data: step }] = await Promise.all([
          supabaseAdmin
            .from("outreach_enrollments")
            .select("*")
            .eq("id", send.enrollment_id)
            .single(),
          supabaseAdmin.from("prospects").select("*").eq("id", send.prospect_id).single(),
          supabaseAdmin.from("outreach_steps").select("*").eq("id", send.step_id).single(),
        ]);

        if (!enrollment || enrollment.status !== "active" || !prospect || !step) {
          await supabaseAdmin
            .from("outreach_sends")
            .update({ status: "cancelled", error: "Inscription inactive" })
            .eq("id", send.id)
            .eq("status", "scheduled");
          result.skipped++;
          continue;
        }

        // Re-verify suppressions & country rules immediately before sending
        const elig = evaluateProspectEligibility({
          email: prospect.email,
          country: prospect.country,
          legalBasis: prospect.legal_basis,
          status: prospect.status,
          emailStatus: prospect.email_status,
          suppressedEmails,
          suppressedDomains: suppressedDomainSet,
          existingClientEmails: clientEmailSet,
          countryRules: ruleMap,
        });

        if (!elig.eligible) {
          await supabaseAdmin
            .from("outreach_sends")
            .update({ status: "skipped", error: elig.reason })
            .eq("id", send.id)
            .eq("status", "scheduled");
          await supabaseAdmin
            .from("outreach_enrollments")
            .update({ status: "excluded", exclude_reason: elig.reason, stopped_at: nowIso })
            .eq("id", enrollment.id);
          result.skipped++;
          continue;
        }

        // Atomic lock: transition scheduled -> sending
        // scheduled_at sert aussi d'horodatage de verrou (détection des envois bloqués).
        const { data: locked } = await supabaseAdmin
          .from("outreach_sends")
          .update({ status: "sending", scheduled_at: new Date().toISOString() })
          .eq("id", send.id)
          .eq("status", "scheduled")
          .select("id")
          .maybeSingle();

        if (!locked) {
          result.skipped++;
          continue;
        }

        let delivered = false;
        try {
          const sig = pickSignature(signatures, acc.id);
          const rendered = renderStepForProspect({
            step,
            signatureText: sig.text,
            signatureHtml: sig.html,
            prospect,
            utmCampaign: campaign.utm_campaign,
            senderName: acc.displayName || "Volka Studio",
            includeUnsubscribe: campaign.include_unsubscribe,
            postalAddress: campaign.postal_address,
          });

          const oneClickUrl = buildOneClickUnsubscribeUrl(prospect.email);

          // Find previous Message-ID in same enrollment for clean threading
          const { data: prevSend } = await supabaseAdmin
            .from("outreach_sends")
            .select("message_id")
            .eq("enrollment_id", enrollment.id)
            .eq("status", "sent")
            .order("sent_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          const mailRes = await sendAccountEmail({
            accountId: acc.id,
            to: prospect.email,
            subject: rendered.subject,
            text: rendered.text,
            html: rendered.html,
            inReplyTo: prevSend?.message_id ?? null,
            references: prevSend?.message_id ? [prevSend.message_id] : [],
            headers:
              campaign.include_unsubscribe && oneClickUrl
                ? {
                    "List-Unsubscribe": `<${oneClickUrl}>`,
                    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
                  }
                : {},
            saveToSent: true,
          });
          delivered = true;

          const sentAtIso = new Date().toISOString();
          await supabaseAdmin
            .from("outreach_sends")
            .update({
              status: "sent",
              sent_at: sentAtIso,
              message_id: mailRes.messageId,
              rendered_subject: rendered.subject,
              rendered_body: rendered.text,
              error: null,
            })
            .eq("id", send.id);

          await supabaseAdmin
            .from("prospects")
            .update({ last_contacted_at: sentAtIso, updated_at: sentAtIso })
            .eq("id", prospect.id);
          await supabaseAdmin
            .from("prospects")
            .update({ status: "contacted" })
            .eq("id", prospect.id)
            .eq("status", "new");

          await supabaseAdmin.from("prospect_activity").insert({
            prospect_id: prospect.id,
            kind: "email",
            body: `Campagne « ${campaign.name} » (étape ${step.position}) : ${rendered.subject}`,
            meta: {
              campaignId: campaign.id,
              stepId: step.id,
              from: acc.email,
              messageId: mailRes.messageId,
            },
          });

          await advanceEnrollmentToNextStep({
            enrollmentId: enrollment.id,
            currentStepId: step.id,
          });

          sentTodayByAccount.set(acc.id, accToday + 1);
          campaignSentToday.set(campaign.id, campToday + 1);
          lastSentByAccount.set(acc.id, Date.now());
          result.sent++;
        } catch (err) {
          const { message: msg, permanent } = describeSendError(err);

          if (delivered) {
            // Le mail est parti : ne jamais le renvoyer. On corrige seulement le statut.
            await supabaseAdmin
              .from("outreach_sends")
              .update({ status: "sent", sent_at: new Date().toISOString(), error: `Suivi incomplet : ${msg}` })
              .eq("id", send.id);
            result.errors.push(`${prospect.email}: envoyé, suivi incomplet (${msg})`);
            continue;
          }

          if (permanent) {
            // Adresse refusée définitivement par le serveur : on la traite comme un rebond.
            await supabaseAdmin
              .from("outreach_sends")
              .update({ status: "bounced", error: `Refusé par le serveur : ${msg}` })
              .eq("id", send.id);
            await supabaseAdmin
              .from("email_suppressions")
              .upsert(
                { email: prospect.email.trim().toLowerCase(), reason: "bounce" },
                { onConflict: "email" },
              );
            await supabaseAdmin
              .from("prospects")
              .update({ status: "bounced", email_status: "bounced", updated_at: nowIso })
              .eq("id", prospect.id);
            await supabaseAdmin
              .from("outreach_enrollments")
              .update({ status: "bounced", stopped_at: nowIso, exclude_reason: "Adresse refusée" })
              .eq("id", enrollment.id);
            result.failed++;
            result.errors.push(`${prospect.email}: refusé (${msg})`);
            continue;
          }

          // Erreur temporaire (réseau, serveur occupé) : nouvel essai dans 20 min, 3 essais maximum.
          const prevAttempt = Number(RETRY_PREFIX.exec(send.error ?? "")?.[1] ?? 0);
          const attempt = prevAttempt + 1;
          if (attempt < MAX_SEND_ATTEMPTS) {
            await supabaseAdmin
              .from("outreach_sends")
              .update({
                status: "scheduled",
                scheduled_at: new Date(Date.now() + 20 * 60_000).toISOString(),
                error: `[essai ${attempt}] ${msg}`,
              })
              .eq("id", send.id);
          } else {
            await supabaseAdmin
              .from("outreach_sends")
              .update({ status: "failed", error: `[essai ${attempt}] ${msg}` })
              .eq("id", send.id);
            result.failed++;
          }
          result.errors.push(`${prospect.email}: ${msg}`);
        }
      }
    }
  }

  for (const [reason, count] of skipReasons) {
    result.notes.push(`${count} envoi(s) en attente : ${reason}.`);
  }
  if (minGapWaitMinutes !== null) {
    result.notes.push(
      `Prochain envoi possible dans environ ${minGapWaitMinutes} min (un seul envoi par boîte et par passage).`,
    );
  }

  // 2. Also execute due buyer follow-up emails (email_sends)
  result.buyerEmailsSent = await processDueBuyerEmails(10).catch((err) => {
    result.errors.push(`Buyers: ${err instanceof Error ? err.message : String(err)}`);
    return 0;
  });

  return result;
}

export async function processDueBuyerEmails(maxPerRun = 10): Promise<number> {
  const nowIso = new Date().toISOString();
  const { data: due } = await supabaseAdmin
    .from("email_sends")
    .select("*")
    .eq("status", "scheduled")
    .lte("scheduled_at", nowIso)
    .order("scheduled_at", { ascending: true })
    .limit(maxPerRun);

  if (!due || due.length === 0) return 0;

  const defaultAccount = await getResolvedMailAccount(null);
  if (!defaultAccount || !defaultAccount.password) return 0;

  const { data: suppressions } = await supabaseAdmin.from("email_suppressions").select("email");
  const suppressedSet = new Set((suppressions ?? []).map((s) => s.email.toLowerCase()));
  const siteUrl = (process.env["SITE_URL"] || "https://volkastudio.com").replace(/\/$/, "");

  let sentCount = 0;
  for (const row of due) {
    // Verrou atomique : empêche deux passages simultanés d'envoyer deux fois le même suivi.
    const { data: lockedRow } = await supabaseAdmin
      .from("email_sends")
      .update({ status: "sending", scheduled_at: new Date().toISOString() })
      .eq("id", row.id)
      .eq("status", "scheduled")
      .select("id")
      .maybeSingle();
    if (!lockedRow) continue;

    const [{ data: step }, { data: buyer }] = await Promise.all([
      supabaseAdmin
        .from("email_sequence_steps")
        .select("*, email_sequences(active)")
        .eq("id", row.sequence_step_id)
        .maybeSingle(),
      supabaseAdmin.from("buyers").select("*").eq("id", row.buyer_id).maybeSingle(),
    ]);

    const seqActive = (step as unknown as { email_sequences?: { active?: boolean } } | null)
      ?.email_sequences?.active;

    if (!step || !buyer || !seqActive) {
      await supabaseAdmin.from("email_sends").update({ status: "skipped" }).eq("id", row.id);
      continue;
    }
    if (buyer.marketing_consent === "no" || suppressedSet.has(buyer.email.toLowerCase())) {
      await supabaseAdmin.from("email_sends").update({ status: "cancelled" }).eq("id", row.id);
      continue;
    }

    const firstName = (buyer.name || "").split(/\s+/)[0] || "Bonjour";
    const subject = (step.subject_fr || "")
      .replace(/\{\{prénom\}\}/g, firstName)
      .replace(/\{\{produit\}\}/g, buyer.product_title);
    const token = createUnsubscribeToken(buyer.email);
    const unsubUrl = `${siteUrl}/sales/unsubscribe?email=${encodeURIComponent(buyer.email)}${
      token ? `&token=${encodeURIComponent(token)}` : ""
    }`;
    const oneClickUrl = buildOneClickUnsubscribeUrl(buyer.email);
    const body = `${(step.body_fr || "")
      .replace(/\{\{prénom\}\}/g, firstName)
      .replace(
        /\{\{produit\}\}/g,
        buyer.product_title,
      )}\n\n---\nNe plus recevoir ces messages : ${unsubUrl}`;

    try {
      const res = await sendAccountEmail({
        accountId: defaultAccount.id || null,
        to: buyer.email,
        subject,
        text: body,
        headers: oneClickUrl
          ? {
              "List-Unsubscribe": `<${oneClickUrl}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            }
          : {},
        saveToSent: true,
      });

      await supabaseAdmin
        .from("email_sends")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          message_id: res.messageId,
          error: null,
        })
        .eq("id", row.id);
      sentCount++;
    } catch (err) {
      await supabaseAdmin
        .from("email_sends")
        .update({
          status: "failed",
          error: err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300),
        })
        .eq("id", row.id);
    }
  }

  return sentCount;
}
