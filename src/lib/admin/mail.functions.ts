import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  logAdminAction,
  requireMailAuth,
  requireMailForCampaignsAuth,
  requireMailSettingsAuth,
  requireOutreachAuth,
} from "@/integrations/supabase/admin-middleware";
import type { MailDetail, MailListItem } from "@/lib/admin/mail.server";
import type { MailAccountSummary } from "@/lib/admin/mail-accounts.server";
import { renderTemplateText } from "@/lib/outreach/rules";

export type LinkedBrief = {
  id: string;
  name: string;
  email: string;
  company: string | null;
  offer: string;
  budget_range: string;
  timeline: string;
  status: string;
  vision: string;
  created_at: string;
};

export type LinkedProspect = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  company: string;
  country: string;
  status: string;
  phone: string | null;
};

export type MailListEntry = MailListItem & {
  threadKey?: string;
  snippet?: string;
  kind?: string;
  direction?: string;
  brief: Pick<LinkedBrief, "id" | "name" | "status" | "offer"> | null;
  prospect: Pick<LinkedProspect, "id" | "first_name" | "last_name" | "company" | "status"> | null;
};

export type MailListResult =
  | {
      ok: true;
      mailbox: string;
      source: "synced" | "live";
      accounts: MailAccountSummary[];
      items: MailListEntry[];
      total: number;
      page: number;
      pageSize: number;
    }
  | { ok: false; configured: boolean; error: string; accounts: MailAccountSummary[] };

const BRIEF_COLUMNS = "id,name,email,company,offer,budget_range,timeline,status,vision,created_at";

const safeEmail = (value: string) => value.replace(/[,()%:*\\"]/g, "").trim();

async function findBriefsByEmail(emails: string[]): Promise<Map<string, LinkedBrief[]>> {
  const unique = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))].slice(
    0,
    60,
  );
  const byEmail = new Map<string, LinkedBrief[]>();
  if (unique.length === 0) return byEmail;

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const filter = unique
    .map(safeEmail)
    .filter(Boolean)
    .map((e) => `email.ilike.${e}`)
    .join(",");
  if (!filter) return byEmail;

  const { data, error } = await supabaseAdmin
    .from("project_inquiries")
    .select(BRIEF_COLUMNS)
    .or(filter)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) return byEmail;

  const wanted = new Set(unique);
  for (const row of (data ?? []) as LinkedBrief[]) {
    const key = row.email.trim().toLowerCase();
    if (!wanted.has(key)) continue;
    byEmail.set(key, [...(byEmail.get(key) ?? []), row]);
  }
  return byEmail;
}

async function findProspectsByEmail(emails: string[]): Promise<Map<string, LinkedProspect>> {
  const unique = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))].slice(
    0,
    60,
  );
  const byEmail = new Map<string, LinkedProspect>();
  if (unique.length === 0) return byEmail;

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("prospects")
    .select("id,email,first_name,last_name,company,country,status,phone")
    .in("email", unique);

  for (const row of (data ?? []) as LinkedProspect[]) {
    byEmail.set(row.email.toLowerCase(), row);
  }
  return byEmail;
}

// ─── Unified Inbox List ─────────────────────────────────────────────────────

