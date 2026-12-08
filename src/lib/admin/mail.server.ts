// Server-only IMAP/SMTP reader & sender supporting multiple studio mailboxes.
// Never import this from a route or a *.functions.ts file: load via `await import(...)` inside handlers.
import { ImapFlow } from "imapflow";
import MailComposer from "nodemailer/lib/mail-composer";
import { createTransport } from "nodemailer";
import { simpleParser } from "mailparser";

import {
  getResolvedMailAccount,
  listResolvedMailAccounts,
  type ResolvedMailAccount,
} from "@/lib/admin/mail-accounts.server";
import { assertSafeMailServer } from "@/lib/admin/mail-crypto.server";

export type MailAddress = { name: string; address: string };

export type MailListItem = {
  uid: number;
  accountId: string | null;
  accountEmail: string;
  folder: string;
  subject: string;
  from: MailAddress;
  contact: MailAddress;
  date: string | null;
  seen: boolean;
  flagged: boolean;
};

export type MailAttachment = { filename: string; contentType: string; size: number };

export type MailDetail = {
  uid: number;
  accountId: string | null;
  accountEmail: string;
  folder: string;
  subject: string;
  from: MailAddress;
  contact: MailAddress;
  to: MailAddress[];
  cc: MailAddress[];
  replyTo: MailAddress | null;
  date: string | null;
  messageId: string | null;
  inReplyTo: string | null;
  references: string[];
  /** HTML body with inline (cid:) images already embedded. Render it in a sandboxed frame only. */
  html: string | null;
  text: string;
  attachments: MailAttachment[];
};

const MAX_MESSAGE_BYTES = 15 * 1024 * 1024;
const MAX_INLINE_IMAGE_BYTES = 400 * 1024;

function envFallbackAccount(): ResolvedMailAccount | null {
  const user = (process.env["IMAP_USER"] || process.env["SMTP_USER"] || "").trim();
  const pass = process.env["IMAP_PASS"] || process.env["SMTP_PASS"] || "";
  if (!user || !pass) return null;
  const fromRaw = process.env["MAIL_FROM"] || user;
  const match = fromRaw.match(/^(.+?)\s*<([^>]+)>$/);
  const displayName = match?.[1] ? match[1].replace(/^"|"$/g, "").trim() : "Volka Studio";
  const email = (match?.[2] ?? user).trim().toLowerCase();
  return {
    id: "",
    email,
    displayName,
    smtpHost: process.env["SMTP_HOST"] || "smtp.hostinger.com",
    smtpPort: Number(process.env["SMTP_PORT"] || 465),
    smtpSecure: process.env["SMTP_SECURE"] !== "false",
    imapHost: process.env["IMAP_HOST"] || "imap.hostinger.com",
    imapPort: Number(process.env["IMAP_PORT"] || 993),
    imapSecure: process.env["IMAP_SECURE"] !== "false",
    username: user,
    password: pass,
    usesEnvFallback: true,
    dailyLimit: 30,
    warmupEnabled: false,
    warmupStartedAt: null,
    status: "active",
    pauseReason: null,
    lastUid: 0,
    lastSentUid: 0,
    lastSyncedAt: null,
    lastError: null,
    isDefault: true,
  };
}

export async function resolveMailbox(
  accountId?: string | null,
): Promise<ResolvedMailAccount | null> {
  try {
    const dbAccount = await getResolvedMailAccount(accountId);
    if (dbAccount && dbAccount.password) return dbAccount;
    if (dbAccount && !dbAccount.password && !accountId) {
      return envFallbackAccount();
    }
    return dbAccount;
  } catch {
    return accountId ? null : envFallbackAccount();
  }
}

export async function isMailboxConfigured(accountId?: string | null): Promise<boolean> {
  const account = await resolveMailbox(accountId);
  return Boolean(account && account.username && account.password);
}

export async function mailboxAddress(accountId?: string | null): Promise<string> {
  const account = await resolveMailbox(accountId);
  return account?.email || "";
}

export async function createImapClientForAccount(account: ResolvedMailAccount): Promise<ImapFlow> {
  await assertSafeMailServer("imap", account.imapHost, account.imapPort);
  const client = new ImapFlow({
    host: account.imapHost,
    port: account.imapPort,
    secure: account.imapSecure,
    auth: { user: account.username, pass: account.password },
    logger: false,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 25_000,
  });
  client.on("error", (err: Error) =>
    console.warn(`[mail:${account.email}] IMAP error:`, err.message),
  );
  return client;
}

