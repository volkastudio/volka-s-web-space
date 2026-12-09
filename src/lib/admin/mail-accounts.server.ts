// Server-only multi-mailbox management, credential decryption, signatures, and templates.
// Never import statically from routes or *.functions.ts.
import { ImapFlow } from "imapflow";
import { createTransport } from "nodemailer";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  assertSafeMailServer,
  checkDomainDnsRecords,
  decryptMailSecret,
  encryptMailSecret,
  type DnsRecordStatus,
} from "@/lib/admin/mail-crypto.server";
import { effectiveDailyLimit } from "@/lib/outreach/rules";

export type MailAccountRow = Database["public"]["Tables"]["mail_accounts"]["Row"];
export type MailSignatureRow = Database["public"]["Tables"]["mail_signatures"]["Row"];
export type MailTemplateRow = Database["public"]["Tables"]["mail_templates"]["Row"];

export interface ResolvedMailAccount {
  id: string;
  email: string;
  displayName: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  username: string;
  password: string;
  usesEnvFallback: boolean;
  dailyLimit: number;
  warmupEnabled: boolean;
  warmupStartedAt: string | null;
  status: "active" | "paused" | "error";
  pauseReason: string | null;
  lastUid: number;
  lastSentUid: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  isDefault: boolean;
}

export interface MailAccountSummary {
  id: string;
  email: string;
  displayName: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  username: string;
  hasPassword: boolean;
  usesEnvFallback: boolean;
  dailyLimit: number;
  effectiveDailyLimit: number;
  sentToday: number;
  warmupEnabled: boolean;
  warmupStartedAt: string | null;
  status: "active" | "paused" | "error";
  pauseReason: string | null;
  lastUid: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  dnsStatus: DnsRecordStatus | null;
  isDefault: boolean;
  createdAt: string;
}

function parseEnvEmail(raw: string): { email: string; displayName: string } {
  const match = raw.match(/^(.+?)\s*<([^>]+)>$/);
  if (match?.[2]) {
    return {
      displayName: (match[1] ?? "").replace(/^"|"$/g, "").trim(),
      email: match[2].trim().toLowerCase(),
    };
  }
  return { displayName: "Volka Studio", email: raw.trim().toLowerCase() };
}

function resolveEnvPassword(username: string): string {
  const imapUser = (process.env["IMAP_USER"] || "").trim().toLowerCase();
  const smtpUser = (process.env["SMTP_USER"] || "").trim().toLowerCase();
  const target = username.trim().toLowerCase();
  if (target && (target === imapUser || target === smtpUser || !imapUser)) {
    return process.env["IMAP_PASS"] || process.env["SMTP_PASS"] || "";
  }
  return "";
}

function resolvePasswordForRow(row: MailAccountRow): string {
  if (row.password_encrypted) {
    return decryptMailSecret(row.password_encrypted);
  }
  if (row.uses_env_fallback) {
    return resolveEnvPassword(row.username);
  }
  return "";
}

function toResolved(row: MailAccountRow): ResolvedMailAccount {
  return {
    id: row.id,
    email: row.email.toLowerCase(),
    displayName: row.display_name,
    smtpHost: row.smtp_host,
    smtpPort: row.smtp_port,
    smtpSecure: row.smtp_secure,
    imapHost: row.imap_host,
    imapPort: row.imap_port,
    imapSecure: row.imap_secure,
    username: row.username,
    password: resolvePasswordForRow(row),
    usesEnvFallback: row.uses_env_fallback,
    dailyLimit: row.daily_limit,
    warmupEnabled: row.warmup_enabled,
    warmupStartedAt: row.warmup_started_at,
    status: row.status === "paused" || row.status === "error" ? row.status : "active",
    pauseReason: row.pause_reason,
    lastUid: row.last_uid,
    lastSentUid: row.last_sent_uid,
    lastSyncedAt: row.last_synced_at,
    lastError: row.last_error,
    isDefault: row.is_default,
  };
}

/**
 * Bootstraps the env-configured hello@ mailbox into `mail_accounts` on first run so
 * multi-account works immediately without breaking existing deployments.
 */
