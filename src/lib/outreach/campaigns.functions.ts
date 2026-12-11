import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { logAdminAction, requireOutreachAuth } from "@/integrations/supabase/admin-middleware";

export const listAdminCampaigns = createServerFn({ method: "GET" })
  .middleware([requireOutreachAuth])
  .handler(async () => {
    const mod = await import("@/lib/outreach/campaigns.server");
    return mod.listOutreachCampaigns();
  });

export const getAdminCampaignDetail = createServerFn({ method: "GET" })
  .middleware([requireOutreachAuth])
  .validator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const mod = await import("@/lib/outreach/campaigns.server");
    return mod.getOutreachCampaignDetail(data.id);
  });

export const saveAdminCampaign = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator(
    (data: {
      id?: string;
      name: string;
      utmCampaign?: string;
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
    }) =>
      z
        .object({
          id: z.string().uuid().optional(),
          name: z.string().trim().min(1).max(160),
          utmCampaign: z.string().max(80).optional(),
          accountIds: z.array(z.string().uuid()).max(20),
          dailyCap: z.number().int().min(1).max(500),
          sendDays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
          sendWindowStart: z.string().regex(/^\d{2}:\d{2}$/),
          sendWindowEnd: z.string().regex(/^\d{2}:\d{2}$/),
          timezone: z.string().min(2).max(60),
          minGapMinutes: z.number().int().min(1).max(120),
          requireApproval: z.boolean(),
          includeUnsubscribe: z.boolean(),
          postalAddress: z.string().trim().min(3).max(300),
        })
        .parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/campaigns.server");
    const row = await mod.saveOutreachCampaign(data);
    await logAdminAction({
      actorId: context.userId,
      action: data.id ? "outreach_campaign.update" : "outreach_campaign.create",
      entity: "outreach_campaigns",
      entityId: row.id,
      diff: { name: row.name, utm_campaign: row.utm_campaign },
    });
    return row;
  });

export const saveAdminCampaignSteps = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator(
    (data: {
      campaignId: string;
      steps: Array<{
        id?: string;
        position: number;
        delayDays: number;
        stepType: "email" | "manual_whatsapp" | "manual_call";
        subject: string;
        bodyText: string;
        bodyHtml: string;
      }>;
    }) =>
      z
        .object({
          campaignId: z.string().uuid(),
          steps: z
            .array(
              z.object({
                id: z.string().uuid().optional(),
                position: z.number().int().min(1),
                delayDays: z.number().int().min(0).max(90),
                stepType: z.enum(["email", "manual_whatsapp", "manual_call"]),
                subject: z.string().max(300),
                bodyText: z.string().max(20_000),
                bodyHtml: z.string().max(50_000),
              }),
            )
            .max(12),
        })
        .parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/campaigns.server");
    const steps = await mod.saveOutreachSteps(data.campaignId, data.steps);
    await logAdminAction({
      actorId: context.userId,
      action: "outreach_steps.save",
      entity: "outreach_campaigns",
      entityId: data.campaignId,
      diff: { count: steps.length },
    });
    return steps;
  });

export const setAdminCampaignStatus = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator(
    (data: {
      campaignId: string;
      status: "draft" | "active" | "paused" | "completed" | "archived";
    }) =>
      z
        .object({
          campaignId: z.string().uuid(),
          status: z.enum(["draft", "active", "paused", "completed", "archived"]),
        })
        .parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/campaigns.server");
    await mod.updateOutreachCampaignStatus(data.campaignId, data.status);
    await logAdminAction({
      actorId: context.userId,
      action: "outreach_campaign.status",
      entity: "outreach_campaigns",
      entityId: data.campaignId,
      diff: { status: data.status },
    });
    return { ok: true };
  });

export const previewCampaignEnroll = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator((data: { campaignId: string; prospectIds: string[] }) =>
    z
      .object({
        campaignId: z.string().uuid(),
        prospectIds: z.array(z.string().uuid()).min(1).max(500),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const mod = await import("@/lib/outreach/campaigns.server");
    return mod.evaluateProspectsForCampaign(data.campaignId, data.prospectIds);
  });

export const enrollCampaignProspects = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator((data: { campaignId: string; prospectIds: string[] }) =>
    z
      .object({
        campaignId: z.string().uuid(),
        prospectIds: z.array(z.string().uuid()).min(1).max(500),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/campaigns.server");
    const res = await mod.enrollProspectsInCampaign({
      campaignId: data.campaignId,
      prospectIds: data.prospectIds,
      actorId: context.userId,
    });
    await logAdminAction({
      actorId: context.userId,
      action: "outreach_campaign.enroll",
      entity: "outreach_campaigns",
      entityId: data.campaignId,
      diff: res,
    });
    return res;
  });

export const approveOutreachBatch = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator((data: { campaignId: string; sendIds?: string[] }) =>
    z
      .object({
        campaignId: z.string().uuid(),
        sendIds: z.array(z.string().uuid()).max(500).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/campaigns.server");
    const res = await mod.approveCampaignSends(data);
    await logAdminAction({
      actorId: context.userId,
      action: "outreach_sends.approve",
      entity: "outreach_campaigns",
      entityId: data.campaignId,
      diff: res,
    });
    return res;
  });

export const listAdminManualTasks = createServerFn({ method: "GET" })
  .middleware([requireOutreachAuth])
  .validator((data?: { campaignId?: string }) =>
    z.object({ campaignId: z.string().uuid().optional() }).parse(data ?? {}),
  )
  .handler(async ({ data }) => {
    const mod = await import("@/lib/outreach/campaigns.server");
    return mod.listDueManualTasks(data.campaignId);
  });

export const completeAdminManualTask = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator((data: { sendId: string; note?: string }) =>
    z.object({ sendId: z.string().uuid(), note: z.string().max(2000).optional() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/campaigns.server");
    await mod.completeManualTask({
      sendId: data.sendId,
      note: data.note,
      actorId: context.userId,
    });
    await logAdminAction({
      actorId: context.userId,
      action: "outreach_task.complete",
      entity: "outreach_sends",
      entityId: data.sendId,
    });
    return { ok: true };
  });

export const runOutreachQueueNow = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .handler(async ({ context }) => {
    const mod = await import("@/lib/outreach/sender.server");
    const res = await mod.processDueOutreachSends(15);
    await logAdminAction({
      actorId: context.userId,
      action: "outreach_queue.run_now",
      entity: "outreach_sends",
      diff: { sent: res.sent, skipped: res.skipped, failed: res.failed },
    });
    return res;
  });

export const getAdminOutreachMailboxStats = createServerFn({ method: "GET" })
  .middleware([requireOutreachAuth])
  .handler(async () => {
    const mod = await import("@/lib/outreach/campaigns.server");
    return mod.getOutreachMailboxStats();
  });