export const listMailInbox = createServerFn({ method: "GET" })
  .middleware([requireMailAuth])
  .validator(
    (data?: {
      accountId?: string;
      folder?: "all" | "inbound" | "outbound";
      page?: number;
      search?: string;
      unreadOnly?: boolean;
      groupedByThread?: boolean;
    }) =>
      z
        .object({
          accountId: z.string().optional(),
          folder: z.enum(["all", "inbound", "outbound"]).default("inbound"),
          page: z.number().int().min(1).max(500).default(1),
          search: z.string().max(120).default(""),
          unreadOnly: z.boolean().default(false),
          groupedByThread: z.boolean().default(false),
        })
        .parse(data ?? {}),
  )
  .handler(async ({ data }): Promise<MailListResult> => {
    const [mail, accMod, { supabaseAdmin }] = await Promise.all([
      import("@/lib/admin/mail.server"),
      import("@/lib/admin/mail-accounts.server"),
      import("@/integrations/supabase/client.server"),
    ]);

    const accounts = await accMod.listMailAccountSummaries().catch(() => []);
    const accountEmailById = new Map(accounts.map((a) => [a.id, a.email]));
    const pageSize = 25;

    // Check if we have synced headers in mail_messages
    const { count: syncedTotal } = await supabaseAdmin
      .from("mail_messages")
      .select("id", { count: "exact", head: true });

    if ((syncedTotal ?? 0) > 0) {
      let query = supabaseAdmin
        .from("mail_messages")
        .select("*", { count: "exact" })
        .order("sent_at", { ascending: false, nullsFirst: false });

      if (data.accountId && data.accountId !== "all") {
        query = query.eq("account_id", data.accountId);
      }
      if (data.folder === "inbound") {
        query = query.eq("direction", "inbound");
      } else if (data.folder === "outbound") {
        query = query.eq("direction", "outbound");
      }
      if (data.unreadOnly) {
        query = query.eq("seen", false);
      }
      if (data.search.trim()) {
        const clean = data.search
          .trim()
          .replace(/[,()%:*\\]/g, " ")
          .trim();
        if (clean) {
          const term = `%${clean}%`;
          query = query.or(
            `from_name.ilike.${term},from_address.ilike.${term},contact_address.ilike.${term},subject.ilike.${term},snippet.ilike.${term}`,
          );
        }
      }

      const offset = (data.page - 1) * pageSize;
      const fetchLimit = data.groupedByThread ? pageSize * 3 : pageSize;
      query = query.range(offset, offset + fetchLimit - 1);

      const { data: rows, count, error } = await query;
      if (!error && rows) {
        let filteredRows = rows;
        if (data.groupedByThread) {
          const seenThreads = new Set<string>();
          filteredRows = rows
            .filter((r) => {
              const key = r.thread_key || r.id;
              if (seenThreads.has(key)) return false;
              seenThreads.add(key);
              return true;
            })
            .slice(0, pageSize);
        }

        const contacts = filteredRows.map((r) => r.contact_address.toLowerCase()).filter(Boolean);
        const [briefs, prospects] = await Promise.all([
          findBriefsByEmail(contacts),
          findProspectsByEmail(contacts),
        ]);

        const entries: MailListEntry[] = filteredRows.map((r) => {
          const contactAddr = r.contact_address.toLowerCase();
          const bMatch = briefs.get(contactAddr)?.[0];
          const pMatch = prospects.get(contactAddr);
          return {
            uid: r.uid,
            accountId: r.account_id,
            accountEmail: accountEmailById.get(r.account_id) ?? "",
            folder: r.folder,
            subject: r.subject,
            from: { name: r.from_name, address: r.from_address },
            contact: { name: r.direction === "inbound" ? r.from_name : "", address: contactAddr },
            date: r.sent_at,
            seen: r.seen,
            flagged: r.flagged,
            threadKey: r.thread_key,
            snippet: r.snippet,
            kind: r.kind,
            direction: r.direction,
            brief: bMatch
              ? { id: bMatch.id, name: bMatch.name, status: bMatch.status, offer: bMatch.offer }
              : null,
            prospect: pMatch
              ? {
                  id: pMatch.id,
                  first_name: pMatch.first_name,
                  last_name: pMatch.last_name,
                  company: pMatch.company,
                  status: pMatch.status,
                }
              : null,
          };
        });

        const selectedAccountEmail =
          data.accountId && data.accountId !== "all"
            ? (accountEmailById.get(data.accountId) ?? "")
            : `${accounts.length} boîte${accounts.length > 1 ? "s" : ""}`;

        return {
          ok: true,
          mailbox: selectedAccountEmail,
          source: "synced",
          accounts,
          items: entries,
          total: count ?? entries.length,
          page: data.page,
          pageSize,
        };
      }
    }

    // Fallback to live IMAP on selected or default account
    const targetAccountId = data.accountId && data.accountId !== "all" ? data.accountId : null;
    if (!(await mail.isMailboxConfigured(targetAccountId))) {
      return {
        ok: false,
        configured: false,
        error: "La messagerie n'est pas encore connectée.",
        accounts,
      };
    }

    try {
      const { items, total, mailbox } = await mail.listInbox({
        accountId: targetAccountId,
        page: data.page,
        pageSize,
        search: data.search.trim(),
        unreadOnly: data.unreadOnly,
      });

      const contacts = items.map((i) => i.contact.address);
      const [briefs, prospects] = await Promise.all([
        findBriefsByEmail(contacts),
        findProspectsByEmail(contacts),
      ]);

      const entries: MailListEntry[] = items.map((item) => {
        const bMatch = briefs.get(item.contact.address)?.[0];
        const pMatch = prospects.get(item.contact.address);
        return {
          ...item,
          brief: bMatch
            ? { id: bMatch.id, name: bMatch.name, status: bMatch.status, offer: bMatch.offer }
            : null,
          prospect: pMatch
            ? {
                id: pMatch.id,
                first_name: pMatch.first_name,
                last_name: pMatch.last_name,
                company: pMatch.company,
                status: pMatch.status,
              }
            : null,
        };
      });

      return {
        ok: true,
        mailbox,
        source: "live",
        accounts,
        items: entries,
        total,
        page: data.page,
        pageSize,
      };
    } catch (error) {
      console.error("[listMailInbox]", error instanceof Error ? error.message : error);
      return { ok: false, configured: true, error: mail.describeMailError(error), accounts };
    }
  });