/** A readable message for the admin screen. Never includes credentials. */
export function describeMailError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  if (lower.includes("auth") || lower.includes("credentials") || lower.includes("login")) {
    return "La boîte mail a refusé la connexion. Vérifiez les identifiants dans Intégrations ou Réglages mail.";
  }
  if (lower.includes("timeout") || lower.includes("econn") || lower.includes("enotfound")) {
    return "Impossible de joindre le serveur mail pour le moment. Réessayez dans un instant.";
  }
  return `Erreur de messagerie : ${message.slice(0, 200)}`;
}

async function withAccountMailbox<T>(
  account: ResolvedMailAccount,
  work: (client: ImapFlow) => Promise<T>,
  mailbox = "INBOX",
): Promise<T> {
  const client = await createImapClientForAccount(account);
  try {
    await client.connect();
    const lock = await client.getMailboxLock(mailbox);
    try {
      return await work(client);
    } finally {
      lock.release();
    }
  } finally {
    try {
      await client.logout();
    } catch {
      client.close();
    }
  }
}

type EnvelopeAddress = { name?: string | undefined; address?: string | undefined };

const toAddress = (a: EnvelopeAddress | undefined): MailAddress => ({
  name: (a?.name ?? "").trim(),
  address: (a?.address ?? "").trim().toLowerCase(),
});

export function pickContact(
  from: MailAddress,
  replyTo: MailAddress | null,
  ownAddresses?: ReadonlySet<string>,
): MailAddress {
  if (replyTo?.address && ownAddresses) {
    const fromOwn = ownAddresses.has(from.address.toLowerCase());
    const replyOwn = ownAddresses.has(replyTo.address.toLowerCase());
    if (fromOwn && !replyOwn) return replyTo;
  }
  return from;
}

async function collectOwnAddresses(account?: ResolvedMailAccount | null): Promise<Set<string>> {
  const own = new Set<string>();
  if (account?.email) own.add(account.email.toLowerCase());
  if (account?.username) own.add(account.username.toLowerCase());
  try {
    const all = await listResolvedMailAccounts();
    for (const a of all) {
      own.add(a.email.toLowerCase());
      own.add(a.username.toLowerCase());
    }
  } catch {
    // ignore if table not yet available
  }
  const envFrom = process.env["MAIL_FROM"]?.match(/<([^>]+)>/)?.[1] || process.env["MAIL_FROM"];
  if (envFrom) own.add(envFrom.trim().toLowerCase());
  return own;
}

/** Number of unread messages across all configured mailboxes (or one specific account). */
export async function countUnread(accountId?: string | null): Promise<number> {
  const accounts = accountId
    ? ([await resolveMailbox(accountId)].filter(Boolean) as ResolvedMailAccount[])
    : (await listResolvedMailAccounts().catch(() => [])).filter(
        (a) => a.password && a.status !== "error",
      );

  const targets =
    accounts.length > 0
      ? accounts
      : ([envFallbackAccount()].filter(Boolean) as ResolvedMailAccount[]);
  let total = 0;

  await Promise.all(
    targets.slice(0, 5).map(async (account) => {
      if (!account.password) return;
      try {
        const client = await createImapClientForAccount(account);
        try {
          await client.connect();
          const status = await client.status("INBOX", { unseen: true });
          total += status.unseen ?? 0;
        } finally {
          try {
            await client.logout();
          } catch {
            client.close();
          }
        }
      } catch {
        // Ignore single account failure in badge polling
      }
    }),
  );

  return total;
}

// ─── List (live IMAP fallback) ──────────────────────────────────────────────

