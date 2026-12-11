import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { logAdminAction, requireInquiriesAuth } from "@/integrations/supabase/admin-middleware";
import type { Database } from "@/integrations/supabase/types";
import {
  ALL_STATUSES,
  CONTACT_KINDS,
  LOG_KINDS,
  OPEN_STAGES,
  STATUS_META,
  UNANSWERED_AFTER_HOURS,
  asStatus,
  buildCrmOverview,
  isOpen,
  type InquiryPatch,
  type InquiryStatus,
  type LogKind,
} from "@/lib/admin/crm";

type InquiryRow = Database["public"]["Tables"]["project_inquiries"]["Row"];
type InquiryUpdate = Database["public"]["Tables"]["project_inquiries"]["Update"];
type ActivityRow = Database["public"]["Tables"]["inquiry_activity"]["Row"];

const statusEnum = z.enum(ALL_STATUSES);

export const listAdminInquiries = createServerFn({ method: "GET" })
  .middleware([requireInquiriesAuth])
  .validator(
    (data?: {
      /** A status, "all", or "open" (every stage that is still in play). */
      status?: string;
      /** "due": follow-up due today or earlier. "unanswered": no reply after 48 h. */
      followUp?: "due" | "unanswered";
      /** End of the visitor's day, ISO. Needed by followUp = "due". */
      endOfToday?: string;
      search?: string;
      limit?: number;
      offset?: number;
    }) =>
      z
        .object({
          status: z.string().optional(),
          followUp: z.enum(["due", "unanswered"]).optional(),
          endOfToday: z.string().optional(),
          search: z.string().optional(),
          limit: z.number().int().min(1).max(300).default(50).optional(),
          offset: z.number().int().min(0).default(0).optional(),
        })
        .optional()
        .parse(data ?? {}),
  )
  .handler(async ({ data: input = {} }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let query = supabaseAdmin
      .from("project_inquiries")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });

    if (input.status === "open") {
      query = query.in("status", [...OPEN_STAGES]);
    } else if (input.status && input.status !== "all") {
      query = query.eq("status", input.status);
    }

    if (input.followUp === "due") {
      const end = input.endOfToday ?? new Date().toISOString();
      query = query.in("status", [...OPEN_STAGES]).not("follow_up_at", "is", null).lte("follow_up_at", end);
    } else if (input.followUp === "unanswered") {
      const cutoff = new Date(Date.now() - UNANSWERED_AFTER_HOURS * 3_600_000).toISOString();
      query = query.in("status", ["new", "read"]).lt("created_at", cutoff);
    }

    if (input.search && input.search.trim()) {
      // Sanitize search term to prevent PostgREST grammar breakage from commas, parentheses, colons, or percent signs
      const sanitized = input.search.trim().replace(/[,()%:*\\]/g, " ").trim();
      if (sanitized) {
        const term = `%${sanitized}%`;
        query = query.or(`name.ilike.${term},email.ilike.${term},company.ilike.${term},vision.ilike.${term}`);
      }
    }

    const limit = input.limit ?? 50;
    const offset = input.offset ?? 0;
    query = query.range(offset, offset + limit - 1);

    const { data, count, error } = await query;

    if (error) {
      console.error("[listAdminInquiries] Error:", error.message);
      throw new Error(`Failed to list inquiries: ${error.message}`);
    }

    // Count unread / new
    const { count: unreadCount } = await supabaseAdmin
      .from("project_inquiries")
      .select("id", { count: "exact", head: true })
      .eq("status", "new");

    return {
      items: (data || []) as InquiryRow[],
      totalCount: count ?? 0,
      unreadCount: unreadCount ?? 0,
    };
  });

export const getAdminInquiry = createServerFn({ method: "GET" })
  .middleware([requireInquiriesAuth])
  .validator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data: input }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data, error } = await supabaseAdmin
      .from("project_inquiries")
      .select("*")
      .eq("id", input.id)
      .maybeSingle();

    if (error) {
      console.error("[getAdminInquiry] Error:", error.message);
      throw new Error(`Failed to get inquiry: ${error.message}`);
    }

    if (!data) {
      throw new Error("Inquiry not found");
    }

    return data as InquiryRow;
  });

