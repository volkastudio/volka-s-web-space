import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  logAdminAction,
  requireAuditsAuth,
  requireSiteAuth,
} from "@/integrations/supabase/admin-middleware";
import type { AuditCapacityStatus, AuditStatus } from "./audit.server";

function getClientIp(headers: Headers): string | undefined {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return (
    headers.get("x-real-ip") ||
    headers.get("cf-connecting-ip") ||
    undefined
  );
}

/**
 * Public capacity check for /audit page.
 */
export const getPublicAuditCapacity = createServerFn({ method: "GET" })
  .handler(async (): Promise<AuditCapacityStatus> => {
    const { getAuditCapacityStatus } = await import("./audit.server");
    return await getAuditCapacityStatus();
  });

/**
 * Public audit request submission.
 */
export const submitAuditForm = createServerFn({ method: "POST" })
  .validator((data: unknown) => data)
  .handler(async ({ data }): Promise<{ success: boolean; error?: string; auditId?: string }> => {
    let clientIp: string | undefined;
    try {
      const { getRequest } = await import("@tanstack/react-start/server");
      const req = getRequest();
      if (req) {
        clientIp = getClientIp(req.headers);
      }
    } catch {
      // Ignore if server context not available
    }

    const { submitAuditRequest } = await import("./audit.server");
    return await submitAuditRequest(data, clientIp);
  });

/**
 * Double opt-in token verification.
 */
export const verifyAuditTokenAction = createServerFn({ method: "POST" })
  .validator((data: { token: string }) =>
    z.object({ token: z.string().min(1) }).parse(data)
  )
  .handler(async ({ data }): Promise<{
    success: boolean;
    error?: string;
    status?: "queued" | "waitlist";
    company?: string;
    track?: string;
  }> => {
    const { verifyAuditEmail } = await import("./audit.server");
    return await verifyAuditEmail(data.token);
  });

/**
 * Admin: list audit requests with filters.
 */
export const getAdminAudits = createServerFn({ method: "GET" })
  .middleware([requireAuditsAuth])
  .validator((data: { status?: string; track?: string; limit?: number; offset?: number }) =>
    z
      .object({
        status: z.string().optional(),
        track: z.string().optional(),
        limit: z.number().optional(),
        offset: z.number().optional(),
      })
      .parse(data || {})
  )
  .handler(async ({ data }) => {
    const { getAdminAuditsList } = await import("./audit.server");
    return await getAdminAuditsList(data);
  });

/**
 * Admin: update audit status / notes.
 */
export const updateAdminAudit = createServerFn({ method: "POST" })
  .middleware([requireAuditsAuth])
  .validator(
    (data: {
      id: string;
      status?: AuditStatus;
      adminNotes?: string;
      markSent?: boolean;
    }) =>
      z
        .object({
          id: z.string().uuid(),
          status: z
            .enum(["pending_verification", "queued", "waitlist", "reviewing", "completed", "rejected"])
            .optional(),
          adminNotes: z.string().optional(),
          markSent: z.boolean().optional(),
        })
        .parse(data)
  )
  .handler(async ({ data, context }) => {
    const { updateAdminAuditStatus } = await import("./audit.server");
    const updated = await updateAdminAuditStatus(data);
    await logAdminAction({
      actorId: context.userId,
      action: "audit.update",
      entity: "audit_requests",
      entityId: data.id,
      diff: {
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.markSent !== undefined ? { markSent: data.markSent } : {}),
      },
    });
    return updated;
  });

/**
 * Owner: update capacity and delivery settings for /audit offer.
 */
export const saveAdminAuditSettings = createServerFn({ method: "POST" })
  .middleware([requireSiteAuth])
  .validator(
    (data: {
      capacity_per_month?: number;
      delivery_working_days?: number;
      is_open?: boolean;
    }) =>
      z
        .object({
          capacity_per_month: z.number().int().min(1).max(100).optional(),
          delivery_working_days: z.number().int().min(1).max(30).optional(),
          is_open: z.boolean().optional(),
        })
        .parse(data)
  )
  .handler(async ({ data, context }): Promise<AuditCapacityStatus> => {
    const { updateAuditSettings } = await import("./audit.server");
    const patch: { capacity_per_month?: number; delivery_working_days?: number; is_open?: boolean } = {};
    if (data.capacity_per_month !== undefined) patch.capacity_per_month = data.capacity_per_month;
    if (data.delivery_working_days !== undefined) patch.delivery_working_days = data.delivery_working_days;
    if (data.is_open !== undefined) patch.is_open = data.is_open;
    const result = await updateAuditSettings(patch);
    await logAdminAction({
      actorId: context.userId,
      action: "audit.settings.update",
      entity: "site_settings",
      entityId: "audit",
      diff: patch,
    });
    return result;
  });

/**
 * Admin: fetch single audit request by ID for the workbench.
 */
export const getAdminAudit = createServerFn({ method: "GET" })
  .middleware([requireAuditsAuth])
  .validator((data: { id: string }) =>
    z.object({ id: z.string().uuid() }).parse(data)
  )
  .handler(async ({ data }) => {
    const { getAdminAuditById } = await import("./audit.server");
    return await getAdminAuditById(data.id);
  });


