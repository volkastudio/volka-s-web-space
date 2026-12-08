// Server-only incremental IMAP header sync, reply matching, bounce suppression,
// and out-of-office auto-reply handling.
// Never import statically from routes or *.functions.ts.
import { simpleParser } from "mailparser";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  listResolvedMailAccounts,
  type ResolvedMailAccount,
} from "@/lib/admin/mail-accounts.server";
import {
  createImapClientForAccount,
  describeMailError,
  findSentFolderName,
  pickContact,
} from "@/lib/admin/mail.server";
import {
  classifyEmailHeaders,
  computeThreadKey,
  extractBouncedRecipientEmail,
  isSoftBounce,
  shouldAutoPauseForBounces,
} from "@/lib/outreach/rules";

/**
 * Retrouve le destinataire réellement visé par un rebond : d'abord via les Message-ID de nos envois
 * (cités dans le rapport ou dans les en-têtes), puis via les en-têtes DSN explicites.
 */
async function resolveBouncedRecipient(input: {
  text: string;
  inReplyTo: string | null;
  references: string[];
  ownAddresses: ReadonlySet<string>;
}): Promise<{ email: string; messageId: string | null } | null> {
  const quotedIds = input.text.match(/<[^<>\s]+@[^<>\s]+>/g) ?? [];
  const ids = [...new Set([input.inReplyTo, ...input.references, ...quotedIds])]
    .filter((v): v is string => Boolean(v))
    .slice(0, 12);

  if (ids.length > 0) {
    const { data: matched } = await supabaseAdmin
      .from("outreach_sends")
      .select("message_id, prospect_id")
      .in("message_id", ids)
      .limit(1)
      .maybeSingle();
    if (matched?.prospect_id) {
      const { data: p } = await supabaseAdmin
        .from("prospects")
        .select("email")
        .eq("id", matched.prospect_id)
        .maybeSingle();
      if (p?.email) return { email: p.email.toLowerCase(), messageId: matched.message_id };
    }
  }

  const explicit = extractBouncedRecipientEmail(input.text, input.ownAddresses);
  return explicit ? { email: explicit, messageId: null } : null;
}

export interface SyncAccountResult {
  accountId: string;
  email: string;
  syncedInbox: number;
  syncedSent: number;
  bouncesDetected: number;
  repliesDetected: number;
  autoRepliesDetected: number;
  error?: string;
}

export interface SyncAllResult {
  accountsSynced: number;
  totalInbox: number;
  totalSent: number;
  totalBounces: number;
  totalReplies: number;
  results: SyncAccountResult[];
}

function parseRawHeaders(raw: Buffer | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!raw) return map;
  const text = raw.toString("utf8").replace(/\r\n[ \t]+/g, " ");
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (!map.has(key)) map.set(key, val);
  }
  return map;
}