const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Paris",
  });

const sameInstant = (a: string | null, b: string | null) =>
  (a === null && b === null) || (a !== null && b !== null && new Date(a).getTime() === new Date(b).getTime());

export const updateInquiry = createServerFn({ method: "POST" })
  .middleware([requireInquiriesAuth])
  .validator((data: InquiryPatch & { id: string }) =>
    z
      .object({
        id: z.string().uuid(),
        status: statusEnum.optional(),
        internal_notes: z.string().nullable().optional(),
        follow_up_at: z.string().datetime({ offset: true }).nullable().optional(),
        deal_value_eur: z.number().int().min(0).max(10_000_000).nullable().optional(),
        lost_reason: z.string().trim().max(200).nullable().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data: input, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: before, error: readError } = await supabaseAdmin
      .from("project_inquiries")
      .select("*")
      .eq("id", input.id)
      .maybeSingle();

    if (readError || !before) {
      throw new Error("Inquiry not found");
    }

    const nowIso = new Date().toISOString();
    const patch: InquiryUpdate = {};
    const events: { kind: string; body: string; meta?: Database["public"]["Tables"]["inquiry_activity"]["Insert"]["meta"] }[] = [];

    if (input.status !== undefined && input.status !== before.status) {
      const from = asStatus(before.status);
      patch.status = input.status;
      patch.status_changed_at = nowIso;
      events.push({
        kind: "status",
        body: `${STATUS_META[from].label} → ${STATUS_META[input.status].label}`,
        meta: { from, to: input.status },
      });
      if (input.status === "replied" || input.status === "proposal") {
        patch.last_contacted_at = nowIso;
        if (!before.first_response_at) patch.first_response_at = nowIso;
      }
      // A closed deal has nothing left to follow up; a reopened one loses its old reason.
      if (!isOpen(input.status)) patch.follow_up_at = null;
      if (input.status !== "lost") patch.lost_reason = null;
    }

    if (input.follow_up_at !== undefined && patch.follow_up_at === undefined) {
      if (!sameInstant(input.follow_up_at, before.follow_up_at)) {
        patch.follow_up_at = input.follow_up_at;
        events.push({
          kind: "follow_up",
          body: input.follow_up_at ? `Relance fixée au ${fmtDay(input.follow_up_at)}` : "Relance retirée",
          meta: { follow_up_at: input.follow_up_at },
        });
      }
    }

    if (input.deal_value_eur !== undefined && input.deal_value_eur !== before.deal_value_eur) {
      patch.deal_value_eur = input.deal_value_eur;
      events.push({
        kind: "system",
        body:
          input.deal_value_eur === null
            ? "Valeur estimée retirée"
            : `Valeur estimée : ${input.deal_value_eur.toLocaleString("fr-FR")} €`,
        meta: { deal_value_eur: input.deal_value_eur },
      });
    }

    if (input.lost_reason !== undefined && input.lost_reason !== before.lost_reason) {
      const finalStatus = (patch.status ?? before.status) as string;
      if (finalStatus === "lost") {
        patch.lost_reason = input.lost_reason || null;
        if (input.lost_reason) {
          events.push({ kind: "system", body: `Raison : ${input.lost_reason}` });
        }
      }
    }

    if (input.internal_notes !== undefined) patch.internal_notes = input.internal_notes;

    if (Object.keys(patch).length === 0) {
      return before as InquiryRow;
    }

    const { data, error } = await supabaseAdmin
      .from("project_inquiries")
      .update(patch)
      .eq("id", input.id)
      .select()
      .single();

    if (error) {
      console.error("[updateInquiry] Error:", error.message);
      throw new Error(`Failed to update inquiry: ${error.message}`);
    }

    if (events.length > 0) {
      const { error: activityError } = await supabaseAdmin.from("inquiry_activity").insert(
        events.map((e) => ({
          inquiry_id: input.id,
          kind: e.kind,
          body: e.body,
          meta: e.meta ?? {},
          actor_id: context.userId,
        })),
      );
      if (activityError) {
        console.error("[updateInquiry] Activity log failed:", activityError.message);
      }
    }

    await logAdminAction({
      actorId: context.userId,
      action: "inquiry.update",
      entity: "project_inquiries",
      entityId: input.id,
      diff: {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.follow_up_at !== undefined ? { follow_up_at: input.follow_up_at } : {}),
        ...(input.deal_value_eur !== undefined ? { deal_value_eur: input.deal_value_eur } : {}),
        ...(input.internal_notes !== undefined ? { notesUpdated: true } : {}),
      },
    });

    return data as InquiryRow;
  });

