// Server-only Prospects CRM, CSV import/undo, country compliance rules, and suppressed domains.
// Never import statically from routes or *.functions.ts.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  PROSPECT_STATUS_META,
  normalizeCountryCode,
  type ProspectActivityKind,
  type ProspectLegalBasis,
  type ProspectPriority,
  type ProspectStatus,
} from "@/lib/outreach/rules";
import type { ParsedProspectRow } from "@/lib/outreach/prospect-csv";

export type ProspectRow = Database["public"]["Tables"]["prospects"]["Row"];
export type ProspectActivityRow = Database["public"]["Tables"]["prospect_activity"]["Row"];
export type CountryRuleRow = Database["public"]["Tables"]["country_rules"]["Row"];
export type SuppressedDomainRow = Database["public"]["Tables"]["suppressed_domains"]["Row"];

export async function listProspects(opts: {
  status?: string | undefined;
  country?: string | undefined;
  search?: string | undefined;
  dueOnly?: boolean | undefined;
  endOfToday?: string | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
}): Promise<{ items: ProspectRow[]; totalCount: number }> {
  let query = supabaseAdmin
    .from("prospects")
    .select("*", { count: "exact" })
    .order("updated_at", { ascending: false });

  if (opts.status && opts.status !== "all") {
    query = query.eq("status", opts.status);
  }
  if (opts.country && opts.country !== "all") {
    query = query.eq("country", normalizeCountryCode(opts.country));
  }
  if (opts.dueOnly) {
    const cutoff = opts.endOfToday ?? new Date().toISOString();
    query = query
      .not("follow_up_at", "is", null)
      .lte("follow_up_at", cutoff)
      .not("status", "in", "(won,lost,unsubscribed,bounced)");
  }
  if (opts.search && opts.search.trim()) {
    const clean = opts.search
      .trim()
      .replace(/[,()%:*\\]/g, " ")
      .trim();
    if (clean) {
      const term = `%${clean}%`;
      query = query.or(
        `email.ilike.${term},first_name.ilike.${term},last_name.ilike.${term},company.ilike.${term},city.ilike.${term}`,
      );
    }
  }

  const limit = opts.limit ?? 50;
  const offset = opts.offset ?? 0;
  query = query.range(offset, offset + limit - 1);

  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  return { items: data ?? [], totalCount: count ?? 0 };
}

