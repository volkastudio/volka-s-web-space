// Server-only scheduled sending engine for cold outreach campaigns and buyer follow-up sequences.
// Never import statically from routes or *.functions.ts.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getResolvedMailAccount, listMailAccountSummaries } from "@/lib/admin/mail-accounts.server";
import { sendAccountEmail } from "@/lib/admin/mail.server";
import { createUnsubscribeToken } from "@/lib/sales/sales.server";
import {
  advanceEnrollmentToNextStep,
  buildProspectUnsubscribeUrl,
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
}

export async function processDueOutreachSends(maxPerRun = 12): Promise<SendRunnerResult> {
  const now = new Date();
  const nowIso = now.toISOString();
  const result: SendRunnerResult = {
    processed: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    buyerEmailsSent: 0,
    errors: [],
  };

  // 1. Load active campaigns
  const { data: activeCampaigns } = await supabaseAdmin
    .from("outreach_campaigns")
    .select("*")
    .eq("status", "active");

  if (activeCampaigns && activeCampaigns.length > 0) {
    const eligibleCampaignIds = activeCampaigns
      .filter((c) =>
        isWithinSendWindow(
          {
            sendDays: c.send_days,
            windowStart: c.send_window_start,
            windowEnd: c.send_window_end,
            timezone: c.timezone,
          },
          now,
        ),
      )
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
          .limit(maxPerRun),
        listMailAccountSummaries(),
        supabaseAdmin.from("email_suppressions").select("email"),
        supabaseAdmin.from("suppressed_domains").select("domain"),
        supabaseAdmin.from("country_rules").select("*"),
        supabaseAdmin.from("buyers").select("email"),
        supabaseAdmin.from("project_inquiries").select("email"),
      ]);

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

      for (const send of dueSends ?? []) {
        result.processed++;
        const campaign = campaignMap.get(send.campaign_id);
        const acc = send.account_id ? accountMap.get(send.account_id) : undefined;
        if (!campaign || !acc || acc.status !== "active" || !acc.hasPassword) {
          result.skipped++;
          continue;
        }

        const accToday = sentTodayByAccount.get(acc.id) ?? 0;
        if (accToday >= acc.effectiveDailyLimit) {
          result.skipped++;
          continue;
        }

        const campToday = campaignSentToday.get(campaign.id) ?? 0;
        if (campToday >= campaign.daily_cap) {
          result.skipped++;
          continue;
        }

        const lastMs = lastSentByAccount.get(acc.id) ?? 0;
        if (lastMs > 0 && Date.now() - lastMs < campaign.min_gap_minutes * 60_000) {
          result.skipped++;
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
        const { data: locked } = await supabaseAdmin
          .from("outreach_sends")
          .update({ status: "sending" })
          .eq("id", send.id)
          .eq("status", "scheduled")
          .select("id")
          .maybeSingle();

        if (!locked) {
          result.skipped++;
          continue;
        }

        try {
          const rendered = renderStepForProspect({
            step,
            prospect,
            utmCampaign: campaign.utm_campaign,
            senderName: acc.displayName || "Volka Studio",
            includeUnsubscribe: campaign.include_unsubscribe,
            postalAddress: campaign.postal_address,
          });

          const unsubUrl = buildProspectUnsubscribeUrl(prospect.email);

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
            headers: campaign.include_unsubscribe
              ? {
                  "List-Unsubscribe": `<${unsubUrl}>`,
                  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
                }
              : {},
            saveToSent: true,
          });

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
          const msg = err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300);
          await supabaseAdmin
            .from("outreach_sends")
            .update({ status: "failed", error: msg })
            .eq("id", send.id);
          result.failed++;
          result.errors.push(`${prospect.email}: ${msg}`);
        }
      }
    }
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
        headers: {
          "List-Unsubscribe": `<${unsubUrl}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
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