export const listInquiryActivity = createServerFn({ method: "GET" })
  .middleware([requireInquiriesAuth])
  .validator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data: input }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data, error } = await supabaseAdmin
      .from("inquiry_activity")
      .select("*")
      .eq("inquiry_id", input.id)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("[listInquiryActivity] Error:", error.message);
      throw new Error(`Failed to load activity: ${error.message}`);
    }

    return (data || []) as ActivityRow[];
  });

/**
 * Logs a note, call, email, WhatsApp message or meeting on the timeline.
 * Anything but a note counts as contact: it stamps last_contacted_at and, on a
 * brief nobody has answered yet, moves it to "Échange en cours".
 */
export const addInquiryActivity = createServerFn({ method: "POST" })
  .middleware([requireInquiriesAuth])
  .validator((data: { id: string; kind: LogKind; body?: string }) =>
    z
      .object({
        id: z.string().uuid(),
        kind: z.enum(LOG_KINDS),
        body: z.string().trim().max(2000).default(""),
      })
      .refine((v) => v.kind !== "note" || v.body.length > 0, {
        message: "La note est vide.",
        path: ["body"],
      })
      .parse(data),
  )
  .handler(async ({ data: input, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: inquiry, error: readError } = await supabaseAdmin
      .from("project_inquiries")
      .select("*")
      .eq("id", input.id)
      .maybeSingle();

    if (readError || !inquiry) {
      throw new Error("Inquiry not found");
    }

    const { data: activity, error } = await supabaseAdmin
      .from("inquiry_activity")
      .insert({
        inquiry_id: input.id,
        kind: input.kind,
        body: input.body,
        actor_id: context.userId,
      })
      .select()
      .single();

    if (error) {
      console.error("[addInquiryActivity] Error:", error.message);
      throw new Error(`Failed to add activity: ${error.message}`);
    }

    let updated = inquiry as InquiryRow;
    const isContact = (CONTACT_KINDS as readonly string[]).includes(input.kind);

    if (isContact) {
      const nowIso = new Date().toISOString();
      const patch: InquiryUpdate = { last_contacted_at: nowIso };
      if (!inquiry.first_response_at) patch.first_response_at = nowIso;
      const advance = inquiry.status === "new" || inquiry.status === "read";
      if (advance) {
        patch.status = "replied";
        patch.status_changed_at = nowIso;
      }

      const { data: row, error: updateError } = await supabaseAdmin
        .from("project_inquiries")
        .update(patch)
        .eq("id", input.id)
        .select()
        .single();

      if (updateError) {
        console.error("[addInquiryActivity] Update failed:", updateError.message);
      } else {
        updated = row as InquiryRow;
        if (advance) {
          await supabaseAdmin.from("inquiry_activity").insert({
            inquiry_id: input.id,
            kind: "status",
            body: `${STATUS_META[asStatus(inquiry.status)].label} → ${STATUS_META.replied.label}`,
            meta: { from: inquiry.status, to: "replied" },
            actor_id: context.userId,
          });
        }
      }
    }

    await logAdminAction({
      actorId: context.userId,
      action: "inquiry.activity",
      entity: "project_inquiries",
      entityId: input.id,
      diff: { kind: input.kind },
    });

    return { activity: activity as ActivityRow, inquiry: updated };
  });