export const syncMailInboxNow = createServerFn({ method: "POST" })
  .middleware([requireMailAuth])
  .validator((data?: { accountId?: string }) =>
    z.object({ accountId: z.string().uuid().optional() }).parse(data ?? {}),
  )
  .handler(async ({ data }) => {
    const { syncAllMailAccounts } = await import("@/lib/admin/mail-sync.server");
    return syncAllMailAccounts(data.accountId ? { accountId: data.accountId } : undefined);
  });

export const getMailUnreadCount = createServerFn({ method: "GET" })
  .middleware([requireMailAuth])
  .handler(async (): Promise<{ configured: boolean; unread: number }> => {
    const mail = await import("@/lib/admin/mail.server");
    if (!(await mail.isMailboxConfigured())) return { configured: false, unread: 0 };
    try {
      return { configured: true, unread: await mail.countUnread() };
    } catch (error) {
      console.warn("[getMailUnreadCount]", error instanceof Error ? error.message : error);
      return { configured: true, unread: 0 };
    }
  });

// ─── One message + brief + prospect + thread notes ──────────────────────────

export type ThreadNoteItem = {
  id: string;
  body: string;
  created_at: string;
};

export type MailMessageResult =
  | {
      ok: true;
      message: MailDetail;
      briefs: LinkedBrief[];
      prospect: LinkedProspect | null;
      mailbox: string;
      threadKey: string;
      notes: ThreadNoteItem[];
    }
  | { ok: false; error: string };

export const getMailMessage = createServerFn({ method: "GET" })
  .middleware([requireMailAuth])
  .validator((data: { uid: number; accountId?: string | null; folder?: string }) =>
    z
      .object({
        uid: z.number().int().min(1),
        accountId: z.string().nullable().optional(),
        folder: z.string().max(120).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }): Promise<MailMessageResult> => {
    const [mail, { supabaseAdmin }, { computeThreadKey }] = await Promise.all([
      import("@/lib/admin/mail.server"),
      import("@/integrations/supabase/client.server"),
      import("@/lib/outreach/rules"),
    ]);
    if (!(await mail.isMailboxConfigured(data.accountId))) {
      return { ok: false, error: "La messagerie n'est pas encore connectée." };
    }

    try {
      const folder = data.folder || "INBOX";
      const message = await mail.readMessage(data.uid, true, data.accountId, folder);
      if (!message)
        return { ok: false, error: "Ce message n'existe plus dans la boîte de réception." };

      if (data.accountId) {
        await supabaseAdmin
          .from("mail_messages")
          .update({ seen: true })
          .eq("account_id", data.accountId)
          .eq("folder", folder)
          .eq("uid", data.uid);
      }

      const candidates = [
        message.contact.address,
        message.from.address,
        message.replyTo?.address ?? "",
        ...message.to.map((t) => t.address),
      ].filter(Boolean);

      const [byEmail, prospectsMap] = await Promise.all([
        findBriefsByEmail(candidates),
        findProspectsByEmail(candidates),
      ]);

      const seen = new Set<string>();
      const briefs: LinkedBrief[] = [];
      let prospect: LinkedProspect | null = null;
      for (const address of candidates) {
        const lower = address.toLowerCase();
        if (!prospect && prospectsMap.has(lower)) {
          prospect = prospectsMap.get(lower) ?? null;
        }
        for (const brief of byEmail.get(lower) ?? []) {
          if (seen.has(brief.id)) continue;
          seen.add(brief.id);
          briefs.push(brief);
        }
      }

      const threadKey = computeThreadKey({
        messageId: message.messageId,
        inReplyTo: message.inReplyTo,
        references: message.references,
        subject: message.subject,
        contactAddress: message.contact.address,
      });

      const { data: noteRows } = await supabaseAdmin
        .from("mail_thread_notes")
        .select("id, body, created_at")
        .eq("thread_key", threadKey)
        .order("created_at", { ascending: false })
        .limit(50);

      return {
        ok: true,
        message,
        briefs,
        prospect,
        mailbox: message.accountEmail,
        threadKey,
        notes: (noteRows ?? []) as ThreadNoteItem[],
      };
    } catch (error) {
      console.error("[getMailMessage]", error instanceof Error ? error.message : error);
      return { ok: false, error: mail.describeMailError(error) };
    }
  });

