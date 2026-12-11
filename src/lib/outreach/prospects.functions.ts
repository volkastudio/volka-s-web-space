import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { logAdminAction, requireOutreachAuth } from "@/integrations/supabase/admin-middleware";
import {
  PROSPECT_ACTIVITY_KINDS,
  PROSPECT_LEGAL_BASES,
  PROSPECT_PRIORITIES,
  PROSPECT_STATUSES,
} from "@/lib/outreach/rules";
import type { ParsedProspectRow } from "@/lib/outreach/prospect-csv";

const parsedRowSchema = z.object({
  lineNumber: z.number().int().min(1),
  email: z.string().max(254),
  firstName: z.string().max(120),
  lastName: z.string().max(120),
  company: z.string().max(200),
  jobTitle: z.string().max(160),
  country: z.string().max(10),
  city: z.string().max(120),
  language: z.enum(["fr", "en"]),
  sector: z.string().max(120),
  companySize: z.string().max(60),
  phone: z.string().max(60),
  website: z.string().max(300),
  linkedinUrl: z.string().max(300),
  instagramHandle: z.string().max(120),
  source: z.string().max(120),
  legalBasis: z.enum(PROSPECT_LEGAL_BASES),
  customFirstLine: z.string().max(500),
  tags: z.array(z.string().max(60)).max(20),
  error: z.string().optional(),
});

export const listAdminProspects = createServerFn({ method: "GET" })
  .middleware([requireOutreachAuth])
  .validator(
    (data?: {
      status?: string;
      country?: string;
      search?: string;
      dueOnly?: boolean;
      endOfToday?: string;
      limit?: number;
      offset?: number;
    }) =>
      z
        .object({
          status: z.string().max(40).optional(),
          country: z.string().max(10).optional(),
          search: z.string().max(120).optional(),
          dueOnly: z.boolean().optional(),
          endOfToday: z.string().optional(),
          limit: z.number().int().min(1).max(300).optional(),
          offset: z.number().int().min(0).optional(),
        })
        .parse(data ?? {}),
  )
  .handler(async ({ data }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    return mod.listProspects(data);
  });

export const getAdminProspectDetail = createServerFn({ method: "GET" })
  .middleware([requireOutreachAuth])
  .validator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    return mod.getProspectDetail(data.id);
  });

export const saveAdminProspect = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator(
    (data: {
      id?: string;
      email: string;
      firstName?: string;
      lastName?: string;
      company?: string;
      jobTitle?: string;
      website?: string | null;
      linkedinUrl?: string | null;
      instagramHandle?: string | null;
      phone?: string | null;
      country: string;
      city?: string | null;
      language?: "fr" | "en";
      sector?: string | null;
      companySize?: string | null;
      source: string;
      legalBasis?: "legitimate_interest" | "consent" | "existing_client";
      tags?: string[];
      status?: (typeof PROSPECT_STATUSES)[number];
      priority?: (typeof PROSPECT_PRIORITIES)[number];
      customFirstLine?: string;
      internalNotes?: string | null;
      preferredAccountId?: string | null;
      followUpAt?: string | null;
    }) =>
      z
        .object({
          id: z.string().uuid().optional(),
          email: z.string().trim().email().max(254),
          firstName: z.string().max(120).optional(),
          lastName: z.string().max(120).optional(),
          company: z.string().max(200).optional(),
          jobTitle: z.string().max(160).optional(),
          website: z.string().max(300).nullable().optional(),
          linkedinUrl: z.string().max(300).nullable().optional(),
          instagramHandle: z.string().max(120).nullable().optional(),
          phone: z.string().max(60).nullable().optional(),
          country: z.string().trim().min(2).max(60),
          city: z.string().max(120).nullable().optional(),
          language: z.enum(["fr", "en"]).optional(),
          sector: z.string().max(120).nullable().optional(),
          companySize: z.string().max(60).nullable().optional(),
          source: z.string().trim().min(1).max(120),
          legalBasis: z.enum(PROSPECT_LEGAL_BASES).optional(),
          tags: z.array(z.string().max(60)).max(20).optional(),
          status: z.enum(PROSPECT_STATUSES).optional(),
          priority: z.enum(PROSPECT_PRIORITIES).optional(),
          customFirstLine: z.string().max(500).optional(),
          internalNotes: z.string().max(10_000).nullable().optional(),
          preferredAccountId: z.string().uuid().nullable().optional(),
          followUpAt: z.string().datetime({ offset: true }).nullable().optional(),
        })
        .parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    const row = await mod.upsertProspect(data, context.userId);
    await logAdminAction({
      actorId: context.userId,
      action: data.id ? "prospect.update" : "prospect.create",
      entity: "prospects",
      entityId: row.id,
      diff: { email: row.email, status: row.status, country: row.country },
    });
    return row;
  });