export async function ensureDefaultMailAccount(): Promise<void> {
  const { count } = await supabaseAdmin
    .from("mail_accounts")
    .select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) return;

  const envUser = (process.env["IMAP_USER"] || process.env["SMTP_USER"] || "").trim();
  if (!envUser) return;

  const fromParsed = process.env["MAIL_FROM"]
    ? parseEnvEmail(process.env["MAIL_FROM"])
    : { email: envUser.toLowerCase(), displayName: "Volka Studio" };

  const email = fromParsed.email || envUser.toLowerCase();
  await supabaseAdmin.from("mail_accounts").insert({
    email,
    display_name: fromParsed.displayName || "Volka Studio",
    smtp_host: process.env["SMTP_HOST"] || "smtp.hostinger.com",
    smtp_port: Number(process.env["SMTP_PORT"] || 465),
    smtp_secure: process.env["SMTP_SECURE"] !== "false",
    imap_host: process.env["IMAP_HOST"] || "imap.hostinger.com",
    imap_port: Number(process.env["IMAP_PORT"] || 993),
    imap_secure: process.env["IMAP_SECURE"] !== "false",
    username: envUser,
    uses_env_fallback: true,
    daily_limit: 20,
    warmup_enabled: false,
    status: "active",
    is_default: true,
  });
}

export async function listResolvedMailAccounts(): Promise<ResolvedMailAccount[]> {
  await ensureDefaultMailAccount();
  const { data, error } = await supabaseAdmin
    .from("mail_accounts")
    .select("*")
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map(toResolved);
}

export async function getResolvedMailAccount(
  accountId?: string | null,
): Promise<ResolvedMailAccount | null> {
  await ensureDefaultMailAccount();
  if (accountId) {
    const { data, error } = await supabaseAdmin
      .from("mail_accounts")
      .select("*")
      .eq("id", accountId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? toResolved(data) : null;
  }

  const { data, error } = await supabaseAdmin
    .from("mail_accounts")
    .select("*")
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toResolved(data) : null;
}

export async function listMailAccountSummaries(): Promise<MailAccountSummary[]> {
  await ensureDefaultMailAccount();
  const { data: rows, error } = await supabaseAdmin
    .from("mail_accounts")
    .select("*")
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);

  // Count outreach sends today per account
  const startOfDayIso = new Date();
  startOfDayIso.setUTCHours(0, 0, 0, 0);
  const { data: todaySends } = await supabaseAdmin
    .from("outreach_sends")
    .select("account_id")
    .eq("status", "sent")
    .gte("sent_at", startOfDayIso.toISOString());

  const sentTodayMap = new Map<string, number>();
  for (const s of todaySends ?? []) {
    if (s.account_id) {
      sentTodayMap.set(s.account_id, (sentTodayMap.get(s.account_id) ?? 0) + 1);
    }
  }

  return (rows ?? []).map((row) => {
    const resolvedPass = (() => {
      try {
        return resolvePasswordForRow(row);
      } catch {
        return "";
      }
    })();

    return {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      smtpHost: row.smtp_host,
      smtpPort: row.smtp_port,
      smtpSecure: row.smtp_secure,
      imapHost: row.imap_host,
      imapPort: row.imap_port,
      imapSecure: row.imap_secure,
      username: row.username,
      hasPassword: Boolean(row.password_encrypted || resolvedPass),
      usesEnvFallback: row.uses_env_fallback,
      dailyLimit: row.daily_limit,
      effectiveDailyLimit: effectiveDailyLimit({
        daily_limit: row.daily_limit,
        warmup_enabled: row.warmup_enabled,
        warmup_started_at: row.warmup_started_at,
      }),
      sentToday: sentTodayMap.get(row.id) ?? 0,
      warmupEnabled: row.warmup_enabled,
      warmupStartedAt: row.warmup_started_at,
      status: row.status === "paused" || row.status === "error" ? row.status : "active",
      pauseReason: row.pause_reason,
      lastUid: row.last_uid,
      lastSyncedAt: row.last_synced_at,
      lastError: row.last_error,
      dnsStatus:
        row.dns_status && Object.keys(row.dns_status as object).length > 0
          ? (row.dns_status as unknown as DnsRecordStatus)
          : null,
      isDefault: row.is_default,
      createdAt: row.created_at,
    };
  });
}

