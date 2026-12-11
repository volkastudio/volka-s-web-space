import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { createUnsubscribeToken, verifyUnsubscribeToken } from "./sales/sales.server";
import { handleWebhookPost } from "./instagram/webhook.server";

describe("Single-Admin RBAC & Security Hardening", () => {
  it("fails closed in admin-middleware and admin-auth-context (no fallback to owner)", () => {
    const middlewarePath = path.resolve(__dirname, "../integrations/supabase/admin-middleware.ts");
    const contextPath = path.resolve(__dirname, "./admin/admin-auth-context.tsx");
    const topbarPath = path.resolve(__dirname, "../components/admin/admin-topbar.tsx");

    const middlewareSrc = fs.readFileSync(middlewarePath, "utf-8");
    const contextSrc = fs.readFileSync(contextPath, "utf-8");
    const topbarSrc = fs.readFileSync(topbarPath, "utf-8");

    expect(middlewareSrc).not.toContain("data.role ?? 'owner'");
    expect(middlewareSrc).toContain("VALID_ADMIN_ROLES");
    expect(contextSrc).not.toContain('|| "owner"');
    expect(topbarSrc).not.toContain('role ?? "owner"');
  });

  it("enforces permission middleware on Instagram, site settings, audit settings, and analytics maintenance", () => {
    const igSrc = fs.readFileSync(
      path.resolve(__dirname, "./instagram/instagram.functions.ts"),
      "utf-8",
    );
    const settingsSrc = fs.readFileSync(
      path.resolve(__dirname, "./admin/settings.functions.ts"),
      "utf-8",
    );
    const auditSrc = fs.readFileSync(
      path.resolve(__dirname, "./audit/audit.functions.ts"),
      "utf-8",
    );
    const analyticsSrc = fs.readFileSync(
      path.resolve(__dirname, "./analytics/analytics.functions.ts"),
      "utf-8",
    );

    expect(igSrc).not.toContain("requireAdminAuth");
    expect(igSrc).toContain("requireIntegrationsAuth");
    expect(settingsSrc).not.toContain("requireAdminAuth");
    expect(settingsSrc).toContain("requireSiteAuth");
    expect(auditSrc).toContain("requireSiteAuth");
    expect(auditSrc).toContain("requireAuditsAuth");
    expect(analyticsSrc).toContain("requireIntegrationsAuth");
    expect(analyticsSrc).toContain("requireAnalyticsAuth");
  });

  it("never leaves an admin server function open to any admin role (no bare requireAdminAuth)", () => {
    const files = [
      "./admin/cases.functions.ts",
      "./admin/inquiries.functions.ts",
      "./admin/media.functions.ts",
      "./admin/posts.functions.ts",
      "./admin/settings.functions.ts",
      "./admin/health.functions.ts",
      "./admin/mail.functions.ts",
      "./admin/team.functions.ts",
      "./analytics/analytics.functions.ts",
      "./audit/audit.functions.ts",
      "./audit/audit-report.functions.ts",
      "./instagram/instagram.functions.ts",
      "./outreach/prospects.functions.ts",
      "./outreach/campaigns.functions.ts",
      "./sales/sales.functions.ts",
      "./sales/product-analytics.functions.ts",
    ];
    for (const file of files) {
      const src = fs.readFileSync(path.resolve(__dirname, file), "utf-8");
      expect(src, file).not.toMatch(/\.middleware\(\[\s*requireAdminAuth\s*\]\)/);
      expect(src, file).not.toContain("requireSalesAuth");
    }
  });

  it("reserves team management to the owner and keeps the last active owner protected", () => {
    const teamFn = fs.readFileSync(path.resolve(__dirname, "./admin/team.functions.ts"), "utf-8");
    const teamServer = fs.readFileSync(path.resolve(__dirname, "./admin/team.server.ts"), "utf-8");
    const migration = fs.readFileSync(
      path.resolve(__dirname, "../../supabase/migrations/20261210130000_multi_admin_roles.sql"),
      "utf-8",
    );

    expect(teamFn).toContain("requireTeamAuth");
    expect(teamServer).toContain("assertNotLastOwner");
    expect(teamServer).toContain("assertNotSelf");
    expect(teamServer).toContain("logAdminAction");
    expect(migration).toContain("guard_last_owner");
    expect(migration).toMatch(/REVOKE\s+INSERT,\s*UPDATE,\s*DELETE\s+ON\s+public\.admin_users\s+FROM\s+anon,\s*authenticated/i);
  });

  it("includes RLS hardening migration locking admin tables to owner and revoking ig_connection & log writes", () => {
    const migrationPath = path.resolve(
      __dirname,
      "../../supabase/migrations/20261128000000_single_admin_rls_hardening.sql",
    );
    expect(fs.existsSync(migrationPath)).toBe(true);

    const sql = fs.readFileSync(migrationPath, "utf-8");
    expect(sql).toMatch(/REVOKE\s+ALL\s+ON\s+public\.ig_connection\s+FROM\s+anon,\s*authenticated;/i);
    expect(sql).toContain("public.has_role('owner')");
    expect(sql).toMatch(/DROP\s+POLICY\s+IF\s+EXISTS\s+"admin inserts security events"/i);
    expect(sql).toMatch(/DROP\s+POLICY\s+IF\s+EXISTS\s+"admin manages health checks"/i);
    expect(sql).toMatch(/DROP\s+POLICY\s+IF\s+EXISTS\s+"admin inserts login attempts"/i);
    expect(sql).toMatch(/DROP\s+POLICY\s+IF\s+EXISTS\s+"admin inserts audit log"/i);
  });

  it("signs and verifies HMAC unsubscribe tokens with timing-safe comparison", () => {
    const salt = "test-unsubscribe-secret-salt";
    const email = "Buyer@Example.com";
    const token = createUnsubscribeToken(email, salt);

    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(verifyUnsubscribeToken("buyer@example.com", token, salt)).toBe(true);
    expect(verifyUnsubscribeToken("other@example.com", token, salt)).toBe(false);
    expect(verifyUnsubscribeToken(email, "0".repeat(64), salt)).toBe(false);
    expect(verifyUnsubscribeToken(email, token, "wrong-salt")).toBe(false);
  });

  it("rejects Instagram webhook POST in production when IG_APP_SECRET is missing", async () => {
    const prevEnv = process.env["NODE_ENV"];
    const prevSecret = process.env["IG_APP_SECRET"];
    try {
      process.env["NODE_ENV"] = "production";
      delete process.env["IG_APP_SECRET"];

      const req = new Request("https://volkastudio.com/api/ig/webhook", {
        method: "POST",
        body: JSON.stringify({ object: "instagram", entry: [] }),
      });

      const res = await handleWebhookPost(req);
      expect(res.status).toBe(500);
    } finally {
      if (prevEnv !== undefined) process.env["NODE_ENV"] = prevEnv;
      else delete process.env["NODE_ENV"];
      if (prevSecret !== undefined) process.env["IG_APP_SECRET"] = prevSecret;
      else delete process.env["IG_APP_SECRET"];
    }
  });
});
