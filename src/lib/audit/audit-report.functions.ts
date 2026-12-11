// TanStack Start server functions for audit reports (Phase 11.1)
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { logAdminAction, requireAuditsAuth } from "@/integrations/supabase/admin-middleware";
import type {
  AuditScorecardItem,
  AuditFinding,
  AuditRecommendation,
} from "./audit-report.server";

const scorecardItemSchema = z.object({
  pillar: z.string().min(1).max(120),
  score: z.number().min(0).max(5),
  label: z.string().max(200),
});

const findingItemSchema = z.object({
  id: z.string().max(120).optional(),
  title: z.string().min(1).max(300),
  why: z.string().max(2000),
  fix: z.string().max(2000),
  impact: z.number().int().min(1).max(5),
  effort: z.number().int().min(1).max(5),
  type: z.enum(["finding", "quick_win"]),
});

const recommendationSchema = z.object({
  offer: z.string().min(1).max(80),
  offer_label: z.string().min(1).max(200),
  rationale: z.string().max(4000),
});

/**
 * Public: Fetch a report by its raw token.
 */
export const getPublicAuditReport = createServerFn({ method: "GET" })
  .validator((data: { token: string }) =>
    z.object({ token: z.string().min(32) }).parse(data)
  )
  .handler(async ({ data }) => {
    const { getAuditReportByToken } = await import("./audit-report.server");
    return await getAuditReportByToken(data.token);
  });

/**
 * Admin: Create/send a new report for an audit.
 */
export const createAdminAuditReport = createServerFn({ method: "POST" })
  .middleware([requireAuditsAuth])
  .validator(
    (data: {
      auditRequestId: string;
      locale?: string;
      scorecard: AuditScorecardItem[];
      findings: AuditFinding[];
      quickWins: AuditFinding[];
      recommendation: AuditRecommendation;
      minutesSpent?: number;
      sendEmail?: boolean;
    }) =>
      z
        .object({
          auditRequestId: z.string().uuid(),
          locale: z.enum(["fr", "en"]).optional(),
          scorecard: z.array(scorecardItemSchema).max(20),
          findings: z.array(findingItemSchema).max(20),
          quickWins: z.array(findingItemSchema).max(20),
          recommendation: recommendationSchema,
          minutesSpent: z.number().int().min(0).max(1000).optional(),
          sendEmail: z.boolean().optional(),
        })
        .parse(data)
  )
  .handler(async ({ data, context }) => {
    const { createAuditReport } = await import("./audit-report.server");
    const payload = {
      auditRequestId: data.auditRequestId,
      scorecard: data.scorecard,
      findings: data.findings.map(({ id, ...rest }) => (id !== undefined ? { id, ...rest } : rest)),
      quickWins: data.quickWins.map(({ id, ...rest }) => (id !== undefined ? { id, ...rest } : rest)),
      recommendation: data.recommendation,
      ...(data.locale !== undefined ? { locale: data.locale } : {}),
      ...(data.minutesSpent !== undefined ? { minutesSpent: data.minutesSpent } : {}),
      ...(data.sendEmail !== undefined ? { sendEmail: data.sendEmail } : {}),
    };
    const res = await createAuditReport(payload);
    if (res.success) {
      await logAdminAction({
        actorId: context.userId,
        action: "audit_report.create",
        entity: "audit_reports",
        entityId: res.reportId ?? data.auditRequestId,
        diff: { auditRequestId: data.auditRequestId, emailSent: res.emailSent },
      });
    }
    return res;
  });

/**
 * Admin: Revoke a report link.
 */
export const revokeAdminAuditReport = createServerFn({ method: "POST" })
  .middleware([requireAuditsAuth])
  .validator((data: { reportId: string }) =>
    z.object({ reportId: z.string().uuid() }).parse(data)
  )
  .handler(async ({ data, context }) => {
    const { revokeAuditReport } = await import("./audit-report.server");
    const res = await revokeAuditReport(data.reportId);
    await logAdminAction({
      actorId: context.userId,
      action: "audit_report.revoke",
      entity: "audit_reports",
      entityId: data.reportId,
    });
    return res;
  });

/**
 * Admin: Get all report versions for an audit.
 */
export const getAdminAuditReports = createServerFn({ method: "GET" })
  .middleware([requireAuditsAuth])
  .validator((data: { auditRequestId: string }) =>
    z.object({ auditRequestId: z.string().uuid() }).parse(data)
  )
  .handler(async ({ data }) => {
    const { getReportsForAudit } = await import("./audit-report.server");
    return await getReportsForAudit(data.auditRequestId);
  });

/**
 * Admin: List findings from library.
 */
export const getAdminFindingsLibrary = createServerFn({ method: "GET" })
  .middleware([requireAuditsAuth])
  .validator((data?: { track?: string }) =>
    z.object({ track: z.string().max(40).optional() }).parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const { getAuditFindingsLibrary } = await import("./audit-report.server");
    return await getAuditFindingsLibrary(
      data.track !== undefined ? { track: data.track } : undefined
    );
  });