/** Numbers for the dashboard and the prospects page header. */
export const getCrmOverview = createServerFn({ method: "GET" })
  .middleware([requireInquiriesAuth])
  .validator((data: { endOfToday: string }) =>
    z.object({ endOfToday: z.string().datetime({ offset: true }) }).parse(data),
  )
  .handler(async ({ data: input }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data, error } = await supabaseAdmin
      .from("project_inquiries")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1000);

    if (error) {
      console.error("[getCrmOverview] Error:", error.message);
      throw new Error(`Failed to load CRM overview: ${error.message}`);
    }

    return buildCrmOverview((data || []) as InquiryRow[], new Date(input.endOfToday).getTime());
  });

function formatInquiryPayload(inquiry: InquiryRow) {
  return {
    name: inquiry.name,
    email: inquiry.email,
    company: inquiry.company ?? undefined,
    phone: inquiry.phone ?? undefined,
    preferredChannel: (inquiry.preferred_channel === "whatsapp" ? "whatsapp" : "email") as "email" | "whatsapp",
    offer: inquiry.offer as import("@/data/offers").OfferId,
    timeline: inquiry.timeline,
    budgetRange: inquiry.budget_range,
    vision: inquiry.vision,
    challenge: inquiry.challenge ?? undefined,
    referralSource: inquiry.referral_source ?? undefined,
    locale: (inquiry.locale as "fr" | "en") ?? "fr",
    website: "",
    elapsedMs: 10_000,
  };
}

/** Resends ONLY the internal studio notification (Finding F3) */
export const resendInquiryNotification = createServerFn({ method: "POST" })
  .middleware([requireInquiriesAuth])
  .validator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data: input, context }) => {
    const [{ supabaseAdmin }, { sendInternalNotification }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/lib/mailer.server"),
    ]);

    const { data: inquiry, error } = await supabaseAdmin
      .from("project_inquiries")
      .select("*")
      .eq("id", input.id)
      .maybeSingle();

    if (error || !inquiry) {
      throw new Error("Inquiry not found to resend notification");
    }

    const payload = formatInquiryPayload(inquiry);
    const result = await sendInternalNotification(payload, inquiry.id);

    const now = new Date().toISOString();
    await supabaseAdmin
      .from("project_inquiries")
      .update({
        notified_at: result.success ? now : inquiry.notified_at,
        notify_error: result.success ? null : result.error ?? "Failed to send internal notification",
      })
      .eq("id", inquiry.id);

    await logAdminAction({
      actorId: context.userId,
      action: "inquiry.resend_notification",
      entity: "project_inquiries",
      entityId: inquiry.id,
      diff: { success: result.success },
    });

    return {
      notified: result.success,
      errors: result.error ? [result.error] : [],
    };
  });

/** Resends ONLY the prospect auto-reply confirmation email (Finding F3) */
export const resendInquiryAutoReply = createServerFn({ method: "POST" })
  .middleware([requireInquiriesAuth])
  .validator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data: input, context }) => {
    const [{ supabaseAdmin }, { sendAutoReply }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/lib/mailer.server"),
    ]);

    const { data: inquiry, error } = await supabaseAdmin
      .from("project_inquiries")
      .select("*")
      .eq("id", input.id)
      .maybeSingle();

    if (error || !inquiry) {
      throw new Error("Inquiry not found to resend auto-reply");
    }

    const payload = formatInquiryPayload(inquiry);
    const result = await sendAutoReply(payload, inquiry.id);

    await logAdminAction({
      actorId: context.userId,
      action: "inquiry.resend_autoreply",
      entity: "project_inquiries",
      entityId: inquiry.id,
      diff: { success: result.success },
    });

    return {
      success: result.success,
      error: result.error,
    };
  });

export type { InquiryStatus };