function extractMessageIds(raw: string | undefined): string[] {
  if (!raw) return [];
  const matches = raw.match(/<[^>]+>/g);
  if (matches && matches.length > 0) return matches.map((m) => m.trim());
  return raw
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

async function syncFolder(opts: {
  account: ResolvedMailAccount;
  folderName: string;
  direction: "inbound" | "outbound";
  lastUid: number;
  maxBatch: number;
  ownAddresses: ReadonlySet<string>;
}): Promise<{
  highestUid: number;
  syncedCount: number;
  bouncesDetected: number;
  repliesDetected: number;
  autoRepliesDetected: number;
}> {
  const client = await createImapClientForAccount(opts.account);
  let highestUid = opts.lastUid;
  let syncedCount = 0;
  let bouncesDetected = 0;
  let repliesDetected = 0;
  let autoRepliesDetected = 0;

  try {
    await client.connect();
    let targetFolder = opts.folderName;
    if (opts.direction === "outbound") {
      targetFolder = await findSentFolderName(client);
    }

    const lock = await client.getMailboxLock(targetFolder);
    try {
      const mailboxInfo = client.mailbox;
      const uidNext = typeof mailboxInfo === "object" ? mailboxInfo.uidNext : 0;
      const exists = typeof mailboxInfo === "object" ? mailboxInfo.exists : 0;
      if (exists === 0) {
        return { highestUid, syncedCount, bouncesDetected, repliesDetected, autoRepliesDetected };
      }

      let rangeSpec: string;
      let byUid = true;
      if (opts.lastUid > 0) {
        if (uidNext && uidNext <= opts.lastUid + 1) {
          return { highestUid, syncedCount, bouncesDetected, repliesDetected, autoRepliesDetected };
        }
        rangeSpec = `${opts.lastUid + 1}:*`;
      } else {
        const startSeq = Math.max(1, exists - opts.maxBatch + 1);
        rangeSpec = `${startSeq}:${exists}`;
        byUid = false;
      }

      const collected: Array<{
        uid: number;
        seen: boolean;
        flagged: boolean;
        fromName: string;
        fromAddress: string;
        toAddresses: Array<{ name: string; address: string }>;
        replyToAddress: string | null;
        contactAddress: string;
        subject: string;
        sentAt: string | null;
        messageId: string | null;
        inReplyTo: string | null;
        referencesIds: string[];
        threadKey: string;
        kind: "normal" | "bounce" | "auto_reply";
        snippet: string;
        rawBodyText: string;
      }> = [];

      const fetchOpts = byUid ? { uid: true } : undefined;
      for await (const msg of client.fetch(
        rangeSpec,
        {
          uid: true,
          flags: true,
          envelope: true,
          internalDate: true,
          headers: true,
          source: { start: 0, maxLength: 8192 },
        },
        fetchOpts,
      )) {
        if (msg.uid <= opts.lastUid) continue;
        if (collected.length >= opts.maxBatch) break;

        const hdrs = parseRawHeaders(msg.headers);
        const fromRaw = msg.envelope?.from?.[0];
        const fromAddress = (fromRaw?.address ?? "").trim().toLowerCase();
        const fromName = (fromRaw?.name ?? "").trim();
        const replyToRaw = msg.envelope?.replyTo?.[0];
        const replyToAddress = replyToRaw?.address ? replyToRaw.address.trim().toLowerCase() : null;
        const toAddresses = (msg.envelope?.to ?? [])
          .map((a) => ({
            name: (a.name ?? "").trim(),
            address: (a.address ?? "").trim().toLowerCase(),
          }))
          .filter((a) => a.address);

        const subject = (msg.envelope?.subject ?? "").trim();
        const messageId = (msg.envelope?.messageId || hdrs.get("message-id") || "").trim() || null;
        const inReplyTo =
          (msg.envelope?.inReplyTo || extractMessageIds(hdrs.get("in-reply-to"))[0] || "").trim() ||
          null;
        const referencesIds = extractMessageIds(hdrs.get("references"));

        let snippet = "";
        let rawBodyText = "";
        if (msg.source) {
          try {
            const parsed = await simpleParser(msg.source);
            rawBodyText = (parsed.text || "").trim();
            snippet = rawBodyText.replace(/\s+/g, " ").slice(0, 260);
          } catch {
            rawBodyText = msg.source.toString("utf8").slice(0, 4000);
          }
        }

        const kind =
          opts.direction === "outbound"
            ? "normal"
            : classifyEmailHeaders({
                fromAddress,
                subject,
                autoSubmitted: hdrs.get("auto-submitted"),
                autoResponseSuppress: hdrs.get("x-auto-response-suppress"),
                contentType: hdrs.get("content-type"),
                bodyText: rawBodyText,
              });

        const contact =
          opts.direction === "outbound"
            ? (toAddresses[0] ?? { name: "", address: "" })
            : pickContact(
                { name: fromName, address: fromAddress },
                replyToAddress ? { name: "", address: replyToAddress } : null,
                opts.ownAddresses,
              );

        const threadKey = computeThreadKey({
          messageId,
          inReplyTo,
          references: referencesIds,
          subject,
          contactAddress: contact.address,
        });

        const dateVal = msg.envelope?.date ?? msg.internalDate ?? null;
        const flags = msg.flags ?? new Set<string>();

        collected.push({
          uid: msg.uid,
          seen: flags.has("\\Seen"),
          flagged: flags.has("\\Flagged"),
          fromName,
          fromAddress,
          toAddresses,
          replyToAddress,
          contactAddress: contact.address,
          subject,
          sentAt: dateVal ? new Date(dateVal).toISOString() : null,
          messageId,
          inReplyTo,
          referencesIds,
          threadKey,
          kind,
          snippet,
          rawBodyText,
        });

        if (msg.uid > highestUid) highestUid = msg.uid;
      }

      if (collected.length === 0) {
        return { highestUid, syncedCount, bouncesDetected, repliesDetected, autoRepliesDetected };
      }

      // Resolve prospect, inquiry, and buyer links for all contact addresses in one batch
      const contactEmails = [...new Set(collected.map((c) => c.contactAddress).filter(Boolean))];
      const prospectByEmail = new Map<string, { id: string; status: string }>();
      const inquiryByEmail = new Map<string, string>();
      const buyerByEmail = new Map<string, string>();

      if (contactEmails.length > 0) {
        const [{ data: prospects }, { data: inquiries }, { data: buyers }] = await Promise.all([
          supabaseAdmin.from("prospects").select("id, email, status").in("email", contactEmails),
          supabaseAdmin
            .from("project_inquiries")
            .select("id, email")
            .in("email", contactEmails)
            .order("created_at", { ascending: false }),
          supabaseAdmin.from("buyers").select("id, email").in("email", contactEmails),
        ]);

        for (const p of prospects ?? []) {
          prospectByEmail.set(p.email.toLowerCase(), { id: p.id, status: p.status });
        }
        for (const inq of inquiries ?? []) {
          const key = inq.email.toLowerCase();
          if (!inquiryByEmail.has(key)) inquiryByEmail.set(key, inq.id);
        }
        for (const b of buyers ?? []) {
          const key = b.email.toLowerCase();
          if (!buyerByEmail.has(key)) buyerByEmail.set(key, b.id);
        }
      }

      // Upsert message headers
      const upsertRows = collected.map((c) => ({
        account_id: opts.account.id,
        folder: targetFolder,
        uid: c.uid,
        message_id: c.messageId,
        in_reply_to: c.inReplyTo,
        references_ids: c.referencesIds,
        thread_key: c.threadKey,
        direction: opts.direction,
        from_name: c.fromName,
        from_address: c.fromAddress,
        to_addresses: c.toAddresses,
        reply_to_address: c.replyToAddress,
        contact_address: c.contactAddress,
        subject: c.subject,
        snippet: c.snippet,
        sent_at: c.sentAt,
        seen: c.seen,
        flagged: c.flagged,
        kind: c.kind,
        prospect_id: prospectByEmail.get(c.contactAddress)?.id ?? null,
        inquiry_id: inquiryByEmail.get(c.contactAddress) ?? null,
        buyer_id: buyerByEmail.get(c.contactAddress) ?? null,
      }));

      const { error: upsertErr } = await supabaseAdmin
        .from("mail_messages")
        .upsert(upsertRows, { onConflict: "account_id,folder,uid" });
      if (upsertErr) {
        throw new Error(upsertErr.message);
      }
      syncedCount = collected.length;

      // Process inbound events: bounces, replies, auto-replies
      if (opts.direction === "inbound") {
        for (const item of collected) {
          if (item.kind === "bounce") {
            const bodyForBounce = `${item.subject}\n${item.rawBodyText}`;
            const resolved = await resolveBouncedRecipient({
              text: bodyForBounce,
              inReplyTo: item.inReplyTo,
              references: item.referencesIds,
              ownAddresses: opts.ownAddresses,
            });
            if (resolved) {
              await handleBounceEvent({
                accountId: opts.account.id,
                bouncedEmail: resolved.email,
                inReplyTo: resolved.messageId ?? item.inReplyTo,
                subject: item.subject,
                soft: isSoftBounce(bodyForBounce),
              });
              bouncesDetected++;
            }
          } else if (item.kind === "auto_reply") {
            const handled = await handleAutoReplyEvent({
              contactEmail: item.contactAddress,
              inReplyTo: item.inReplyTo,
              subject: item.subject,
            });
            if (handled) autoRepliesDetected++;
          } else if (!opts.ownAddresses.has(item.contactAddress)) {
            const handled = await handleInboundReplyEvent({
              contactEmail: item.contactAddress,
              inReplyTo: item.inReplyTo,
              references: item.referencesIds,
              subject: item.subject,
              receivedAt: item.sentAt ?? new Date().toISOString(),
            });
            if (handled) repliesDetected++;
          }
        }
      }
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

  return { highestUid, syncedCount, bouncesDetected, repliesDetected, autoRepliesDetected };
}

async function handleBounceEvent(input: {
  accountId: string;
  bouncedEmail: string;
  inReplyTo: string | null;
  subject: string;
  soft?: boolean;
}): Promise<void> {
  const email = input.bouncedEmail.trim().toLowerCase();
  const nowIso = new Date().toISOString();

  const { data: prospect } = await supabaseAdmin
    .from("prospects")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  // Rebond temporaire (boîte pleine…) : on le note, sans blacklister ni arrêter la séquence.
  if (input.soft) {
    if (prospect) {
      await supabaseAdmin.from("prospect_activity").insert({
        prospect_id: prospect.id,
        kind: "system",
        body: `Rebond temporaire détecté (${input.subject.slice(0, 120)}) — adresse conservée.`,
        meta: { bouncedEmail: email, soft: true },
      });
    }
    return;
  }

  // 1. Add to email_suppressions immediately
  await supabaseAdmin
    .from("email_suppressions")
    .upsert({ email, reason: "bounce", suppressed_at: nowIso }, { onConflict: "email" });

  // 2. Mark matching prospect & stop active enrollments
  if (prospect) {
    await supabaseAdmin
      .from("prospects")
      .update({ status: "bounced", email_status: "bounced", updated_at: nowIso })
      .eq("id", prospect.id);

    const { data: enrollments } = await supabaseAdmin
      .from("outreach_enrollments")
      .select("id")
      .eq("prospect_id", prospect.id)
      .in("status", ["pending", "active", "paused"]);

    if (enrollments && enrollments.length > 0) {
      const eIds = enrollments.map((e) => e.id);
      await supabaseAdmin
        .from("outreach_enrollments")
        .update({ status: "bounced", stopped_at: nowIso, exclude_reason: "Rebond détecté" })
        .in("id", eIds);
      await supabaseAdmin
        .from("outreach_sends")
        .update({ status: "cancelled", error: "Rebond détecté" })
        .in("enrollment_id", eIds)
        .in("status", ["pending_approval", "scheduled", "task_due"]);
    }

    await supabaseAdmin.from("prospect_activity").insert({
      prospect_id: prospect.id,
      kind: "system",
      body: `Rebond détecté (${input.subject.slice(0, 120)}) — adresse ajoutée à la liste de suppression.`,
      meta: { bouncedEmail: email },
    });
  }

  // 3. Mark the specific outreach_send as bounced if matched
  if (input.inReplyTo) {
    await supabaseAdmin
      .from("outreach_sends")
      .update({ status: "bounced", error: "Rebond DSN détecté" })
      .eq("message_id", input.inReplyTo);
  } else if (prospect) {
    const { data: latestSent } = await supabaseAdmin
      .from("outreach_sends")
      .select("id")
      .eq("prospect_id", prospect.id)
      .eq("status", "sent")
      .order("sent_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latestSent) {
      await supabaseAdmin
        .from("outreach_sends")
        .update({ status: "bounced", error: "Rebond détecté" })
        .eq("id", latestSent.id);
    }
  }

  // 4. Evaluate auto-pause threshold (>= 3% over last 50 sends on this account)
  const { data: recentSends } = await supabaseAdmin
    .from("outreach_sends")
    .select("status")
    .eq("account_id", input.accountId)
    .in("status", ["sent", "bounced"])
    .order("sent_at", { ascending: false })
    .limit(50);

  if (
    recentSends &&
    shouldAutoPauseForBounces(recentSends.map((s) => ({ bounced: s.status === "bounced" })))
  ) {
    await supabaseAdmin
      .from("mail_accounts")
      .update({
        status: "paused",
        pause_reason: "Pause automatique : taux de rebond >= 3 % sur les 50 derniers envois.",
        updated_at: nowIso,
      })
      .eq("id", input.accountId);
  }
}

async function handleInboundReplyEvent(input: {
  contactEmail: string;
  inReplyTo: string | null;
  references: string[];
  subject: string;
  receivedAt: string;
}): Promise<boolean> {
  let prospectId: string | null = null;

  // Try matching via In-Reply-To / References on outreach_sends first
  const refCandidates = [input.inReplyTo, ...input.references].filter(Boolean) as string[];
  if (refCandidates.length > 0) {
    const { data: matchedSend } = await supabaseAdmin
      .from("outreach_sends")
      .select("prospect_id")
      .in("message_id", refCandidates)
      .limit(1)
      .maybeSingle();
    if (matchedSend) prospectId = matchedSend.prospect_id;
  }

  if (!prospectId && input.contactEmail) {
    const { data: prospect } = await supabaseAdmin
      .from("prospects")
      .select("id")
      .eq("email", input.contactEmail.trim().toLowerCase())
      .maybeSingle();
    if (prospect) prospectId = prospect.id;
  }

  if (!prospectId) return false;

  const { data: enrollments } = await supabaseAdmin
    .from("outreach_enrollments")
    .select("id")
    .eq("prospect_id", prospectId)
    .in("status", ["pending", "active", "paused"]);

  const hadActiveEnrollment = Boolean(enrollments && enrollments.length > 0);
  if (enrollments && enrollments.length > 0) {
    const eIds = enrollments.map((e) => e.id);
    await supabaseAdmin
      .from("outreach_enrollments")
      .update({ status: "replied", stopped_at: input.receivedAt })
      .in("id", eIds);
    await supabaseAdmin
      .from("outreach_sends")
      .update({ status: "cancelled", error: "Réponse reçue" })
      .in("enrollment_id", eIds)
      .in("status", ["pending_approval", "scheduled", "task_due"]);
  }

  await supabaseAdmin
    .from("prospects")
    .update({
      last_replied_at: input.receivedAt,
      updated_at: new Date().toISOString(),
    })
    .eq("id", prospectId);

  await supabaseAdmin
    .from("prospects")
    .update({ status: "replied" })
    .eq("id", prospectId)
    .in("status", ["new", "contacted"]);

  await supabaseAdmin.from("prospect_activity").insert({
    prospect_id: prospectId,
    kind: "email",
    body: `Réponse reçue : ${input.subject.slice(0, 140)}`,
    meta: { from: input.contactEmail, stoppedCampaign: hadActiveEnrollment },
  });

  return hadActiveEnrollment;
}

async function handleAutoReplyEvent(input: {
  contactEmail: string;
  inReplyTo: string | null;
  subject: string;
}): Promise<boolean> {
  if (!input.contactEmail) return false;
  const { data: prospect } = await supabaseAdmin
    .from("prospects")
    .select("id")
    .eq("email", input.contactEmail.trim().toLowerCase())
    .maybeSingle();
  if (!prospect) return false;

  const { data: active } = await supabaseAdmin
    .from("outreach_enrollments")
    .select("id")
    .eq("prospect_id", prospect.id)
    .eq("status", "active");

  if (!active || active.length === 0) return false;
  const eIds = active.map((e) => e.id);

  // Réponse automatique (absence) : la séquence continue, mais les envois en attente sont repoussés
  // de 5 jours pour ne pas relancer quelqu'un pendant son absence.
  const { data: pending } = await supabaseAdmin
    .from("outreach_sends")
    .select("id, scheduled_at")
    .in("enrollment_id", eIds)
    .in("status", ["pending_approval", "scheduled", "task_due"]);
  const fiveDays = 5 * 86_400_000;
  const nowMs = Date.now();
  for (const row of pending ?? []) {
    const base = Math.max(nowMs, new Date(row.scheduled_at).getTime());
    await supabaseAdmin
      .from("outreach_sends")
      .update({ scheduled_at: new Date(base + fiveDays).toISOString() })
      .eq("id", row.id)
      .in("status", ["pending_approval", "scheduled", "task_due"]);
  }

  await supabaseAdmin.from("prospect_activity").insert({
    prospect_id: prospect.id,
    kind: "system",
    body: `Réponse automatique détectée (${input.subject.slice(0, 100)}) — prochaine relance repoussée de 5 jours.`,
  });

  return true;
}

export async function syncAllMailAccounts(opts?: {
  accountId?: string;
  maxBatch?: number;
}): Promise<SyncAllResult> {
  const allAccounts = await listResolvedMailAccounts();
  const ownAddresses = new Set<string>();
  for (const a of allAccounts) {
    ownAddresses.add(a.email.toLowerCase());
    ownAddresses.add(a.username.toLowerCase());
  }

  const targets = opts?.accountId
    ? allAccounts.filter((a) => a.id === opts.accountId)
    : allAccounts.filter((a) => Boolean(a.password));

  const maxBatch = opts?.maxBatch ?? 40;
  const results: SyncAccountResult[] = [];

  for (const account of targets) {
    if (!account.password) continue;
    try {
      const inboxRes = await syncFolder({
        account,
        folderName: "INBOX",
        direction: "inbound",
        lastUid: account.lastUid,
        maxBatch,
        ownAddresses,
      });

      let sentRes = {
        highestUid: account.lastSentUid,
        syncedCount: 0,
        bouncesDetected: 0,
        repliesDetected: 0,
        autoRepliesDetected: 0,
      };
      try {
        sentRes = await syncFolder({
          account,
          folderName: "Sent",
          direction: "outbound",
          lastUid: account.lastSentUid,
          maxBatch: Math.min(maxBatch, 25),
          ownAddresses,
        });
      } catch {
        // Sent folder might not exist or have a different name on fresh accounts; non-fatal.
      }

      await supabaseAdmin
        .from("mail_accounts")
        .update({
          last_uid: inboxRes.highestUid,
          last_sent_uid: sentRes.highestUid,
          last_synced_at: new Date().toISOString(),
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", account.id);

      results.push({
        accountId: account.id,
        email: account.email,
        syncedInbox: inboxRes.syncedCount,
        syncedSent: sentRes.syncedCount,
        bouncesDetected: inboxRes.bouncesDetected,
        repliesDetected: inboxRes.repliesDetected,
        autoRepliesDetected: inboxRes.autoRepliesDetected,
      });
    } catch (err) {
      const msg = describeMailError(err);
      await supabaseAdmin
        .from("mail_accounts")
        .update({
          last_error: msg,
          updated_at: new Date().toISOString(),
        })
        .eq("id", account.id);
      results.push({
        accountId: account.id,
        email: account.email,
        syncedInbox: 0,
        syncedSent: 0,
        bouncesDetected: 0,
        repliesDetected: 0,
        autoRepliesDetected: 0,
        error: msg,
      });
    }
  }

  return {
    accountsSynced: results.length,
    totalInbox: results.reduce((s, r) => s + r.syncedInbox, 0),
    totalSent: results.reduce((s, r) => s + r.syncedSent, 0),
    totalBounces: results.reduce((s, r) => s + r.bouncesDetected, 0),
    totalReplies: results.reduce((s, r) => s + r.repliesDetected, 0),
    results,
  };
}