export async function upsertMailAccount(input: {
  id?: string | undefined;
  email: string;
  displayName: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  username: string;
  password?: string | undefined;
  clearPassword?: boolean | undefined;
  dailyLimit: number;
  warmupEnabled: boolean;
  status?: "active" | "paused" | undefined;
  isDefault?: boolean | undefined;
}): Promise<{ id: string }> {
  await assertSafeMailServer("smtp", input.smtpHost, input.smtpPort);
  await assertSafeMailServer("imap", input.imapHost, input.imapPort);

  const normalizedEmail = input.email.trim().toLowerCase();
  const nowIso = new Date().toISOString();

  if (input.isDefault) {
    await supabaseAdmin
      .from("mail_accounts")
      .update({ is_default: false })
      .neq("email", normalizedEmail);
  }

  let encryptedPassword: string | undefined;
  if (input.password && input.password.trim() !== "") {
    encryptedPassword = encryptMailSecret(input.password);
  }

  if (input.id) {
    // Activer l'échauffement sans date de départ le bloquerait à 5 envois/jour pour toujours :
    // on fixe la date de départ la première fois qu'il est activé.
    const { data: existing } = await supabaseAdmin
      .from("mail_accounts")
      .select("warmup_started_at")
      .eq("id", input.id)
      .maybeSingle();

    const patch: Database["public"]["Tables"]["mail_accounts"]["Update"] = {
      ...(input.warmupEnabled && !existing?.warmup_started_at ? { warmup_started_at: nowIso } : {}),
      email: normalizedEmail,
      display_name: input.displayName.trim(),
      smtp_host: input.smtpHost.trim().toLowerCase(),
      smtp_port: input.smtpPort,
      smtp_secure: input.smtpSecure,
      imap_host: input.imapHost.trim().toLowerCase(),
      imap_port: input.imapPort,
      imap_secure: input.imapSecure,
      username: input.username.trim(),
      daily_limit: input.dailyLimit,
      warmup_enabled: input.warmupEnabled,
      ...(input.status === "active"
        ? { status: "active", pause_reason: null }
        : input.status
          ? { status: input.status }
          : {}),
      ...(input.isDefault !== undefined ? { is_default: input.isDefault } : {}),
      updated_at: nowIso,
    };
    if (encryptedPassword !== undefined) {
      patch.password_encrypted = encryptedPassword;
      patch.uses_env_fallback = false;
      patch.last_error = null;
    } else if (input.clearPassword) {
      patch.password_encrypted = null;
    }

    const { error } = await supabaseAdmin.from("mail_accounts").update(patch).eq("id", input.id);
    if (error) throw new Error(error.message);
    return { id: input.id };
  }

  const { data, error } = await supabaseAdmin
    .from("mail_accounts")
    .insert({
      email: normalizedEmail,
      display_name: input.displayName.trim(),
      smtp_host: input.smtpHost.trim().toLowerCase(),
      smtp_port: input.smtpPort,
      smtp_secure: input.smtpSecure,
      imap_host: input.imapHost.trim().toLowerCase(),
      imap_port: input.imapPort,
      imap_secure: input.imapSecure,
      username: input.username.trim() || normalizedEmail,
      password_encrypted: encryptedPassword ?? null,
      uses_env_fallback:
        !encryptedPassword && Boolean(resolveEnvPassword(input.username || normalizedEmail)),
      daily_limit: input.dailyLimit,
      warmup_enabled: input.warmupEnabled,
      warmup_started_at: input.warmupEnabled ? nowIso : null,
      status: input.status ?? "active",
      is_default: Boolean(input.isDefault),
      updated_at: nowIso,
    })
    .select("id")
    .single();

  if (error || !data) throw new Error(error?.message || "Impossible de créer la boîte mail.");
  return { id: data.id };
}