export const setMailSeen = createServerFn({ method: "POST" })
  .middleware([requireMailAuth])
  .validator((data: { uid: number; seen: boolean; accountId?: string | null; folder?: string }) =>
    z
      .object({
        uid: z.number().int().min(1),
        seen: z.boolean(),
        accountId: z.string().nullable().optional(),
        folder: z.string().max(120).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }): Promise<{ ok: boolean; error?: string }> => {
    const [mail, { supabaseAdmin }] = await Promise.all([
      import("@/lib/admin/mail.server"),
      import("@/integrations/supabase/client.server"),
    ]);
    try {
      const folder = data.folder || "INBOX";
      await mail.setSeen(data.uid, data.seen, data.accountId, folder);
      if (data.accountId) {
        await supabaseAdmin
          .from("mail_messages")
          .update({ seen: data.seen })
          .eq("account_id", data.accountId)
          .eq("folder", folder)
          .eq("uid", data.uid);
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mail.describeMailError(error) };
    }
  });

export const addMailThreadNote = createServerFn({ method: "POST" })
  .middleware([requireMailAuth])
  .validator((data: { threadKey: string; contactEmail?: string; body: string }) =>
    z
      .object({
        threadKey: z.string().min(1).max(400),
        contactEmail: z.string().max(254).optional(),
        body: z.string().trim().min(1).max(5000),
      })
      .parse(data),
  )
  .handler(async ({ data, context }): Promise<ThreadNoteItem> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: inserted, error } = await supabaseAdmin
      .from("mail_thread_notes")
      .insert({
        thread_key: data.threadKey,
        contact_email: data.contactEmail?.toLowerCase() ?? null,
        body: data.body,
        actor_id: context.userId,
      })
      .select("id, body, created_at")
      .single();
    if (error || !inserted) throw new Error(error?.message || "Impossible d'ajouter la note.");
    return inserted as ThreadNoteItem;
  });

// ─── Reply (with account selection & signature) ─────────────────────────────