export async function listInbox(opts: {
  accountId?: string | null;
  folder?: string;
  page: number;
  pageSize: number;
  search: string;
  unreadOnly: boolean;
}): Promise<{ items: MailListItem[]; total: number; mailbox: string }> {
  const account = await resolveMailbox(opts.accountId);
  if (!account || !account.password) {
    throw new Error("La messagerie n'est pas encore connectée.");
  }
  const ownAddresses = await collectOwnAddresses(account);
  const folder = opts.folder || "INBOX";

  return withAccountMailbox(
    account,
    async (client) => {
      const fetchQuery = { uid: true, flags: true, envelope: true, internalDate: true } as const;
      const items: MailListItem[] = [];
      let total = 0;

      const collect = async (range: string, byUid: boolean) => {
        const source = byUid
          ? client.fetch(range, fetchQuery, { uid: true })
          : client.fetch(range, fetchQuery);
        for await (const msg of source) {
          const flags = msg.flags ?? new Set<string>();
          const date = msg.envelope?.date ?? msg.internalDate ?? null;
          const from = toAddress(msg.envelope?.from?.[0]);
          const replyTo = toAddress(msg.envelope?.replyTo?.[0]);
          items.push({
            uid: msg.uid,
            accountId: account.id || null,
            accountEmail: account.email,
            folder,
            subject: (msg.envelope?.subject ?? "").trim(),
            from,
            contact: pickContact(from, replyTo, ownAddresses),
            date: date ? new Date(date).toISOString() : null,
            seen: flags.has("\\Seen"),
            flagged: flags.has("\\Flagged"),
          });
        }
      };

      if (opts.search || opts.unreadOnly) {
        const query: Record<string, unknown> = {};
        if (opts.unreadOnly) query["seen"] = false;
        if (opts.search) {
          query["or"] = [{ from: opts.search }, { to: opts.search }, { subject: opts.search }];
        }
        const found =
          (await client.search(query as Parameters<ImapFlow["search"]>[0], { uid: true })) || [];
        const uids = [...found].sort((a, b) => b - a);
        total = uids.length;
        const pageUids = uids.slice((opts.page - 1) * opts.pageSize, opts.page * opts.pageSize);
        if (pageUids.length > 0) await collect(pageUids.join(","), true);
      } else {
        const mailbox = client.mailbox;
        const exists = typeof mailbox === "object" ? mailbox.exists : 0;
        total = exists;
        const end = exists - (opts.page - 1) * opts.pageSize;
        if (end >= 1) {
          const start = Math.max(1, end - opts.pageSize + 1);
          await collect(`${start}:${end}`, false);
        }
      }

      items.sort((a, b) => b.uid - a.uid);
      return { items, total, mailbox: account.email };
    },
    folder,
  );
}

// ─── One message ────────────────────────────────────────────────────────────

const asList = (value: unknown): MailAddress[] => {
  const list = (value as { value?: EnvelopeAddress[] } | undefined)?.value ?? [];
  return list.map(toAddress).filter((a) => a.address);
};

export async function readMessage(
  uid: number,
  markSeen: boolean,
  accountId?: string | null,
  folder = "INBOX",
): Promise<MailDetail | null> {
  const account = await resolveMailbox(accountId);
  if (!account || !account.password) {
    throw new Error("Boîte mail introuvable ou non configurée.");
  }
  const ownAddresses = await collectOwnAddresses(account);

  return withAccountMailbox(
    account,
    async (client) => {
      const msg = await client.fetchOne(
        String(uid),
        { source: true, flags: true, uid: true },
        { uid: true },
      );
      if (!msg || !msg.source) return null;
      if (msg.source.length > MAX_MESSAGE_BYTES) {
        throw new Error("Ce message est trop volumineux pour être affiché ici.");
      }

      const parsed = await simpleParser(msg.source);

      if (markSeen && !(msg.flags ?? new Set<string>()).has("\\Seen")) {
        await client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
      }

      let html = typeof parsed.html === "string" ? parsed.html : null;
      const attachments: MailAttachment[] = [];
      for (const att of parsed.attachments ?? []) {
        const isInlineImage =
          Boolean(att.cid) &&
          att.contentType.startsWith("image/") &&
          att.size <= MAX_INLINE_IMAGE_BYTES;
        if (html && isInlineImage && att.cid) {
          const cid = att.cid.replace(/^<|>$/g, "");
          const dataUri = `data:${att.contentType};base64,${att.content.toString("base64")}`;
          html = html.split(`cid:${cid}`).join(dataUri);
          continue;
        }
        attachments.push({
          filename: att.filename || "pièce jointe",
          contentType: att.contentType,
          size: att.size,
        });
      }

      const references = Array.isArray(parsed.references)
        ? parsed.references
        : parsed.references
          ? [parsed.references]
          : [];

      const from = asList(parsed.from)[0] ?? { name: "", address: "" };
      const replyTo = asList(parsed.replyTo)[0] ?? null;

      return {
        uid,
        accountId: account.id || null,
        accountEmail: account.email,
        folder,
        subject: (parsed.subject ?? "").trim(),
        from,
        contact: pickContact(from, replyTo, ownAddresses),
        to: asList(parsed.to),
        cc: asList(parsed.cc),
        replyTo,
        date: parsed.date ? parsed.date.toISOString() : null,
        messageId: parsed.messageId ?? null,
        inReplyTo: typeof parsed.inReplyTo === "string" ? parsed.inReplyTo : null,
        references,
        html,
        text: (parsed.text ?? "").trim(),
        attachments,
      } satisfies MailDetail;
    },
    folder,
  );
}