export async function updateMailAccountPassword(
  accountId: string,
  password: string,
): Promise<void> {
  const encrypted = encryptMailSecret(password);
  const { error } = await supabaseAdmin
    .from("mail_accounts")
    .update({
      password_encrypted: encrypted,
      uses_env_fallback: false,
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", accountId);
  if (error) throw new Error(error.message);
}

export async function deleteMailAccount(accountId: string): Promise<void> {
  const { error } = await supabaseAdmin.from("mail_accounts").delete().eq("id", accountId);
  if (error) throw new Error(error.message);
}

export async function testMailAccountConnection(accountId: string): Promise<{
  ok: boolean;
  imapOk: boolean;
  smtpOk: boolean;
  unseenCount: number;
  dns: DnsRecordStatus;
  error?: string;
}> {
  const account = await getResolvedMailAccount(accountId);
  if (!account) throw new Error("Boîte mail introuvable.");

  await assertSafeMailServer("imap", account.imapHost, account.imapPort);
  await assertSafeMailServer("smtp", account.smtpHost, account.smtpPort);

  const dnsStatus = await checkDomainDnsRecords(account.email);

  if (!account.password) {
    const errMsg = "Aucun mot de passe configuré pour cette boîte.";
    await supabaseAdmin
      .from("mail_accounts")
      .update({
        last_error: errMsg,
        dns_status: dnsStatus as unknown as Json,
        updated_at: new Date().toISOString(),
      })
      .eq("id", accountId);
    return {
      ok: false,
      imapOk: false,
      smtpOk: false,
      unseenCount: 0,
      dns: dnsStatus,
      error: errMsg,
    };
  }

  let imapOk = false;
  let smtpOk = false;
  let unseenCount = 0;
  const errors: string[] = [];

  // 1. Test IMAP
  const client = new ImapFlow({
    host: account.imapHost,
    port: account.imapPort,
    secure: account.imapSecure,
    auth: { user: account.username, pass: account.password },
    logger: false,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  client.on("error", () => {});
  try {
    await client.connect();
    const status = await client.status("INBOX", { unseen: true });
    unseenCount = status.unseen ?? 0;
    imapOk = true;
  } catch (err) {
    errors.push(`IMAP: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    try {
      await client.logout();
    } catch {
      client.close();
    }
  }

  // 2. Test SMTP
  const transport = createTransport({
    host: account.smtpHost,
    port: account.smtpPort,
    secure: account.smtpSecure,
    auth: { user: account.username, pass: account.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  try {
    await transport.verify();
    smtpOk = true;
  } catch (err) {
    errors.push(`SMTP: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    transport.close();
  }

  const ok = imapOk && smtpOk;
  const combinedError = errors.join(" · ").slice(0, 300);

  await supabaseAdmin
    .from("mail_accounts")
    .update({
      last_error: ok ? null : combinedError,
      // Une pause (manuelle ou automatique pour rebonds) n'est jamais levée par un simple test.
      status: account.status === "paused" ? "paused" : ok ? "active" : "error",
      dns_status: dnsStatus as unknown as Json,
      updated_at: new Date().toISOString(),
    })
    .eq("id", accountId);

  return {
    ok,
    imapOk,
    smtpOk,
    unseenCount,
    dns: dnsStatus,
    ...(ok ? {} : { error: combinedError }),
  };
}

// ─── Signatures & Templates ─────────────────────────────────────────────────

export async function listMailSignatures(): Promise<MailSignatureRow[]> {
  const { data, error } = await supabaseAdmin
    .from("mail_signatures")
    .select("*")
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getDefaultSignatureForAccount(
  accountId: string | null,
): Promise<MailSignatureRow | null> {
  const all = await listMailSignatures();
  if (accountId) {
    const exact =
      all.find((s) => s.account_id === accountId && s.is_default) ??
      all.find((s) => s.account_id === accountId);
    if (exact) return exact;
  }
  return all.find((s) => !s.account_id && s.is_default) ?? all.find((s) => s.is_default) ?? null;
}

export async function upsertMailSignature(input: {
  id?: string | undefined;
  accountId?: string | null | undefined;
  name: string;
  htmlBody: string;
  textBody: string;
  isDefault: boolean;
}): Promise<{ id: string }> {
  const nowIso = new Date().toISOString();
  if (input.isDefault) {
    let q = supabaseAdmin.from("mail_signatures").update({ is_default: false });
    q = input.accountId ? q.eq("account_id", input.accountId) : q.is("account_id", null);
    await q;
  }

  if (input.id) {
    const { error } = await supabaseAdmin
      .from("mail_signatures")
      .update({
        account_id: input.accountId ?? null,
        name: input.name.trim(),
        html_body: input.htmlBody,
        text_body: input.textBody,
        is_default: input.isDefault,
        updated_at: nowIso,
      })
      .eq("id", input.id);
    if (error) throw new Error(error.message);
    return { id: input.id };
  }

  const { data, error } = await supabaseAdmin
    .from("mail_signatures")
    .insert({
      account_id: input.accountId ?? null,
      name: input.name.trim(),
      html_body: input.htmlBody,
      text_body: input.textBody,
      is_default: input.isDefault,
      updated_at: nowIso,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message || "Impossible de créer la signature.");
  return { id: data.id };
}

export async function deleteMailSignature(id: string): Promise<void> {
  const { error } = await supabaseAdmin.from("mail_signatures").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function listMailTemplates(): Promise<MailTemplateRow[]> {
  const { data, error } = await supabaseAdmin
    .from("mail_templates")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function upsertMailTemplate(input: {
  id?: string | undefined;
  name: string;
  category: "outreach" | "reply" | "proposal" | "follow_up";
  language: "fr" | "en";
  subject: string;
  htmlBody: string;
  textBody: string;
}): Promise<{ id: string }> {
  const nowIso = new Date().toISOString();
  if (input.id) {
    const { error } = await supabaseAdmin
      .from("mail_templates")
      .update({
        name: input.name.trim(),
        category: input.category,
        language: input.language,
        subject: input.subject,
        html_body: input.htmlBody,
        text_body: input.textBody,
        updated_at: nowIso,
      })
      .eq("id", input.id);
    if (error) throw new Error(error.message);
    return { id: input.id };
  }

  const { data, error } = await supabaseAdmin
    .from("mail_templates")
    .insert({
      name: input.name.trim(),
      category: input.category,
      language: input.language,
      subject: input.subject,
      html_body: input.htmlBody,
      text_body: input.textBody,
      updated_at: nowIso,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message || "Impossible de créer le modèle.");
  return { id: data.id };
}

export async function deleteMailTemplate(id: string): Promise<void> {
  const { error } = await supabaseAdmin.from("mail_templates").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
