// Server-only cryptography, SSRF guard, and DNS SPF/DKIM/DMARC verification for mail accounts.
// Never import statically from routes or *.functions.ts.
import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";

const ALLOWED_SMTP_PORTS = new Set([465, 587]);
const ALLOWED_IMAP_PORTS = new Set([993]);

function resolveRawEncryptionKey(): string {
  const key = process.env["MAIL_ENCRYPTION_KEY"] || process.env["SECRET_SALT"] || "";
  if (!key) {
    if (process.env["NODE_ENV"] === "production") {
      throw new Error(
        "Variable MAIL_ENCRYPTION_KEY (ou SECRET_SALT) manquante : impossible de chiffrer les mots de passe mail.",
      );
    }
    return "dev-local-mail-encryption-key-not-for-prod";
  }
  return key;
}

export function isMailEncryptionConfigured(): boolean {
  return Boolean(process.env["MAIL_ENCRYPTION_KEY"] || process.env["SECRET_SALT"]);
}

function deriveAesKey(): Buffer {
  const raw = resolveRawEncryptionKey();
  return Buffer.from(
    crypto.hkdfSync(
      "sha256",
      Buffer.from(raw, "utf8"),
      Buffer.from("volka-mail-creds-v1", "utf8"),
      Buffer.from("aes-256-gcm", "utf8"),
      32,
    ),
  );
}

/**
 * Encrypts a mailbox password using AES-256-GCM with a random 96-bit IV.
 * Format: v1:<iv_b64>:<tag_b64>:<ciphertext_b64>
 */
export function encryptMailSecret(plaintext: string): string {
  const key = deriveAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

/**
 * Decrypts a mailbox password encrypted by encryptMailSecret.
 */
export function decryptMailSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Format de mot de passe chiffré invalide.");
  }
  const iv = Buffer.from(parts[1] ?? "", "base64");
  const tag = Buffer.from(parts[2] ?? "", "base64");
  const ciphertext = Buffer.from(parts[3] ?? "", "base64");
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error("Enveloppe AES-GCM corrompue.");
  }
  const key = deriveAesKey();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

// ─── SSRF Guard ─────────────────────────────────────────────────────────────

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  const v4Mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Mapped?.[1]) return isPrivateOrReservedIp(v4Mapped[1]);

  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map(Number);
    const a = parts[0] ?? 0;
    const b = parts[1] ?? 0;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // Unique local fc00::/7
    if (
      normalized.startsWith("fe8") ||
      normalized.startsWith("fe9") ||
      normalized.startsWith("fea") ||
      normalized.startsWith("feb")
    ) {
      return true; // Link-local fe80::/10
    }
    return false;
  }

  return true;
}

export function validateMailHostSyntax(host: string): string {
  const clean = host.trim().toLowerCase();
  if (!clean || clean.length > 253) {
    throw new Error("Hôte serveur mail invalide.");
  }
  if (
    clean === "localhost" ||
    clean.endsWith(".local") ||
    clean.endsWith(".internal") ||
    clean.endsWith(".localhost") ||
    clean.endsWith(".arpa")
  ) {
    throw new Error("Les hôtes locaux ou internes ne sont pas autorisés (protection SSRF).");
  }
  if (net.isIP(clean) && isPrivateOrReservedIp(clean)) {
    throw new Error("Les adresses IP privées ou locales ne sont pas autorisées (protection SSRF).");
  }
  if (!/^[a-z0-9.-]+$/.test(clean) && !net.isIP(clean)) {
    throw new Error("Nom d'hôte mail invalide.");
  }
  return clean;
}

export function validateMailPort(kind: "smtp" | "imap", port: number): number {
  if (kind === "smtp" && !ALLOWED_SMTP_PORTS.has(port)) {
    throw new Error("Port SMTP non autorisé : seuls 465 et 587 sont acceptés.");
  }
  if (kind === "imap" && !ALLOWED_IMAP_PORTS.has(port)) {
    throw new Error("Port IMAP non autorisé : seul 993 est accepté.");
  }
  return port;
}

/**
 * Validates syntax, port, and DNS resolution to guarantee no private/internal network SSRF.
 */
export async function assertSafeMailServer(
  kind: "smtp" | "imap",
  host: string,
  port: number,
): Promise<void> {
  const cleanHost = validateMailHostSyntax(host);
  validateMailPort(kind, port);

  if (net.isIP(cleanHost)) {
    if (isPrivateOrReservedIp(cleanHost)) {
      throw new Error("Adresse IP privée refusée (protection SSRF).");
    }
    return;
  }

  const resolved = await dns.lookup(cleanHost, { all: true }).catch(() => []);
  if (resolved.length === 0) {
    throw new Error(`Impossible de résoudre l'hôte ${cleanHost}.`);
  }
  for (const entry of resolved) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new Error(`L'hôte ${cleanHost} pointe vers une adresse interne interdite.`);
    }
  }
}

// ─── DNS SPF / DKIM / DMARC Verification ────────────────────────────────────

export type DnsRecordStatus = {
  checkedAt: string;
  domain: string;
  spf: { ok: boolean; record: string | null };
  dmarc: { ok: boolean; record: string | null };
  dkim: { ok: boolean; selector: string | null; record: string | null };
};

const COMMON_DKIM_SELECTORS = [
  "hostingermail-a",
  "hostingermail-b",
  "hostingermail-c",
  "default",
  "dkim",
  "selector1",
  "selector2",
  "google",
  "mail",
];

async function safeResolveTxt(name: string): Promise<string[]> {
  try {
    const records = await dns.resolveTxt(name);
    return records.map((chunks) => chunks.join(""));
  } catch {
    return [];
  }
}

export async function checkDomainDnsRecords(emailOrDomain: string): Promise<DnsRecordStatus> {
  const domain = emailOrDomain.includes("@")
    ? (emailOrDomain.split("@")[1] ?? "").trim().toLowerCase()
    : emailOrDomain.trim().toLowerCase();

  const [rootTxt, dmarcTxt] = await Promise.all([
    safeResolveTxt(domain),
    safeResolveTxt(`_dmarc.${domain}`),
  ]);

  const spfRecord = rootTxt.find((r) => /^v=spf1\b/i.test(r)) ?? null;
  const dmarcRecord = dmarcTxt.find((r) => /^v=DMARC1\b/i.test(r)) ?? null;

  let dkimResult: { ok: boolean; selector: string | null; record: string | null } = {
    ok: false,
    selector: null,
    record: null,
  };

  for (const selector of COMMON_DKIM_SELECTORS) {
    const txts = await safeResolveTxt(`${selector}._domainkey.${domain}`);
    const match = txts.find((r) => /v=DKIM1|k=rsa|p=/i.test(r));
    if (match) {
      dkimResult = { ok: true, selector, record: match.slice(0, 140) };
      break;
    }
  }

  return {
    checkedAt: new Date().toISOString(),
    domain,
    spf: { ok: Boolean(spfRecord), record: spfRecord },
    dmarc: { ok: Boolean(dmarcRecord), record: dmarcRecord },
    dkim: dkimResult,
  };
}
