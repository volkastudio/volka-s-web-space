import { describe, expect, it, vi } from "vitest";
import {
  decryptMailSecret,
  encryptMailSecret,
  isPrivateOrReservedIp,
  validateMailHostSyntax,
  validateMailPort,
} from "@/lib/admin/mail-crypto.server";
import { isAuthorizedCronRequest } from "@/lib/outreach/cron-auth.server";
import { parseProspectCsvText } from "@/lib/outreach/prospect-csv";
import {
  appendOutreachUtms,
  buildWhatsAppLink,
  classifyEmailHeaders,
  computeThreadKey,
  effectiveDailyLimit,
  evaluateProspectEligibility,
  extractBouncedRecipientEmail,
  isSoftBounce,
  normalizeCountryCode,
  renderTemplateText,
  shouldAutoPauseForBounces,
  type CountryRuleRecord,
} from "@/lib/outreach/rules";

describe("Mail credential encryption & SSRF protection", () => {
  it("encrypts and decrypts mailbox passwords using AES-256-GCM", () => {
    vi.stubEnv("MAIL_ENCRYPTION_KEY", "test-key-32-bytes-minimum-entropy-ok");
    const secret = "S3cr3t!Hostinger#2026";
    const encrypted = encryptMailSecret(secret);
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain(secret);
    expect(decryptMailSecret(encrypted)).toBe(secret);

    // Tampering with ciphertext fails authentication
    const tampered = encrypted.slice(0, -4) + "AAAA";
    expect(() => decryptMailSecret(tampered)).toThrow();
    vi.unstubAllEnvs();
  });

  it("rejects private, loopback, and metadata IPs (SSRF guard)", () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("10.0.0.5")).toBe(true);
    expect(isPrivateOrReservedIp("172.16.4.2")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.10")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("185.199.108.153")).toBe(false);

    expect(() => validateMailHostSyntax("localhost")).toThrow();
    expect(() => validateMailHostSyntax("mail.internal")).toThrow();
    expect(() => validateMailHostSyntax("127.0.0.1")).toThrow();
    expect(validateMailHostSyntax("smtp.hostinger.com")).toBe("smtp.hostinger.com");

    expect(validateMailPort("smtp", 465)).toBe(465);
    expect(validateMailPort("smtp", 587)).toBe(587);
    expect(() => validateMailPort("smtp", 25)).toThrow();
    expect(validateMailPort("imap", 993)).toBe(993);
    expect(() => validateMailPort("imap", 143)).toThrow();
  });
});

describe("Cron endpoint auth", () => {
  it("validates Bearer CRON_SECRET in constant time and fails closed when unset", () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(isAuthorizedCronRequest(new Request("https://volkastudio.com/api/cron/mail-sync"))).toBe(
      false,
    );

    vi.stubEnv("CRON_SECRET", "super-secret-cron-token");
    expect(
      isAuthorizedCronRequest(
        new Request("https://volkastudio.com/api/cron/mail-sync", {
          headers: { authorization: "Bearer wrong-secret" },
        }),
      ),
    ).toBe(false);
    expect(
      isAuthorizedCronRequest(
        new Request("https://volkastudio.com/api/cron/mail-sync", {
          headers: { authorization: "Bearer super-secret-cron-token" },
        }),
      ),
    ).toBe(true);
    vi.unstubAllEnvs();
  });
});