export async function getProspectDetail(id: string): Promise<{
  prospect: ProspectRow;
  activity: ProspectActivityRow[];
}> {
  const [{ data: prospect, error }, { data: activity }] = await Promise.all([
    supabaseAdmin.from("prospects").select("*").eq("id", id).maybeSingle(),
    supabaseAdmin
      .from("prospect_activity")
      .select("*")
      .eq("prospect_id", id)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (error || !prospect) throw new Error("Prospect introuvable.");
  return { prospect, activity: activity ?? [] };
}

export async function upsertProspect(
  input: {
    id?: string | undefined;
    email: string;
    firstName?: string | undefined;
    lastName?: string | undefined;
    company?: string | undefined;
    jobTitle?: string | undefined;
    website?: string | null | undefined;
    linkedinUrl?: string | null | undefined;
    instagramHandle?: string | null | undefined;
    phone?: string | null | undefined;
    country: string;
    city?: string | null | undefined;
    language?: "fr" | "en" | undefined;
    sector?: string | null | undefined;
    companySize?: string | null | undefined;
    source: string;
    legalBasis?: ProspectLegalBasis | undefined;
    tags?: string[] | undefined;
    status?: ProspectStatus | undefined;
    priority?: ProspectPriority | undefined;
    customFirstLine?: string | undefined;
    internalNotes?: string | null | undefined;
    preferredAccountId?: string | null | undefined;
    followUpAt?: string | null | undefined;
  },
  actorId: string,
): Promise<ProspectRow> {
  const email = input.email.trim().toLowerCase();
  const country = normalizeCountryCode(input.country);
  const nowIso = new Date().toISOString();

  if (input.id) {
    const { data: before } = await supabaseAdmin
      .from("prospects")
      .select("*")
      .eq("id", input.id)
      .maybeSingle();
    if (!before) throw new Error("Prospect introuvable.");

    const patch: Database["public"]["Tables"]["prospects"]["Update"] = {
      email,
      ...(input.firstName !== undefined ? { first_name: input.firstName.trim() } : {}),
      ...(input.lastName !== undefined ? { last_name: input.lastName.trim() } : {}),
      ...(input.company !== undefined ? { company: input.company.trim() } : {}),
      ...(input.jobTitle !== undefined ? { job_title: input.jobTitle.trim() } : {}),
      ...(input.website !== undefined ? { website: input.website?.trim() || null } : {}),
      ...(input.linkedinUrl !== undefined
        ? { linkedin_url: input.linkedinUrl?.trim() || null }
        : {}),
      ...(input.instagramHandle !== undefined
        ? { instagram_handle: input.instagramHandle?.trim() || null }
        : {}),
      ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
      country,
      ...(input.city !== undefined ? { city: input.city?.trim() || null } : {}),
      ...(input.language !== undefined ? { language: input.language } : {}),
      ...(input.sector !== undefined ? { sector: input.sector?.trim() || null } : {}),
      ...(input.companySize !== undefined
        ? { company_size: input.companySize?.trim() || null }
        : {}),
      source: input.source.trim(),
      ...(input.legalBasis !== undefined ? { legal_basis: input.legalBasis } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.customFirstLine !== undefined ? { custom_first_line: input.customFirstLine } : {}),
      ...(input.internalNotes !== undefined ? { internal_notes: input.internalNotes } : {}),
      ...(input.preferredAccountId !== undefined
        ? { preferred_account_id: input.preferredAccountId || null }
        : {}),
      ...(input.followUpAt !== undefined ? { follow_up_at: input.followUpAt } : {}),
      updated_at: nowIso,
    };

    const { data, error } = await supabaseAdmin
      .from("prospects")
      .update(patch)
      .eq("id", input.id)
      .select("*")
      .single();
    if (error?.code === "23505") throw new Error("Un prospect avec cet email existe déjà.");
    if (error || !data) throw new Error(error?.message || "Mise à jour impossible.");

    const events: Array<{ kind: ProspectActivityKind; body: string }> = [];
    if (input.status && input.status !== before.status) {
      const fromLabel =
        PROSPECT_STATUS_META[before.status as ProspectStatus]?.label ?? before.status;
      const toLabel = PROSPECT_STATUS_META[input.status]?.label ?? input.status;
      events.push({ kind: "status", body: `${fromLabel} → ${toLabel}` });
    }
    if (input.followUpAt !== undefined && input.followUpAt !== before.follow_up_at) {
      events.push({
        kind: "follow_up",
        body: input.followUpAt
          ? `Relance fixée au ${new Date(input.followUpAt).toLocaleDateString("fr-FR")}`
          : "Relance retirée",
      });
    }
    if (events.length > 0) {
      await supabaseAdmin.from("prospect_activity").insert(
        events.map((e) => ({
          prospect_id: data.id,
          kind: e.kind,
          body: e.body,
          actor_id: actorId,
        })),
      );
    }

    return data;
  }

  const { data, error } = await supabaseAdmin
    .from("prospects")
    .insert({
      email,
      first_name: input.firstName?.trim() ?? "",
      last_name: input.lastName?.trim() ?? "",
      company: input.company?.trim() ?? "",
      job_title: input.jobTitle?.trim() ?? "",
      website: input.website?.trim() || null,
      linkedin_url: input.linkedinUrl?.trim() || null,
      instagram_handle: input.instagramHandle?.trim() || null,
      phone: input.phone?.trim() || null,
      country,
      city: input.city?.trim() || null,
      language: input.language ?? "fr",
      sector: input.sector?.trim() || null,
      company_size: input.companySize?.trim() || null,
      source: input.source.trim(),
      legal_basis: input.legalBasis ?? "legitimate_interest",
      tags: input.tags ?? [],
      status: input.status ?? "new",
      priority: input.priority ?? "warm",
      custom_first_line: input.customFirstLine ?? "",
      internal_notes: input.internalNotes ?? null,
      preferred_account_id: input.preferredAccountId || null,
      follow_up_at: input.followUpAt ?? null,
      updated_at: nowIso,
    })
    .select("*")
    .single();

  if (error?.code === "23505") throw new Error("Un prospect avec cet email existe déjà.");
  if (error || !data) throw new Error(error?.message || "Création impossible.");

  await supabaseAdmin.from("prospect_activity").insert({
    prospect_id: data.id,
    kind: "system",
    body: `Prospect créé (source : ${data.source})`,
    actor_id: actorId,
  });

  return data;
}

/**
 * Deletes prospects for good. Enrollments, scheduled sends and the timeline go with them (ON DELETE
 * CASCADE), so nothing can be sent to a deleted prospect afterwards. Mail already synced stays in the
 * inbox, only unlinked. A prospect who unsubscribed or bounced keeps a suppression entry, so that
 * deleting it (then re-importing the same address) can never restart the mailing.
 */
export async function deleteProspects(
  ids: string[],
): Promise<{ deletedCount: number; emails: string[] }> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return { deletedCount: 0, emails: [] };

  const { data: rows, error: readErr } = await supabaseAdmin
    .from("prospects")
    .select("id, email, status")
    .in("id", unique);
  if (readErr) throw new Error(readErr.message);
  const found = rows ?? [];
  if (found.length === 0) return { deletedCount: 0, emails: [] };

  const nowIso = new Date().toISOString();
  const toKeepSuppressed = found.filter(
    (p) => p.status === "unsubscribed" || p.status === "bounced",
  );
  if (toKeepSuppressed.length > 0) {
    const { error: suppErr } = await supabaseAdmin.from("email_suppressions").upsert(
      toKeepSuppressed.map((p) => ({
        email: p.email.toLowerCase(),
        reason: (p.status === "bounced" ? "bounce" : "unsubscribe") as "bounce" | "unsubscribe",
        suppressed_at: nowIso,
      })),
      { onConflict: "email" },
    );
    // Never delete the only trace of an opt-out if it could not be kept elsewhere.
    if (suppErr) throw new Error(suppErr.message);
  }

  const foundIds = found.map((p) => p.id);
  const { data: deleted, error } = await supabaseAdmin
    .from("prospects")
    .delete()
    .in("id", foundIds)
    .select("id");
  if (error) throw new Error(error.message);

  return { deletedCount: deleted?.length ?? 0, emails: found.map((p) => p.email) };
}

export async function addProspectActivity(input: {
  prospectId: string;
  kind: ProspectActivityKind;
  body: string;
  actorId: string;
  meta?: Record<string, unknown>;
}): Promise<ProspectActivityRow> {
  const { data, error } = await supabaseAdmin
    .from("prospect_activity")
    .insert({
      prospect_id: input.prospectId,
      kind: input.kind,
      body: input.body.trim(),
      meta: (input.meta ?? {}) as Json,
      actor_id: input.actorId,
    })
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Impossible d'enregistrer l'activité.");

  if (
    input.kind === "call" ||
    input.kind === "email" ||
    input.kind === "whatsapp" ||
    input.kind === "meeting"
  ) {
    await supabaseAdmin
      .from("prospects")
      .update({ last_contacted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", input.prospectId);
  }
  return data;
}

// ─── CSV Preview & Import + Undo ────────────────────────────────────────────

export interface ProspectImportPreviewItem {
  lineNumber: number;
  email: string;
  company: string;
  country: string;
  source: string;
  status: "ready" | "duplicate_prospect" | "existing_client" | "suppressed" | "invalid";
  note: string | null;
}

export async function previewProspectCsvImport(rows: ParsedProspectRow[]): Promise<{
  items: ProspectImportPreviewItem[];
  readyCount: number;
  duplicateCount: number;
  clientCount: number;
  suppressedCount: number;
  invalidCount: number;
}> {
  const validEmails = [...new Set(rows.filter((r) => !r.error).map((r) => r.email.toLowerCase()))];

  const existingProspects = new Set<string>();
  const existingClients = new Set<string>();
  const suppressedEmails = new Set<string>();
  const suppressedDomains = new Set<string>();

  if (validEmails.length > 0) {
    const [
      { data: prospects },
      { data: buyers },
      { data: inquiries },
      { data: supps },
      { data: domains },
    ] = await Promise.all([
      supabaseAdmin.from("prospects").select("email").in("email", validEmails),
      supabaseAdmin.from("buyers").select("email").in("email", validEmails),
      supabaseAdmin.from("project_inquiries").select("email").in("email", validEmails),
      supabaseAdmin.from("email_suppressions").select("email").in("email", validEmails),
      supabaseAdmin.from("suppressed_domains").select("domain"),
    ]);

    for (const p of prospects ?? []) existingProspects.add(p.email.toLowerCase());
    for (const b of buyers ?? []) existingClients.add(b.email.toLowerCase());
    for (const i of inquiries ?? []) existingClients.add(i.email.toLowerCase());
    for (const s of supps ?? []) suppressedEmails.add(s.email.toLowerCase());
    for (const d of domains ?? []) suppressedDomains.add(d.domain.toLowerCase());
  }

  let readyCount = 0;
  let duplicateCount = 0;
  let clientCount = 0;
  let suppressedCount = 0;
  let invalidCount = 0;

  const seenInCsv = new Set<string>();
  const items: ProspectImportPreviewItem[] = rows.map((row) => {
    const email = row.email.toLowerCase();
    const domain = email.split("@")[1] ?? "";
    if (row.error) {
      invalidCount++;
      return {
        lineNumber: row.lineNumber,
        email,
        company: row.company,
        country: row.country,
        source: row.source,
        status: "invalid",
        note: row.error,
      };
    }
    if (seenInCsv.has(email) || existingProspects.has(email)) {
      duplicateCount++;
      return {
        lineNumber: row.lineNumber,
        email,
        company: row.company,
        country: row.country,
        source: row.source,
        status: "duplicate_prospect",
        note: seenInCsv.has(email)
          ? "Doublon dans ce fichier CSV"
          : "Déjà dans le fichier prospects",
      };
    }
    seenInCsv.add(email);

    if (suppressedEmails.has(email) || suppressedDomains.has(domain)) {
      suppressedCount++;
      return {
        lineNumber: row.lineNumber,
        email,
        company: row.company,
        country: row.country,
        source: row.source,
        status: "suppressed",
        note: "En liste de suppression ou domaine bloqué",
      };
    }
    if (existingClients.has(email)) {
      clientCount++;
      return {
        lineNumber: row.lineNumber,
        email,
        company: row.company,
        country: row.country,
        source: row.source,
        status: "existing_client",
        note: "Déjà client ou brief existant (sera exclu)",
      };
    }

    readyCount++;
    return {
      lineNumber: row.lineNumber,
      email,
      company: row.company,
      country: row.country,
      source: row.source,
      status: "ready",
      note: null,
    };
  });

  return { items, readyCount, duplicateCount, clientCount, suppressedCount, invalidCount };
}

export async function commitProspectCsvImport(input: {
  filename: string;
  rows: ParsedProspectRow[];
  actorId: string;
}): Promise<{ batchId: string; importedCount: number; skippedCount: number }> {
  const preview = await previewProspectCsvImport(input.rows);
  const readySet = new Set(
    preview.items.filter((i) => i.status === "ready").map((i) => i.lineNumber),
  );

  const { data: batch, error: batchErr } = await supabaseAdmin
    .from("import_batches")
    .insert({
      filename: input.filename.slice(0, 200),
      platform: "prospects_csv",
      row_count: input.rows.length,
      imported_count: 0,
      skipped_count: input.rows.length,
      created_by: input.actorId,
    })
    .select("id")
    .single();
  if (batchErr || !batch)
    throw new Error(batchErr?.message || "Impossible de créer le lot d'import.");

  const toInsert = input.rows
    .filter((r) => readySet.has(r.lineNumber))
    .map((r) => ({
      email: r.email.toLowerCase(),
      first_name: r.firstName,
      last_name: r.lastName,
      company: r.company,
      job_title: r.jobTitle,
      website: r.website || null,
      linkedin_url: r.linkedinUrl || null,
      instagram_handle: r.instagramHandle || null,
      phone: r.phone || null,
      country: r.country,
      city: r.city || null,
      language: r.language,
      sector: r.sector || null,
      company_size: r.companySize || null,
      source: r.source,
      legal_basis: r.legalBasis,
      tags: r.tags,
      custom_first_line: r.customFirstLine,
      import_batch_id: batch.id,
    }));

  let importedCount = 0;
  if (toInsert.length > 0) {
    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from("prospects")
      .insert(toInsert)
      .select("id");
    if (insertErr) throw new Error(insertErr.message);
    importedCount = inserted?.length ?? 0;
  }

  const skippedCount = input.rows.length - importedCount;
  await supabaseAdmin
    .from("import_batches")
    .update({ imported_count: importedCount, skipped_count: skippedCount })
    .eq("id", batch.id);

  return { batchId: batch.id, importedCount, skippedCount };
}

export async function listProspectImportBatches() {
  const { data, error } = await supabaseAdmin
    .from("import_batches")
    .select("*")
    .eq("platform", "prospects_csv")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function undoProspectImportBatch(batchId: string): Promise<{ deletedCount: number }> {
  const { data: deleted, error } = await supabaseAdmin
    .from("prospects")
    .delete()
    .eq("import_batch_id", batchId)
    .select("id");
  if (error) throw new Error(error.message);

  await supabaseAdmin
    .from("import_batches")
    .update({ undone_at: new Date().toISOString() })
    .eq("id", batchId);

  return { deletedCount: deleted?.length ?? 0 };
}

// ─── Country Rules & Suppressed Domains ─────────────────────────────────────

export async function listCountryRules(): Promise<CountryRuleRow[]> {
  const { data, error } = await supabaseAdmin
    .from("country_rules")
    .select("*")
    .order("country_name", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function upsertCountryRule(input: {
  countryCode: string;
  countryName: string;
  regime: "allowed" | "consent_required" | "forbidden";
  note: string;
}): Promise<CountryRuleRow> {
  const code = normalizeCountryCode(input.countryCode);
  const { data, error } = await supabaseAdmin
    .from("country_rules")
    .upsert(
      {
        country_code: code,
        country_name: input.countryName.trim(),
        regime: input.regime,
        note: input.note.trim(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "country_code" },
    )
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Impossible de sauvegarder la règle pays.");
  return data;
}

export async function listSuppressedDomains(): Promise<SuppressedDomainRow[]> {
  const { data, error } = await supabaseAdmin
    .from("suppressed_domains")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function addSuppressedDomain(domain: string, reason: string): Promise<void> {
  const clean =
    domain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^@/, "")
      .split("/")[0] || "";
  if (!clean || !clean.includes(".")) throw new Error("Nom de domaine invalide.");
  const { error } = await supabaseAdmin
    .from("suppressed_domains")
    .upsert({ domain: clean, reason: reason.trim() || "manual" }, { onConflict: "domain" });
  if (error) throw new Error(error.message);
}

export async function removeSuppressedDomain(domain: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from("suppressed_domains")
    .delete()
    .eq("domain", domain.toLowerCase());
  if (error) throw new Error(error.message);
}

// ─── Dashboard Todo Integration ─────────────────────────────────────────────

export interface ProspectTodoItem {
  id: string;
  name: string;
  company: string;
  email: string;
  status: string;
  follow_up_at: string;
  overdue: boolean;
}

export async function listDueProspectTodos(endOfTodayIso: string): Promise<{
  dueCount: number;
  items: ProspectTodoItem[];
}> {
  const { data, count } = await supabaseAdmin
    .from("prospects")
    .select("id, first_name, last_name, company, email, status, follow_up_at", { count: "exact" })
    .not("follow_up_at", "is", null)
    .lte("follow_up_at", endOfTodayIso)
    .not("status", "in", "(won,lost,unsubscribed,bounced)")
    .order("follow_up_at", { ascending: true })
    .limit(6);

  const startToday = new Date(endOfTodayIso);
  startToday.setHours(0, 0, 0, 0);
  const startTodayMs = startToday.getTime();

  const items: ProspectTodoItem[] = (data ?? []).map((p) => {
    const fullName = `${p.first_name} ${p.last_name}`.trim() || p.email;
    return {
      id: p.id,
      name: fullName,
      company: p.company,
      email: p.email,
      status: p.status,
      follow_up_at: p.follow_up_at ?? endOfTodayIso,
      overdue: p.follow_up_at ? new Date(p.follow_up_at).getTime() < startTodayMs : false,
    };
  });

  return { dueCount: count ?? items.length, items };
}