export const deleteAdminProspects = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator((data: { ids: string[] }) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(200) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    const res = await mod.deleteProspects(data.ids);
    await logAdminAction({
      actorId: context.userId,
      action: "prospect.delete",
      entity: "prospects",
      entityId: data.ids.length === 1 ? data.ids[0]! : `${data.ids.length} prospects`,
      diff: { deletedCount: res.deletedCount, emails: res.emails.slice(0, 20) },
    });
    return { deletedCount: res.deletedCount };
  });

export const addAdminProspectActivity = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator(
    (data: { prospectId: string; kind: (typeof PROSPECT_ACTIVITY_KINDS)[number]; body: string }) =>
      z
        .object({
          prospectId: z.string().uuid(),
          kind: z.enum(PROSPECT_ACTIVITY_KINDS),
          body: z.string().min(1).max(5000),
        })
        .parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    return mod.addProspectActivity({
      prospectId: data.prospectId,
      kind: data.kind,
      body: data.body,
      actorId: context.userId,
    });
  });

export const previewProspectImport = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator((data: { rows: ParsedProspectRow[] }) =>
    z.object({ rows: z.array(parsedRowSchema).max(1000) }).parse(data),
  )
  .handler(async ({ data }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    return mod.previewProspectCsvImport(data.rows);
  });

export const commitProspectImport = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator((data: { filename: string; rows: ParsedProspectRow[] }) =>
    z
      .object({
        filename: z.string().min(1).max(200),
        rows: z.array(parsedRowSchema).max(1000),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    const res = await mod.commitProspectCsvImport({
      filename: data.filename,
      rows: data.rows,
      actorId: context.userId,
    });
    await logAdminAction({
      actorId: context.userId,
      action: "prospect.import_csv",
      entity: "import_batches",
      entityId: res.batchId,
      diff: {
        filename: data.filename,
        importedCount: res.importedCount,
        skippedCount: res.skippedCount,
      },
    });
    return res;
  });

export const listAdminProspectBatches = createServerFn({ method: "GET" })
  .middleware([requireOutreachAuth])
  .handler(async () => {
    const mod = await import("@/lib/outreach/prospects.server");
    return mod.listProspectImportBatches();
  });

export const undoProspectImport = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator((data: { batchId: string }) => z.object({ batchId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    const res = await mod.undoProspectImportBatch(data.batchId);
    await logAdminAction({
      actorId: context.userId,
      action: "prospect.import_undo",
      entity: "import_batches",
      entityId: data.batchId,
      diff: res,
    });
    return res;
  });

export const listAdminCountryRules = createServerFn({ method: "GET" })
  .middleware([requireOutreachAuth])
  .handler(async () => {
    const mod = await import("@/lib/outreach/prospects.server");
    return mod.listCountryRules();
  });

export const saveAdminCountryRule = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator(
    (data: {
      countryCode: string;
      countryName: string;
      regime: "allowed" | "consent_required" | "forbidden";
      note: string;
    }) =>
      z
        .object({
          countryCode: z.string().min(2).max(40),
          countryName: z.string().min(1).max(120),
          regime: z.enum(["allowed", "consent_required", "forbidden"]),
          note: z.string().max(500),
        })
        .parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    const row = await mod.upsertCountryRule(data);
    await logAdminAction({
      actorId: context.userId,
      action: "country_rule.upsert",
      entity: "country_rules",
      entityId: row.country_code,
      diff: { regime: row.regime },
    });
    return row;
  });

export const listAdminSuppressedDomains = createServerFn({ method: "GET" })
  .middleware([requireOutreachAuth])
  .handler(async () => {
    const mod = await import("@/lib/outreach/prospects.server");
    return mod.listSuppressedDomains();
  });

export const addAdminSuppressedDomain = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator((data: { domain: string; reason?: string }) =>
    z
      .object({ domain: z.string().min(3).max(200), reason: z.string().max(200).optional() })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    await mod.addSuppressedDomain(data.domain, data.reason ?? "manual");
    await logAdminAction({
      actorId: context.userId,
      action: "suppressed_domain.add",
      entity: "suppressed_domains",
      entityId: data.domain.toLowerCase(),
    });
    return { ok: true };
  });

export const removeAdminSuppressedDomain = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator((data: { domain: string }) =>
    z.object({ domain: z.string().min(3).max(200) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    await mod.removeSuppressedDomain(data.domain);
    await logAdminAction({
      actorId: context.userId,
      action: "suppressed_domain.remove",
      entity: "suppressed_domains",
      entityId: data.domain.toLowerCase(),
    });
    return { ok: true };
  });

export const getProspectDashboardTodos = createServerFn({ method: "GET" })
  .middleware([requireOutreachAuth])
  .validator((data: { endOfToday: string }) => z.object({ endOfToday: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    return mod.listDueProspectTodos(data.endOfToday);
  });