describe("Warmup caps, bounce thresholds, and compliance rules", () => {
  it("applies progressive warmup limits (5 -> 10 -> configured cap)", () => {
    const now = Date.UTC(2026, 11, 15, 12, 0, 0);
    const day0 = new Date(now - 2 * 86_400_000).toISOString();
    const day9 = new Date(now - 9 * 86_400_000).toISOString();
    const day20 = new Date(now - 20 * 86_400_000).toISOString();

    expect(
      effectiveDailyLimit({ daily_limit: 35, warmup_enabled: true, warmup_started_at: day0 }, now),
    ).toBe(5);
    expect(
      effectiveDailyLimit({ daily_limit: 35, warmup_enabled: true, warmup_started_at: day9 }, now),
    ).toBe(10);
    expect(
      effectiveDailyLimit({ daily_limit: 35, warmup_enabled: true, warmup_started_at: day20 }, now),
    ).toBe(35);
    expect(
      effectiveDailyLimit({ daily_limit: 35, warmup_enabled: false, warmup_started_at: day0 }, now),
    ).toBe(35);
  });

  it("triggers auto-pause when bounce rate >= 3% over recent sample", () => {
    const smallSample = Array.from({ length: 5 }, () => ({ bounced: true }));
    expect(shouldAutoPauseForBounces(smallSample)).toBe(false);

    const healthy = Array.from({ length: 50 }, (_, i) => ({ bounced: i === 0 })); // 2%
    expect(shouldAutoPauseForBounces(healthy)).toBe(false);

    const unhealthy = Array.from({ length: 50 }, (_, i) => ({ bounced: i < 2 })); // 4%
    expect(shouldAutoPauseForBounces(unhealthy)).toBe(true);
  });

  it("evaluates country rules, domain blocks, suppressions, and existing clients", () => {
    const rules = new Map<string, CountryRuleRecord>([
      ["FR", { country_code: "FR", country_name: "France", regime: "allowed", note: "" }],
      [
        "DE",
        { country_code: "DE", country_name: "Allemagne", regime: "consent_required", note: "" },
      ],
      ["KP", { country_code: "KP", country_name: "Interdit", regime: "forbidden", note: "" }],
    ]);

    const base = {
      suppressedEmails: new Set(["stop@example.fr"]),
      suppressedDomains: new Set(["concurrent.fr"]),
      existingClientEmails: new Set(["client@acme.fr"]),
      countryRules: rules,
    };

    expect(
      evaluateProspectEligibility({
        ...base,
        email: "founder@studio.fr",
        country: "France",
        legalBasis: "legitimate_interest",
        status: "new",
        emailStatus: "unverified",
      }).eligible,
    ).toBe(true);

    expect(
      evaluateProspectEligibility({
        ...base,
        email: "hans@firma.de",
        country: "DE",
        legalBasis: "legitimate_interest",
        status: "new",
        emailStatus: "unverified",
      }).eligible,
    ).toBe(false);

    expect(
      evaluateProspectEligibility({
        ...base,
        email: "hans@firma.de",
        country: "DE",
        legalBasis: "consent",
        status: "new",
        emailStatus: "unverified",
      }).eligible,
    ).toBe(true);

    expect(
      evaluateProspectEligibility({
        ...base,
        email: "alice@sub.concurrent.fr",
        country: "FR",
        legalBasis: "legitimate_interest",
        status: "new",
        emailStatus: "unverified",
      }).eligible,
    ).toBe(false);

    expect(
      evaluateProspectEligibility({
        ...base,
        email: "client@acme.fr",
        country: "FR",
        legalBasis: "legitimate_interest",
        status: "new",
        emailStatus: "unverified",
      }).eligible,
    ).toBe(false);

    // Un prospect qui a répondu ou dont le dossier est clos ne doit plus recevoir de prospection.
    for (const status of ["replied", "qualified", "proposal", "won", "lost"]) {
      expect(
        evaluateProspectEligibility({
          ...base,
          email: "founder@studio.fr",
          country: "FR",
          legalBasis: "legitimate_interest",
          status,
          emailStatus: "unverified",
        }).eligible,
      ).toBe(false);
    }
  });
});