export const replyToMail = createServerFn({ method: "POST" })
  .middleware([requireMailAuth])
  .validator(
    (data: {
      accountId?: string | null;
      to: string;
      subject: string;
      text: string;
      includeSignature?: boolean;
      inReplyTo?: string | null;
      references?: string[];
      inquiryId?: string | null;
      prospectId?: string | null;
    }) =>
      z
        .object({
          accountId: z.string().nullable().optional(),
          to: z.string().email().max(254),
          subject: z.string().min(1).max(300),
          text: z.string().min(1).max(20_000),
          includeSignature: z.boolean().default(true),
          inReplyTo: z.string().max(998).nullish(),
          references: z.array(z.string().max(998)).max(50).default([]),
          inquiryId: z.string().uuid().nullish(),
          prospectId: z.string().uuid().nullish(),
        })
        .parse(data),
  )
  .handler(
    async ({ data, context }): Promise<{ ok: boolean; savedToSent?: boolean; error?: string }> => {
      const [mail, accMod, { supabaseAdmin }] = await Promise.all([
        import("@/lib/admin/mail.server"),
        import("@/lib/admin/mail-accounts.server"),
        import("@/integrations/supabase/client.server"),
      ]);

      if (!(await mail.isMailboxConfigured(data.accountId))) {
        return { ok: false, error: "La messagerie n'est pas encore connectée." };
      }

      try {
        let textBody = data.text;
        let htmlBody: string | null = null;
        if (data.includeSignature) {
          const sig = await accMod.getDefaultSignatureForAccount(data.accountId ?? null);
          if (sig) {
            if (sig.text_body.trim()) {
              textBody = `${textBody.trim()}\n\n--\n${sig.text_body.trim()}`;
            }
            if (sig.html_body.trim()) {
              const escapedText = data.text
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/\n/g, "<br>");
              htmlBody = `<div style="font-family:system-ui,-apple-system,sans-serif;font-size:14px;line-height:1.55;">${escapedText}<br><br>${sig.html_body}</div>`;
            }
          }
        }

        const { savedToSent, fromEmail } = await mail.sendReply({
          accountId: data.accountId,
          to: data.to,
          subject: data.subject,
          text: textBody,
          html: htmlBody,
          inReplyTo: data.inReplyTo ?? null,
          references: data.references,
        });

        if (data.inquiryId) {
          await supabaseAdmin
            .from("project_inquiries")
            .update({ status: "replied", last_contacted_at: new Date().toISOString() })
            .eq("id", data.inquiryId)
            .in("status", ["new", "read"]);
        }

        if (data.prospectId) {
          await supabaseAdmin.from("prospect_activity").insert({
            prospect_id: data.prospectId,
            kind: "email",
            body: `Réponse envoyée depuis ${fromEmail} : ${data.subject}`,
            actor_id: context.userId,
          });
          await supabaseAdmin
            .from("prospects")
            .update({
              last_contacted_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq("id", data.prospectId);
        }

        await logAdminAction({
          actorId: context.userId,
          action: "mail.reply",
          entity: "mail",
          entityId: data.inquiryId ?? data.prospectId ?? null,
          diff: { from: fromEmail, to: data.to, subject: data.subject },
        });

        return { ok: true, savedToSent };
      } catch (error) {
        console.error("[replyToMail]", error instanceof Error ? error.message : error);
        return { ok: false, error: "L'envoi a échoué. Vérifiez les réglages SMTP puis réessayez." };
      }
    },
  );

export const createProspectFromMail = createServerFn({ method: "POST" })
  .middleware([requireOutreachAuth])
  .validator((data: { email: string; name?: string; country: string; accountId?: string | null }) =>
    z
      .object({
        email: z.string().trim().email().max(254),
        name: z.string().max(160).optional(),
        country: z.string().min(2).max(40),
        accountId: z.string().uuid().nullable().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const mod = await import("@/lib/outreach/prospects.server");
    const parts = (data.name ?? "").trim().split(/\s+/);
    const firstName = parts[0] ?? "";
    const lastName = parts.slice(1).join(" ");
    const row = await mod.upsertProspect(
      {
        email: data.email,
        firstName,
        lastName,
        country: data.country,
        source: "inbox_manual",
        preferredAccountId: data.accountId ?? null,
      },
      context.userId,
    );
    await logAdminAction({
      actorId: context.userId,
      action: "prospect.create_from_mail",
      entity: "prospects",
      entityId: row.id,
      diff: { email: row.email },
    });
    return row;
  });

// ─── Mail Accounts & Passwords (Owner only — Integrations & Mail Settings) ─

export const listAdminMailAccounts = createServerFn({ method: "GET" })
  .middleware([requireMailForCampaignsAuth])
  .handler(async () => {
    const accMod = await import("@/lib/admin/mail-accounts.server");
    return accMod.listMailAccountSummaries();
  });

export const saveAdminMailAccount = createServerFn({ method: "POST" })
  .middleware([requireMailSettingsAuth])
  .validator(
    (data: {
      id?: string;
      email: string;
      displayName: string;
      smtpHost: string;
      smtpPort: number;
      smtpSecure: boolean;
      imapHost: string;
      imapPort: number;
      imapSecure: boolean;
      username: string;
      password?: string;
      clearPassword?: boolean;
      dailyLimit: number;
      warmupEnabled: boolean;
      status?: "active" | "paused";
      isDefault?: boolean;
    }) =>
      z
        .object({
          id: z.string().uuid().optional(),
          email: z.string().trim().email().max(254),
          displayName: z.string().max(120),
          smtpHost: z.string().trim().min(3).max(253),
          smtpPort: z
            .number()
            .int()
            .refine((p) => p === 465 || p === 587),
          smtpSecure: z.boolean(),
          imapHost: z.string().trim().min(3).max(253),
          imapPort: z
            .number()
            .int()
            .refine((p) => p === 993),
          imapSecure: z.boolean(),
          username: z.string().trim().min(1).max(254),
          password: z.string().max(500).optional(),
          clearPassword: z.boolean().optional(),
          dailyLimit: z.number().int().min(1).max(200),
          warmupEnabled: z.boolean(),
          status: z.enum(["active", "paused"]).optional(),
          isDefault: z.boolean().optional(),
        })
        .parse(data),
  )
  .handler(async ({ data, context }) => {
    const accMod = await import("@/lib/admin/mail-accounts.server");
    const res = await accMod.upsertMailAccount(data);
    await logAdminAction({
      actorId: context.userId,
      action: data.id ? "mail_account.update" : "mail_account.create",
      entity: "mail_accounts",
      entityId: res.id,
      diff: {
        email: data.email,
        smtpHost: data.smtpHost,
        imapHost: data.imapHost,
        passwordUpdated: Boolean(data.password && data.password.trim()),
      },
    });
    return res;
  });

export const updateAdminMailPassword = createServerFn({ method: "POST" })
  .middleware([requireMailSettingsAuth])
  .validator((data: { accountId: string; password: string }) =>
    z
      .object({
        accountId: z.string().uuid(),
        password: z.string().min(1).max(500),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const accMod = await import("@/lib/admin/mail-accounts.server");
    await accMod.updateMailAccountPassword(data.accountId, data.password);
    await logAdminAction({
      actorId: context.userId,
      action: "mail_account.password_rotate",
      entity: "mail_accounts",
      entityId: data.accountId,
      diff: { passwordUpdated: true },
    });
    return { ok: true };
  });

export const deleteAdminMailAccount = createServerFn({ method: "POST" })
  .middleware([requireMailSettingsAuth])
  .validator((data: { accountId: string }) =>
    z.object({ accountId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const accMod = await import("@/lib/admin/mail-accounts.server");
    await accMod.deleteMailAccount(data.accountId);
    await logAdminAction({
      actorId: context.userId,
      action: "mail_account.delete",
      entity: "mail_accounts",
      entityId: data.accountId,
    });
    return { ok: true };
  });

export const testAdminMailConnection = createServerFn({ method: "POST" })
  .middleware([requireMailSettingsAuth])
  .validator((data: { accountId: string }) =>
    z.object({ accountId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data }) => {
    const accMod = await import("@/lib/admin/mail-accounts.server");
    return accMod.testMailAccountConnection(data.accountId);
  });

// ─── Signatures & Templates ─────────────────────────────────────────────────

export const listAdminMailSignatures = createServerFn({ method: "GET" })
  .middleware([requireMailForCampaignsAuth])
  .handler(async () => {
    const accMod = await import("@/lib/admin/mail-accounts.server");
    return accMod.listMailSignatures();
  });

export const saveAdminMailSignature = createServerFn({ method: "POST" })
  .middleware([requireMailSettingsAuth])
  .validator(
    (data: {
      id?: string;
      accountId?: string | null;
      name: string;
      htmlBody: string;
      textBody: string;
      isDefault: boolean;
    }) =>
      z
        .object({
          id: z.string().uuid().optional(),
          accountId: z.string().uuid().nullable().optional(),
          name: z.string().trim().min(1).max(120),
          htmlBody: z.string().max(20_000),
          textBody: z.string().max(10_000),
          isDefault: z.boolean(),
        })
        .parse(data),
  )
  .handler(async ({ data, context }) => {
    const accMod = await import("@/lib/admin/mail-accounts.server");
    const res = await accMod.upsertMailSignature(data);
    await logAdminAction({
      actorId: context.userId,
      action: data.id ? "mail_signature.update" : "mail_signature.create",
      entity: "mail_signatures",
      entityId: res.id,
      diff: { name: data.name },
    });
    return res;
  });

export const deleteAdminMailSignature = createServerFn({ method: "POST" })
  .middleware([requireMailSettingsAuth])
  .validator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const accMod = await import("@/lib/admin/mail-accounts.server");
    await accMod.deleteMailSignature(data.id);
    await logAdminAction({
      actorId: context.userId,
      action: "mail_signature.delete",
      entity: "mail_signatures",
      entityId: data.id,
    });
    return { ok: true };
  });

export const listAdminMailTemplates = createServerFn({ method: "GET" })
  .middleware([requireMailForCampaignsAuth])
  .handler(async () => {
    const accMod = await import("@/lib/admin/mail-accounts.server");
    return accMod.listMailTemplates();
  });

export const saveAdminMailTemplate = createServerFn({ method: "POST" })
  .middleware([requireMailSettingsAuth])
  .validator(
    (data: {
      id?: string;
      name: string;
      category: "outreach" | "reply" | "proposal" | "follow_up";
      language: "fr" | "en";
      subject: string;
      htmlBody: string;
      textBody: string;
    }) =>
      z
        .object({
          id: z.string().uuid().optional(),
          name: z.string().trim().min(1).max(160),
          category: z.enum(["outreach", "reply", "proposal", "follow_up"]),
          language: z.enum(["fr", "en"]),
          subject: z.string().max(300),
          htmlBody: z.string().max(50_000),
          textBody: z.string().max(20_000),
        })
        .parse(data),
  )
  .handler(async ({ data, context }) => {
    const accMod = await import("@/lib/admin/mail-accounts.server");
    const res = await accMod.upsertMailTemplate(data);
    await logAdminAction({
      actorId: context.userId,
      action: data.id ? "mail_template.update" : "mail_template.create",
      entity: "mail_templates",
      entityId: res.id,
      diff: { name: data.name, category: data.category },
    });
    return res;
  });

export const deleteAdminMailTemplate = createServerFn({ method: "POST" })
  .middleware([requireMailSettingsAuth])
  .validator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const accMod = await import("@/lib/admin/mail-accounts.server");
    await accMod.deleteMailTemplate(data.id);
    await logAdminAction({
      actorId: context.userId,
      action: "mail_template.delete",
      entity: "mail_templates",
      entityId: data.id,
    });
    return { ok: true };
  });