export async function setSeen(
  uid: number,
  seen: boolean,
  accountId?: string | null,
  folder = "INBOX",
): Promise<void> {
  const account = await resolveMailbox(accountId);
  if (!account || !account.password) return;

  await withAccountMailbox(
    account,
    async (client) => {
      if (seen) await client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
      else await client.messageFlagsRemove(String(uid), ["\\Seen"], { uid: true });
    },
    folder,
  );
}

// ─── Send & Reply (multi-account) ───────────────────────────────────────────

export async function findSentFolderName(client: ImapFlow): Promise<string> {
  const boxes = await client.list();
  return (
    boxes.find((b) => b.specialUse === "\\Sent")?.path ??
    boxes.find((b) => /^(sent|envoy)/i.test(b.name))?.path ??
    "Sent"
  );
}

export async function sendAccountEmail(input: {
  accountId?: string | null | undefined;
  to: string;
  subject: string;
  text: string;
  html?: string | null | undefined;
  inReplyTo?: string | null | undefined;
  references?: string[] | undefined;
  headers?: Record<string, string> | undefined;
  saveToSent?: boolean | undefined;
}): Promise<{
  savedToSent: boolean;
  messageId: string;
  fromEmail: string;
  accountId: string | null;
}> {
  const account = await resolveMailbox(input.accountId);
  if (!account || !account.password) {
    throw new Error("Aucun compte mail actif ou mot de passe manquant.");
  }

  await assertSafeMailServer("smtp", account.smtpHost, account.smtpPort);

  const fromHeader = account.displayName
    ? `"${account.displayName.replace(/"/g, "")}" <${account.email}>`
    : account.email;

  const references = [...(input.references ?? []), ...(input.inReplyTo ? [input.inReplyTo] : [])];

  const domain = account.email.split("@")[1] || "volkastudio.com";
  const generatedMessageId = `<volka-${Date.now()}-${Math.random().toString(36).slice(2, 10)}@${domain}>`;

  const composer = new MailComposer({
    from: fromHeader,
    to: input.to,
    subject: input.subject,
    text: input.text,
    ...(input.html ? { html: input.html } : {}),
    messageId: generatedMessageId,
    ...(input.inReplyTo ? { inReplyTo: input.inReplyTo } : {}),
    ...(references.length > 0 ? { references } : {}),
    ...(input.headers ? { headers: input.headers } : {}),
  });
  const compiled = composer.compile();
  const raw = await compiled.build();
  const messageId = compiled.messageId() || generatedMessageId;

  const transporter = createTransport({
    host: account.smtpHost,
    port: account.smtpPort,
    secure: account.smtpSecure,
    auth: { user: account.username, pass: account.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  try {
    await transporter.sendMail({
      envelope: { from: account.email, to: [input.to] },
      raw,
    });
  } finally {
    transporter.close();
  }

  let savedToSent = false;
  if (input.saveToSent !== false) {
    try {
      const client = await createImapClientForAccount(account);
      try {
        await client.connect();
        const sentFolder = await findSentFolderName(client);
        await client.append(sentFolder, raw, ["\\Seen"]);
        savedToSent = true;
      } finally {
        try {
          await client.logout();
        } catch {
          client.close();
        }
      }
    } catch (error) {
      console.warn(
        `[mail:${account.email}] Sent but could not save to Sent:`,
        describeMailError(error),
      );
    }
  }

  return {
    savedToSent,
    messageId,
    fromEmail: account.email,
    accountId: account.id || null,
  };
}

export async function sendReply(input: {
  accountId?: string | null | undefined;
  to: string;
  subject: string;
  text: string;
  html?: string | null | undefined;
  inReplyTo: string | null;
  references: string[];
}): Promise<{
  savedToSent: boolean;
  messageId: string;
  fromEmail: string;
  accountId: string | null;
}> {
  return sendAccountEmail({
    accountId: input.accountId,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
    inReplyTo: input.inReplyTo,
    references: input.references,
    saveToSent: true,
  });
}
