import { describe, expect, it, vi } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { encryptMailSecret, assertSafeMailServer } from "@/lib/admin/mail-crypto.server";
import { isAuthorizedCronRequest } from "@/lib/outreach/cron-auth.server";

describe("Outreach & Multi-Mailbox Security Hardening", () => {
  it("locks all new outreach/mail tables with RLS owner-only and revokes mail_accounts from anon & authenticated", () => {
    const migrationPath = path.resolve(
      __dirname,
      "../../../supabase/migrations/20261208120000_outreach_and_multimail.sql",
    );
    expect(fs.existsSync(migrationPath)).toBe(true);
    const sql = fs.readFileSync(migrationPath, "utf-8");

    // mail_accounts holds encrypted credentials — must be completely inaccessible from browser clients
    expect(sql).toMatch(
      /REVOKE\s+ALL\s+ON\s+public\.mail_accounts\s+FROM\s+anon,\s*authenticated;/i,
    );

    const tables = [
      "mail_accounts",
      "mail_signatures",
      "mail_templates",
      "prospects",
      "prospect_activity",
      "mail_messages",
      "mail_thread_notes",
      "country_rules",
      "suppressed_domains",
      "outreach_campaigns",
      "outreach_steps",
      "outreach_enrollments",
      "outreach_sends",
    ];
    for (const tbl of tables) {
      expect(sql).toMatch(
        new RegExp(`ALTER\\s+TABLE\\s+public\\.${tbl}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY;`, "i"),
      );
      if (tbl !== "mail_accounts") {
        expect(sql).toMatch(
          new RegExp(`REVOKE\\s+ALL\\s+ON\\s+public\\.${tbl}\\s+FROM\\s+anon;`, "i"),
        );
      }
    }

    // Owner-only RLS everywhere, never bare is_admin()
    expect(sql).toContain("public.has_role('owner')");
    expect(sql).not.toContain("public.is_admin()");
    // DB-level double-send lock
    expect(sql).toMatch(/UNIQUE\s*\(\s*enrollment_id\s*,\s*step_id\s*\)/i);
  });

  it("enforces permission middleware and logAdminAction on all outreach, prospect, and mailbox credential RPCs", () => {
    const prospectsFn = fs.readFileSync(
      path.resolve(__dirname, "./prospects.functions.ts"),
      "utf-8",
    );
    const campaignsFn = fs.readFileSync(
      path.resolve(__dirname, "./campaigns.functions.ts"),
      "utf-8",
    );
    const mailFn = fs.readFileSync(path.resolve(__dirname, "../admin/mail.functions.ts"), "utf-8");

    expect(prospectsFn).toContain("requireOutreachAuth");
    expect(prospectsFn).not.toContain("requireAdminAuth");
    expect(prospectsFn).not.toContain("requireSupabaseAuth");
    expect(prospectsFn).toContain("logAdminAction");

    expect(campaignsFn).toContain("requireOutreachAuth");
    expect(campaignsFn).not.toContain("requireAdminAuth");
    expect(campaignsFn).not.toContain("requireSupabaseAuth");
    expect(campaignsFn).toContain("logAdminAction");

    // Mailbox credentials (passwords, accounts) need the dedicated mail.settings permission.
    expect(mailFn).toContain("requireMailSettingsAuth");
    expect(mailFn).toContain("requireMailAuth");
    expect(mailFn).not.toContain("requireAdminAuth");
    expect(mailFn).not.toContain("requireSupabaseAuth");
    expect(mailFn).toContain("logAdminAction");
  });

  it("keeps server-only modules and secrets out of routes, *.functions.ts, and VITE_ env vars", () => {
    const clientFacingFiles = [
      path.resolve(__dirname, "./prospects.functions.ts"),
      path.resolve(__dirname, "./campaigns.functions.ts"),
      path.resolve(__dirname, "../admin/mail.functions.ts"),
      path.resolve(__dirname, "../../routes/admin.integrations.tsx"),
      path.resolve(__dirname, "../../routes/admin.mail.tsx"),
      path.resolve(__dirname, "../../routes/admin.mail-settings.tsx"),
      path.resolve(__dirname, "../../routes/admin.prospects.tsx"),
      path.resolve(__dirname, "../../routes/admin.outreach.tsx"),
      path.resolve(__dirname, "../../components/admin/mail-accounts-manager.tsx"),
    ];

    for (const file of clientFacingFiles) {
      const src = fs.readFileSync(file, "utf-8");
      // No static top-level import of *.server or client.server
      expect(src).not.toMatch(/^import\s+(?!type\b)[^;\n]*(\.server|client\.server)/m);
      // Never expose encryption keys, cron secrets, or encrypted password column in client UI
      expect(src).not.toContain("VITE_MAIL_ENCRYPTION_KEY");
      expect(src).not.toContain("VITE_CRON_SECRET");
      expect(src).not.toContain("VITE_SMTP_PASS");
      expect(src).not.toContain("VITE_IMAP_PASS");
      expect(src).not.toContain("password_encrypted");
    }
  });

  it("never exposes password or password_encrypted in MailAccountSummary", () => {
    const accServer = fs.readFileSync(
      path.resolve(__dirname, "../admin/mail-accounts.server.ts"),
      "utf-8",
    );
    expect(accServer).toContain("hasPassword:");
    // Ensure summary mapper returns hasPassword, not password_encrypted
    const summaryBlock = accServer.slice(
      accServer.indexOf("export async function listMailAccountSummaries"),
    );
    expect(summaryBlock).not.toContain("password_encrypted: row.password_encrypted");
  });

  it("fails closed in production when MAIL_ENCRYPTION_KEY and SECRET_SALT are both missing", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MAIL_ENCRYPTION_KEY", "");
    vi.stubEnv("SECRET_SALT", "");

    expect(() => encryptMailSecret("secret-pass")).toThrow();

    vi.unstubAllEnvs();
  });

  it("enforces timing-safe CRON_SECRET verification for both Bearer and x-cron-secret headers", () => {
    vi.stubEnv("CRON_SECRET", "prod-cron-secret-value-123");

    expect(
      isAuthorizedCronRequest(
        new Request("https://volkastudio.com/api/cron/outreach-send", {
          method: "POST",
          headers: { "x-cron-secret": "prod-cron-secret-value-123" },
        }),
      ),
    ).toBe(true);

    expect(
      isAuthorizedCronRequest(
        new Request("https://volkastudio.com/api/cron/outreach-send", {
          method: "POST",
          headers: { authorization: "Bearer short" },
        }),
      ),
    ).toBe(false);

    vi.unstubAllEnvs();
  });

  it("blocks SSRF attempts targeting metadata IP, loopback, and disallowed ports", async () => {
    await expect(assertSafeMailServer("smtp", "169.254.169.254", 465)).rejects.toThrow();
    await expect(assertSafeMailServer("imap", "127.0.0.1", 993)).rejects.toThrow();
    await expect(assertSafeMailServer("smtp", "localhost", 587)).rejects.toThrow();
    await expect(assertSafeMailServer("smtp", "smtp.hostinger.com", 25)).rejects.toThrow();
    await expect(assertSafeMailServer("imap", "imap.hostinger.com", 143)).rejects.toThrow();
  });

  it("sandboxes HTML email rendering and template previews without allow-scripts", () => {
    const mailRoute = fs.readFileSync(
      path.resolve(__dirname, "../../routes/admin.mail.tsx"),
      "utf-8",
    );
    const settingsRoute = fs.readFileSync(
      path.resolve(__dirname, "../../routes/admin.mail-settings.tsx"),
      "utf-8",
    );

    expect(mailRoute).toContain("default-src 'none'");
    expect(mailRoute).not.toContain("allow-scripts");
    expect(settingsRoute).toContain('sandbox=""');
    expect(settingsRoute).not.toContain("allow-scripts");
  });

  it("points the one-click List-Unsubscribe header (RFC 8058) at the POST API, not at the HTML page", () => {
    const sender = fs.readFileSync(path.resolve(__dirname, "./sender.server.ts"), "utf-8");
    expect(sender).toContain("/api/unsubscribe?email=");
    expect(sender).not.toMatch(/List-Unsubscribe":\s*`<\$\{unsubUrl\}>`/);
  });

  it("never resends an outreach email that may already have left (no auto-retry from 'sending')", () => {
    const sender = fs.readFileSync(path.resolve(__dirname, "./sender.server.ts"), "utf-8");
    expect(sender).toContain("delivered = true");
    expect(sender).toContain("Envoi interrompu");
  });
});