export const sendTestMailTemplate = createServerFn({ method: "POST" })
  .middleware([requireMailSettingsAuth])
  .validator(
    (data: {
      accountId?: string | null;
      recipientEmail: string;
      subject: string;
      textBody: string;
      htmlBody?: string;
    }) =>
      z
        .object({
          accountId: z.string().uuid().nullable().optional(),
          recipientEmail: z.string().trim().email().max(254),
          subject: z.string().min(1).max(300),
          textBody: z.string().max(20_000),
          htmlBody: z.string().max(50_000).optional(),
        })
        .parse(data),
  )
  .handler(async ({ data }) => {
    const mail = await import("@/lib/admin/mail.server");
    const sampleCtx = {
      first_name: "Camille",
      last_name: "Laurent",
      company: "Atelier Exemple",
      job_title: "Fondatrice",
      city: "Lyon",
      country: "FR",
      custom_first_line: "J'ai vu votre dernière réalisation à Lyon.",
      site_url: process.env["SITE_URL"] || "https://volkastudio.com",
    };

    const renderedSubject = `[TEST] ${renderTemplateText(data.subject, sampleCtx)}`;
    const renderedText = renderTemplateText(data.textBody || "Test modèle Volka Studio", sampleCtx);
    const renderedHtml = data.htmlBody?.trim()
      ? renderTemplateText(data.htmlBody, sampleCtx)
      : null;

    await mail.sendAccountEmail({
      accountId: data.accountId,
      to: data.recipientEmail,
      subject: renderedSubject,
      text: renderedText,
      html: renderedHtml,
      saveToSent: false,
    });

    return { ok: true };
  });