describe("Templates, UTMs, WhatsApp links, headers, and CSV parsing", () => {
  it("renders template variables and injects UTMs only on Volka links (not unsubscribe)", () => {
    const text = renderTemplateText(
      "Bonjour {{prénom}} de {{société}}, voir {{lien_site}}/audit et {{lien_desinscription}}",
      {
        first_name: "Camille",
        company: "Atelier",
        site_url: "https://volkastudio.com",
        unsubscribe_url: "https://volkastudio.com/sales/unsubscribe?email=a@b.fr&token=xyz",
      },
    );
    const withUtm = appendOutreachUtms(text, "q1-archi", "https://volkastudio.com");
    expect(withUtm).toContain("Bonjour Camille de Atelier");
    expect(withUtm).toContain("utm_source=outreach");
    expect(withUtm).toContain("utm_campaign=q1-archi");
    expect(withUtm).toContain("/sales/unsubscribe?email=a@b.fr&token=xyz");
    expect(withUtm).not.toContain("unsubscribe?email=a@b.fr&token=xyz&utm_source");
  });

  it("renders the {{signature}} variable", () => {
    expect(renderTemplateText("Cordialement,\n{{signature}}", { signature: "Durock\nVolka" })).toBe(
      "Cordialement,\nDurock\nVolka",
    );
  });

  it("builds wa.me links with prefilled message", () => {
    expect(buildWhatsAppLink("+229 90 12 34 56", "Bonjour Camille")).toBe(
      "https://wa.me/22990123456?text=Bonjour%20Camille",
    );
    expect(buildWhatsAppLink("", "Bonjour")).toBeNull();
  });

  it("classifies bounces, auto-replies, and extracts bounced recipient emails", () => {
    expect(
      classifyEmailHeaders({
        fromAddress: "mailer-daemon@googlemail.com",
        subject: "Delivery Status Notification (Failure)",
        bodyText: "550 5.1.1 The email account does not exist",
      }),
    ).toBe("bounce");

    expect(
      classifyEmailHeaders({
        fromAddress: "jean@client.fr",
        subject: "Re: Votre projet",
        autoSubmitted: "auto-replied",
      }),
    ).toBe("auto_reply");

    expect(
      classifyEmailHeaders({
        fromAddress: "jean@client.fr",
        subject: "Re: Votre projet",
        autoSubmitted: "no",
      }),
    ).toBe("normal");

    const extracted = extractBouncedRecipientEmail(
      "Final-Recipient: rfc822; prospect.inconnu@exemple.fr\nAction: failed",
      new Set(["hello@volkastudio.com"]),
    );
    expect(extracted).toBe("prospect.inconnu@exemple.fr");

    // Sans en-tête explicite, on ne devine plus une adresse au hasard dans le corps du message.
    const body = "Votre message à jean@autre.fr n'a pas pu être remis.";
    expect(extractBouncedRecipientEmail(body, new Set())).toBeNull();
    expect(extractBouncedRecipientEmail(body, new Set(), new Set(["jean@autre.fr"]))).toBe(
      "jean@autre.fr",
    );

    // Rebond temporaire (4.x.x, boîte pleine) vs définitif (5.x.x)
    expect(isSoftBounce("Status: 4.2.2\nmailbox full")).toBe(true);
    expect(isSoftBounce("Status: 5.1.1\nuser unknown")).toBe(false);
    expect(normalizeCountryCode("Royaume-Uni")).toBe("GB");
    expect(
      computeThreadKey({
        inReplyTo: "<msg-1@volkastudio.com>",
        subject: "Re: Test",
        contactAddress: "a@b.fr",
      }),
    ).toBe("msg-1@volkastudio.com");
  });

  it("parses prospect CSV rows with French/English headers and flags missing mandatory fields", () => {
    const csv = `email;prénom;société;pays;source\ncamille@studio.fr;Camille;Atelier;France;linkedin\ninvalid-email;Bob;Test;;`;
    const rows = parseProspectCsvText(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.country).toBe("FR");
    expect(rows[0]?.error).toBeUndefined();
    expect(rows[1]?.error).toBeTruthy();
  });
});
