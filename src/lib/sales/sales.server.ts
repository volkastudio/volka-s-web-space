// Server-side logic for Phase 14: Digital Sales Pages, Regions & Buyers
import crypto from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";
import { hashIdentifier } from "@/lib/admin/security.server";
import { DEFAULT_SALES_PAGE_CONFIG, resolvePageConfig, type SalesPageConfig } from "./sales-config";
import { mapCsvRow } from "./product-csv";

const UNSUBSCRIBE_WINDOW_MS = 60 * 60 * 1000;
const UNSUBSCRIBE_MAX_PER_HOUR = 5;
const unsubscribeRateMap = new Map<string, number[]>();

export function createUnsubscribeToken(email: string, secretSalt?: string): string {
  const salt = secretSalt ?? process.env["SECRET_SALT"] ?? "";
  if (!salt) return "";
  return crypto.createHmac("sha256", salt).update(email.trim().toLowerCase(), "utf8").digest("hex");
}

export function verifyUnsubscribeToken(email: string, token: string, secretSalt?: string): boolean {
  const expected = createUnsubscribeToken(email, secretSalt);
  if (!expected || !token) return false;
  try {
    const expectedBuf = Buffer.from(expected, "hex");
    const receivedBuf = Buffer.from(token.trim(), "hex");
    if (expectedBuf.length !== receivedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, receivedBuf);
  } catch {
    return false;
  }
}

// Tables/columns added after the last Supabase type generation (page_config, product_contacts).
// Regenerate src/integrations/supabase/types.ts to drop this loose handle.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const looseDb = supabaseAdmin as unknown as { from: (table: string) => any };

export interface DigitalProductWithRegions {
  id: string;
  slug: string;
  title: string;
  headline: string;
  cover_image: string | null;
  description: string;
  features: string[];
  faq: { q: string; a: string }[];
  status: "draft" | "published" | "archived";
  trigger_keyword: string | null;
  views_count: number;
  cta_clicks_count: number;
  outbound_clicks_count: number;
  /** Editable texts and optional email step (per page, from the back office). */
  page_config: SalesPageConfig;
  regions: {
    id: string;
    region_key: string;
    label_fr: string;
    label_en: string;
    checkout_url: string;
    platform_name: string;
    sort_order: number;
  }[];
}

/**
 * Turns what an admin typed into an absolute http(s) URL.
 * "whop.com/x" -> "https://whop.com/x"; "//whop.com" -> "https://whop.com".
 * Returns null when it cannot be a valid web address (so it never becomes a relative link).
 */
export function normalizeCheckoutUrl(raw: string): string | null {
  let value = (raw || "").trim();
  if (!value) return null;

  if (value.startsWith("//")) {
    value = `https:${value}`;
  } else if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    // No scheme typed: assume https
    value = `https://${value.replace(/^\/+/, "")}`;
  }

  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Public: fetches published product and its active regions by slug.
 */
export async function getProductBySlug(slug: string): Promise<DigitalProductWithRegions | null> {
  const { data: product, error } = await supabaseAdmin
    .from("digital_products")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (error || !product) {
    return null;
  }

  // Fetch active regions
  const { data: regions } = await supabaseAdmin
    .from("product_regions")
    .select("id, region_key, label_fr, label_en, checkout_url, platform_name, sort_order")
    .eq("product_id", product.id)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  // Increment views_count asynchronously (fire & forget)
  void (async () => {
    try {
      await supabaseAdmin
        .from("digital_products")
        .update({ views_count: (product.views_count || 0) + 1 })
        .eq("id", product.id);
    } catch (err) {
      console.warn("Failed to increment views_count:", err);
    }
  })();

  const publicConfig = resolvePageConfig(
    (product as unknown as Record<string, unknown>)["page_config"],
  );

  return {
    ...product,
    features: (product.features as unknown as string[]) || [],
    faq: (product.faq as unknown as { q: string; a: string }[]) || [],
    // The file link of a free product is only handed out after the visitor has left an email.
    page_config: { ...publicConfig, free: { ...publicConfig.free, file_url: "" } },
    regions: regions || [],
  };
}

/**
 * Public: stores an email entered on a sales page before the redirect to the checkout.
 * Never blocks a sale: callers redirect even if this fails.
 */
export async function captureProductContact(
  input: {
    slug: string;
    regionKey?: string | undefined;
    email: string;
    name?: string | undefined;
    marketingConsent?: boolean | undefined;
    sourceTag?: string | undefined;
  },
  clientIp?: string,
): Promise<{ success: boolean }> {
  const parsed = z
    .object({
      email: z.string().trim().toLowerCase().email().max(200),
      name: z.string().trim().max(120).optional(),
    })
    .safeParse({ email: input.email, name: input.name });
  if (!parsed.success) return { success: false };

  const { data: product } = await supabaseAdmin
    .from("digital_products")
    .select("*")
    .eq("slug", input.slug)
    .eq("status", "published")
    .maybeSingle();
  if (!product) return { success: false };

  const config = resolvePageConfig((product as unknown as Record<string, unknown>)["page_config"]);
  if (config.capture.mode === "off" && !config.free.enabled) return { success: false };

  const salt = process.env["SECRET_SALT"] || "";
  const hashedIp = clientIp && salt ? await hashIdentifier(clientIp, salt) : null;

  // Light rate limit: 10 entries per hashed IP per hour
  if (hashedIp) {
    const cutoff = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await looseDb
      .from("product_contacts")
      .select("id", { count: "exact", head: true })
      .eq("hashed_ip", hashedIp)
      .gte("created_at", cutoff);
    if ((count ?? 0) >= 10) return { success: false };
  }

  const consent = Boolean(input.marketingConsent) && config.capture.consent_label.length > 0;
  const nowIso = new Date().toISOString();

  const { data: existing } = await looseDb
    .from("product_contacts")
    .select("id, marketing_consent")
    .eq("product_id", product.id)
    .eq("email", parsed.data.email)
    .maybeSingle();

  if (existing) {
    // Never downgrade an earlier "yes"; only upgrade it.
    const patch: Record<string, unknown> = {
      region_key: input.regionKey ?? null,
      ...(parsed.data.name ? { name: parsed.data.name } : {}),
      ...(consent && !existing.marketing_consent
        ? {
            marketing_consent: true,
            consent_text: config.capture.consent_label,
            consent_at: nowIso,
          }
        : {}),
    };
    const { error } = await looseDb.from("product_contacts").update(patch).eq("id", existing.id);
    return { success: !error };
  }

  const { error } = await looseDb.from("product_contacts").insert({
    product_id: product.id,
    email: parsed.data.email,
    name: parsed.data.name || null,
    region_key: input.regionKey ?? null,
    marketing_consent: consent,
    consent_text: consent ? config.capture.consent_label : null,
    consent_at: consent ? nowIso : null,
    source_tag: input.sourceTag?.slice(0, 120) || null,
    hashed_ip: hashedIp,
  });
  return { success: !error };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;");
}

export type ClaimFreeProductResult =
  | { success: true; downloadUrl: string; emailed: boolean }
  | { success: false; error: string };

/**
 * Public: a visitor asks for a free product. Stores the contact (with the marketing consent they chose),
 * emails them the link and returns the same link so the page can offer an immediate download.
 * The email is transactional (they asked for the file); marketing mail still needs the consent box.
 * A mail failure never hides the download.
 */
export async function claimFreeProduct(
  input: {
    slug: string;
    email: string;
    name?: string | undefined;
    marketingConsent?: boolean | undefined;
    sourceTag?: string | undefined;
  },
  clientIp?: string,
): Promise<ClaimFreeProductResult> {
  const { data: product } = await supabaseAdmin
    .from("digital_products")
    .select("*")
    .eq("slug", input.slug)
    .eq("status", "published")
    .maybeSingle();
  if (!product) return { success: false, error: "Cette page n'est pas disponible." };

  const config = resolvePageConfig((product as unknown as Record<string, unknown>)["page_config"]);
  if (!config.free.enabled) {
    return { success: false, error: "Ce produit n'est pas gratuit." };
  }
  const fileUrl = normalizeCheckoutUrl(config.free.file_url);
  if (!fileUrl) {
    console.error(`Free product ${input.slug} has no valid file link.`);
    return {
      success: false,
      error: "Le document n'est pas encore disponible. Revenez bientôt.",
    };
  }

  const email = input.email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 200) {
    return { success: false, error: "Entrez une adresse email valide." };
  }

  const stored = await captureProductContact(
    {
      slug: input.slug,
      email,
      name: input.name,
      marketingConsent: input.marketingConsent,
      sourceTag: input.sourceTag,
    },
    clientIp,
  );
  if (!stored.success) {
    return {
      success: false,
      error: "Nous n'avons pas pu enregistrer votre demande. Réessayez dans un instant.",
    };
  }

  let emailed = false;
  try {
    if (process.env["SMTP_HOST"] && process.env["MAIL_FROM"]) {
      const { getTransporter } = await import("@/lib/mailer.server");
      const siteUrl = (process.env["SITE_URL"] || "https://volkastudio.com").replace(/\/$/, "");
      const firstName = (input.name ?? "").trim().slice(0, 60);
      const hello = firstName ? `Bonjour ${firstName},` : "Bonjour,";
      const intro =
        config.free.email_message.trim() ||
        `Voici le lien pour télécharger « ${product.title} ».`;
      const subject = config.free.email_subject.trim() || `Votre document : ${product.title}`;
      const text = `${hello}\n\n${intro}\n\n${config.free.file_label} :\n${fileUrl}\n\nVolka Studio\n${siteUrl}\n\nVous recevez cet email parce que vous avez demandé ce document sur notre site.${
        input.marketingConsent ? "" : " Nous ne vous enverrons pas d'autres messages."
      }\n`;
      const html = `<!DOCTYPE html><html lang="fr"><body style="margin:0;padding:24px;background:#f6f4ee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0e1c12"><div style="max-width:520px;margin:0 auto;background:#ffffff;padding:28px;border-radius:4px"><p style="margin:0 0 14px;font-size:15px">${escapeHtml(hello)}</p><p style="margin:0 0 20px;font-size:15px;line-height:1.6;white-space:pre-line">${escapeHtml(intro)}</p><p style="margin:0 0 24px"><a href="${escapeHtml(fileUrl)}" style="display:inline-block;background:#c8853a;color:#0e1c12;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:3px;font-size:15px">${escapeHtml(config.free.file_label)}</a></p><p style="margin:0;font-size:12px;line-height:1.5;color:#5b6b60">Si le bouton ne s'ouvre pas, copiez ce lien dans votre navigateur :<br>${escapeHtml(fileUrl)}</p><p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#5b6b60">Vous recevez cet email parce que vous avez demandé ce document sur ${escapeHtml(siteUrl.replace(/^https?:\/\//, ""))}.${
        input.marketingConsent ? "" : " Nous ne vous enverrons pas d'autres messages."
      }</p></div></body></html>`;
      await getTransporter().sendMail({
        from: process.env["MAIL_FROM"],
        to: email,
        subject,
        text,
        html,
      });
      emailed = true;
    }
  } catch (err) {
    console.error("Free product email failed:", err);
  }

  return { success: true, downloadUrl: fileUrl, emailed };
}

/**
 * Admin: contacts collected on one sales page (most recent first).
 */
export async function listAdminProductContacts(productId: string) {
  const { data, error } = await looseDb
    .from("product_contacts")
    .select("id, created_at, email, name, region_key, marketing_consent, source_tag")
    .eq("product_id", productId)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []) as {
    id: string;
    created_at: string;
    email: string;
    name: string | null;
    region_key: string | null;
    marketing_consent: boolean;
    source_tag: string | null;
  }[];
}

/**
 * Increments CTA click count for a product page.
 */
export async function recordCtaClick(slug: string): Promise<void> {
  const { data: product } = await supabaseAdmin
    .from("digital_products")
    .select("id, cta_clicks_count")
    .eq("slug", slug)
    .maybeSingle();

  if (product) {
    await supabaseAdmin
      .from("digital_products")
      .update({ cta_clicks_count: (product.cta_clicks_count || 0) + 1 })
      .eq("id", product.id);
  }
}

/**
 * Resolves destination checkout URL for a chosen region and increments outbound clicks.
 */
export async function resolveRegionRedirect(
  slug: string,
  regionKey: string,
  sourceTag?: string,
): Promise<string | null> {
  const { data: product } = await supabaseAdmin
    .from("digital_products")
    .select("id, outbound_clicks_count")
    .eq("slug", slug)
    .maybeSingle();

  if (!product) return null;

  const { data: region } = await supabaseAdmin
    .from("product_regions")
    .select("checkout_url")
    .eq("product_id", product.id)
    .eq("region_key", regionKey)
    .maybeSingle();

  if (!region) return null;

  // Increment outbound click
  await supabaseAdmin
    .from("digital_products")
    .update({ outbound_clicks_count: (product.outbound_clicks_count || 0) + 1 })
    .eq("id", product.id);

  // Always resolve to an absolute URL (older rows may have been saved without https://)
  const normalized = normalizeCheckoutUrl(region.checkout_url);
  if (!normalized) {
    console.error(`Invalid checkout URL for ${slug}/${regionKey}: ${region.checkout_url}`);
    return null;
  }

  // Append UTM tracking
  const url = new URL(normalized);
  url.searchParams.set("utm_source", "volka");
  url.searchParams.set("utm_campaign", slug);
  if (sourceTag) {
    url.searchParams.set("utm_content", sourceTag);
  }
  return url.toString();
}

/**
 * Admin: List all digital products with full region configurations.
 */
export async function listAdminProducts() {
  const { data, error } = await supabaseAdmin
    .from("digital_products")
    .select("*, product_regions(*)")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data || [];
}

/**
 * Admin: Get single digital product by ID with full regions.
 */
export async function getAdminProductById(id: string) {
  const { data, error } = await supabaseAdmin
    .from("digital_products")
    .select("*, product_regions(*)")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

/**
 * Admin: Upsert product and its regions.
 */
export async function saveAdminProduct(params: {
  id?: string;
  slug: string;
  title: string;
  headline: string;
  cover_image?: string;
  description: string;
  features: string[];
  faq: { q: string; a: string }[];
  status: "draft" | "published" | "archived";
  trigger_keyword?: string;
  page_config?: unknown;
  regions: {
    region_key: string;
    label_fr: string;
    label_en: string;
    checkout_url: string;
    platform_name: string;
    sort_order: number;
    is_active: boolean;
  }[];
}) {
  const now = new Date().toISOString();

  // 0. Validate and normalise every checkout link BEFORE touching the database,
  //    so a typo can never wipe the existing regions.
  const normalizedRegions = (params.regions ?? []).map((r) => {
    const checkoutUrl = normalizeCheckoutUrl(r.checkout_url);
    if (!checkoutUrl) {
      throw new Error(
        `Lien invalide pour la région "${r.label_fr || r.region_key}" : "${r.checkout_url}". Exemple : https://whop.com/votre-produit`,
      );
    }
    return { ...r, checkout_url: checkoutUrl };
  });

  // 1. Upsert product
  const productPayload = {
    slug: params.slug.toLowerCase().trim(),
    title: params.title.trim(),
    headline: params.headline.trim(),
    cover_image: params.cover_image || null,
    description: params.description.trim(),
    features: params.features,
    faq: params.faq,
    status: params.status,
    trigger_keyword: params.trigger_keyword?.trim() || null,
    page_config: resolvePageConfig(params.page_config),
    updated_at: now,
  };

  let productId = params.id;

  if (productId) {
    const { error } = await supabaseAdmin
      .from("digital_products")
      .update(productPayload)
      .eq("id", productId);
    if (error) throw new Error(error.message);
  } else {
    const { data: newProd, error } = await supabaseAdmin
      .from("digital_products")
      .insert(productPayload)
      .select("id")
      .single();
    if (error || !newProd) throw new Error(error?.message || "Erreur création produit");
    productId = newProd.id;
  }

  // 2. Replace regions
  if (productId && params.regions) {
    await supabaseAdmin.from("product_regions").delete().eq("product_id", productId);

    if (normalizedRegions.length > 0) {
      const regionsToInsert = normalizedRegions.map((r, i) => ({
        product_id: productId,
        region_key: r.region_key,
        label_fr: r.label_fr,
        label_en: r.label_en,
        checkout_url: r.checkout_url,
        platform_name: r.platform_name || "whop",
        sort_order: r.sort_order ?? i,
        is_active: r.is_active ?? true,
      }));

      await supabaseAdmin.from("product_regions").insert(regionsToInsert);
    }
  }

  return { success: true, productId };
}

/**
 * Admin: Clone product to quickly create next offer.
 */
export async function duplicateAdminProduct(id: string) {
  const { data: original, error } = await supabaseAdmin
    .from("digital_products")
    .select("*, product_regions(*)")
    .eq("id", id)
    .single();

  if (error || !original) throw new Error("Produit introuvable");

  const newSlug = `${original.slug}-copie-${Date.now().toString().slice(-4)}`;
  const { data: cloned, error: cloneErr } = await supabaseAdmin
    .from("digital_products")
    .insert({
      slug: newSlug,
      title: `${original.title} (Copie)`,
      headline: original.headline,
      cover_image: original.cover_image,
      description: original.description,
      features: original.features,
      faq: original.faq,
      status: "draft",
      trigger_keyword: original.trigger_keyword,
      ...({
        page_config: (original as unknown as Record<string, unknown>)["page_config"] ?? {},
      } as object),
    })
    .select("id")
    .single();

  if (cloneErr || !cloned) throw new Error(cloneErr?.message || "Erreur duplication");

  // Clone regions
  const regions =
    (original as unknown as { product_regions: Record<string, unknown>[] }).product_regions || [];
  if (regions.length > 0) {
    const clonedRegions = regions.map((r) => ({
      product_id: cloned.id,
      region_key: r["region_key"] as string,
      label_fr: r["label_fr"] as string,
      label_en: r["label_en"] as string,
      checkout_url: r["checkout_url"] as string,
      platform_name: r["platform_name"] as string,
      sort_order: (r["sort_order"] as number) || 0,
      is_active: r["is_active"] !== false,
    }));
    await supabaseAdmin.from("product_regions").insert(clonedRegions);
  }

  return cloned;
}

/**
 * Admin: List buyers with pagination, search, and consent filters.
 */
export async function listAdminBuyers(params: {
  search?: string;
  consent?: string;
  platform?: string;
  limit?: number;
  offset?: number;
}) {
  let query = supabaseAdmin
    .from("buyers")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false });

  if (params.consent && params.consent !== "all") {
    query = query.eq("marketing_consent", params.consent as "yes" | "no" | "unknown");
  }

  if (params.platform && params.platform !== "all") {
    query = query.eq("platform", params.platform);
  }

  if (params.search && params.search.trim()) {
    const q = params.search.trim().toLowerCase();
    query = query.or(`email.ilike.%${q}%,name.ilike.%${q}%,product_title.ilike.%${q}%`);
  }

  const limit = params.limit ?? 50;
  const offset = params.offset ?? 0;
  query = query.range(offset, offset + limit - 1);

  const { data, count, error } = await query;
  if (error) throw new Error(error.message);

  return { buyers: data || [], totalCount: count || 0 };
}

/**
 * Admin: Add buyer manually.
 */
export async function createAdminBuyer(params: {
  email: string;
  name?: string;
  country?: string;
  product_id?: string;
  product_title: string;
  platform: string;
  platform_order_ref?: string;
  amount_cents?: number;
  currency?: string;
  marketing_consent: "yes" | "no" | "unknown";
  consent_note?: string;
  source_tag?: string;
}) {
  const { data, error } = await supabaseAdmin
    .from("buyers")
    .insert({
      email: params.email.toLowerCase().trim(),
      name: params.name?.trim() || null,
      country: params.country?.trim() || null,
      product_id: params.product_id || null,
      product_title: params.product_title.trim(),
      platform: params.platform,
      platform_order_ref: params.platform_order_ref?.trim() || null,
      amount_cents: params.amount_cents ?? null,
      currency: params.currency || "EUR",
      marketing_consent: params.marketing_consent,
      consent_note: params.consent_note?.trim() || null,
      source_tag: params.source_tag?.trim() || null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

/**
 * Admin: Bulk import buyers from CSV.
 * Avoids duplicates based on platform_order_ref or email+product_title.
 */
export async function importAdminBuyersBatch(
  rows: {
    email: string;
    name?: string;
    country?: string;
    product_title: string;
    platform: string;
    platform_order_ref?: string;
    amount_cents?: number;
    currency?: string;
    marketing_consent?: "yes" | "no" | "unknown";
    consent_note?: string;
    source_tag?: string;
  }[],
): Promise<{ importedCount: number; skippedCount: number; errors: string[] }> {
  let importedCount = 0;
  let skippedCount = 0;
  const errors: string[] = [];

  for (const row of rows) {
    if (!row.email || !row.product_title) {
      skippedCount++;
      continue;
    }

    const email = row.email.toLowerCase().trim();

    // Check duplicate
    let isDuplicate = false;
    if (row.platform_order_ref) {
      const { count } = await supabaseAdmin
        .from("buyers")
        .select("id", { count: "exact", head: true })
        .eq("platform_order_ref", row.platform_order_ref.trim());
      if ((count ?? 0) > 0) isDuplicate = true;
    } else {
      const { count } = await supabaseAdmin
        .from("buyers")
        .select("id", { count: "exact", head: true })
        .eq("email", email)
        .eq("product_title", row.product_title.trim());
      if ((count ?? 0) > 0) isDuplicate = true;
    }

    if (isDuplicate) {
      skippedCount++;
      continue;
    }

    const { error } = await supabaseAdmin.from("buyers").insert({
      email,
      name: row.name?.trim() || null,
      country: row.country?.trim() || null,
      product_title: row.product_title.trim(),
      platform: row.platform || "manual",
      platform_order_ref: row.platform_order_ref?.trim() || null,
      amount_cents: row.amount_cents ?? null,
      currency: row.currency || "EUR",
      marketing_consent: row.marketing_consent || "unknown",
      consent_note: row.consent_note?.trim() || "Import CSV",
      source_tag: row.source_tag?.trim() || null,
    });

    if (error) {
      errors.push(`Erreur pour ${email}: ${error.message}`);
    } else {
      importedCount++;
    }
  }

  return { importedCount, skippedCount, errors };
}

/**
 * Admin: fetches email sequences with their steps and send counts.
 * Phase 14.2
 */
export async function getAdminEmailSequences() {
  const { data: sequences, error } = await supabaseAdmin
    .from("email_sequences")
    .select("*, email_sequence_steps(*)")
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);

  const { count: scheduledCount } = await supabaseAdmin
    .from("email_sends")
    .select("id", { count: "exact", head: true })
    .eq("status", "scheduled");

  const { count: sentCount } = await supabaseAdmin
    .from("email_sends")
    .select("id", { count: "exact", head: true })
    .eq("status", "sent");

  const { count: suppressionsCount } = await supabaseAdmin
    .from("email_suppressions")
    .select("id", { count: "exact", head: true });

  return {
    sequences: sequences || [],
    stats: {
      scheduled: scheduledCount ?? 0,
      sent: sentCount ?? 0,
      suppressed: suppressionsCount ?? 0,
    },
  };
}

/**
 * Admin: toggle sequence active/inactive status.
 */
export async function toggleSequenceActive(sequenceId: string, active: boolean) {
  const { error } = await supabaseAdmin
    .from("email_sequences")
    .update({ active, updated_at: new Date().toISOString() })
    .eq("id", sequenceId);

  if (error) throw new Error(error.message);
  return { success: true };
}

/**
 * Admin: update a sequence step (delay_days, subject_fr, body_fr).
 */
export async function updateSequenceStep(
  stepId: string,
  patch: { delay_days?: number; subject_fr?: string; body_fr?: string },
) {
  const { error } = await supabaseAdmin.from("email_sequence_steps").update(patch).eq("id", stepId);

  if (error) throw new Error(error.message);
  return { success: true };
}

/**
 * Admin: send a test email for a sequence step.
 */
export async function sendTestSequenceEmail(stepId: string, recipientEmail: string) {
  const { data: step, error } = await supabaseAdmin
    .from("email_sequence_steps")
    .select("*, email_sequences(name)")
    .eq("id", stepId)
    .maybeSingle();

  if (error || !step) throw new Error("Étape de séquence introuvable.");

  const { isMailConfigured } = await import("@/lib/mailer.server");
  if (!isMailConfigured()) {
    throw new Error("SMTP non configuré dans l'environnement.");
  }

  const { createTransport } = await import("nodemailer");
  const transporter = createTransport({
    host: process.env["SMTP_HOST"],
    port: Number(process.env["SMTP_PORT"] || 587),
    secure: process.env["SMTP_SECURE"] === "true",
    ...(process.env["SMTP_USER"]
      ? { auth: { user: process.env["SMTP_USER"], pass: process.env["SMTP_PASS"] ?? "" } }
      : {}),
  });

  const from = process.env["MAIL_FROM"] ?? "";
  const siteUrl = (process.env["SITE_URL"] || "https://volkastudio.com").replace(/\/$/, "");

  const stepItem = step as unknown as { subject_fr: string; body_fr: string };
  const subject = `[TEST VOLKA] ${(stepItem.subject_fr || "").replace(/\{\{prénom\}\}/g, "Durock").replace(/\{\{produit\}\}/g, "Guide des Systèmes")}`;
  const bodyText = `${(stepItem.body_fr || "")
    .replace(/\{\{prénom\}\}/g, "Durock")
    .replace(/\{\{produit\}\}/g, "Guide des Systèmes")}

---
Ceci est un test de validation de modèle.
Se désabonner : ${siteUrl}/sales/unsubscribe?test=true
`;

  await transporter.sendMail({
    from,
    to: recipientEmail,
    subject,
    text: bodyText,
  });

  return { success: true };
}

/**
 * Public: suppress an email address (one-click unsubscribe per D24).
 */
export async function suppressEmail(email: string, reason = "unsubscribe", clientIp?: string) {
  const normalized = email.toLowerCase().trim();

  if (clientIp && reason === "unsubscribe") {
    const salt = process.env["SECRET_SALT"] || "";
    const key = salt ? await hashIdentifier(clientIp, salt) : clientIp;
    const now = Date.now();
    const windowStart = now - UNSUBSCRIBE_WINDOW_MS;
    const recent = (unsubscribeRateMap.get(key) ?? []).filter((t) => t > windowStart);
    if (recent.length >= UNSUBSCRIBE_MAX_PER_HOUR) {
      throw new Error("Trop de demandes de désabonnement. Veuillez réessayer plus tard.");
    }
    recent.push(now);
    unsubscribeRateMap.set(key, recent);
  }

  const validReason = (
    ["unsubscribe", "bounce", "complaint", "manual"].includes(reason) ? reason : "unsubscribe"
  ) as "unsubscribe" | "bounce" | "complaint" | "manual";

  const { error } = await supabaseAdmin.from("email_suppressions").upsert(
    {
      email: normalized,
      reason: validReason,
      suppressed_at: new Date().toISOString(),
    },
    { onConflict: "email" },
  );

  if (error) throw new Error(error.message);

  // Cancel any scheduled sends for this email's buyer records
  const { data: buyers } = await supabaseAdmin.from("buyers").select("id").eq("email", normalized);

  if (buyers && buyers.length > 0) {
    const buyerIds = buyers.map((b) => b.id);
    await supabaseAdmin
      .from("email_sends")
      .update({ status: "cancelled" })
      .in("buyer_id", buyerIds)
      .eq("status", "scheduled");
  }

  // Also stop any cold outreach sequences and mark matching prospect as unsubscribed
  const { data: prospects } = await supabaseAdmin
    .from("prospects")
    .select("id")
    .ilike("email", normalized);

  if (prospects && prospects.length > 0) {
    const pIds = prospects.map((p) => p.id);
    const nowIso = new Date().toISOString();
    await supabaseAdmin
      .from("prospects")
      .update({ status: "unsubscribed", updated_at: nowIso })
      .in("id", pIds);

    const { data: enrollments } = await supabaseAdmin
      .from("outreach_enrollments")
      .select("id")
      .in("prospect_id", pIds)
      .in("status", ["pending", "active", "paused"]);

    if (enrollments && enrollments.length > 0) {
      const eIds = enrollments.map((e) => e.id);
      await supabaseAdmin
        .from("outreach_enrollments")
        .update({
          status: "unsubscribed",
          stopped_at: nowIso,
          exclude_reason: `Suppression (${validReason})`,
        })
        .in("id", eIds);
      await supabaseAdmin
        .from("outreach_sends")
        .update({ status: "cancelled", error: `Suppression (${validReason})` })
        .in("enrollment_id", eIds)
        .in("status", ["pending_approval", "scheduled", "task_due"]);
    }

    await supabaseAdmin.from("prospect_activity").insert(
      pIds.map((pid) => ({
        prospect_id: pid,
        kind: "system",
        body: `Désabonnement enregistré (${validReason}) — campagnes stoppées.`,
      })),
    );
  }

  return { success: true };
}

/**
 * Admin: creates (or refreshes) a fully filled example page, so the layout can be judged with every
 * field in use. Sample text only: the owner replaces or deletes it. It is published, but unlisted
 * (noindex, no link anywhere) at /tools/demo-agent-ia-whatsapp.
 */
export async function createDemoProduct() {
  const slug = "demo-agent-ia-whatsapp";
  const { data: existing } = await supabaseAdmin
    .from("digital_products")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();

  const result = await saveAdminProduct({
    ...(existing ? { id: existing.id } : {}),
    slug,
    title: "Agent IA WhatsApp",
    headline: "Répondez à vos clients sur WhatsApp à toute heure, sans y passer vos journées.",
    cover_image: "/products/demo-cover.svg",
    description:
      "Ce kit s'adresse aux commerçants et aux petites équipes qui reçoivent beaucoup de messages WhatsApp et n'arrivent plus à suivre. Vous y trouvez la méthode, les modèles de réponses et le paramétrage pour qu'un agent IA réponde aux questions fréquentes à votre place.\n\nExemple de texte : à remplacer par la description réelle du produit.",
    features: [
      "La méthode en 6 modules, pas à pas",
      "Les modèles de réponses aux questions les plus courantes",
      "Le paramétrage de l'agent expliqué écran par écran",
      "Les scénarios : prix, disponibilité, livraison, rendez-vous",
      "Comment passer la main à un humain au bon moment",
      "La checklist de lancement avant de brancher votre numéro",
      "Les erreurs fréquentes à éviter",
      "Les mises à jour du kit",
    ],
    faq: [
      {
        q: "Comment je reçois le produit après le paiement ?",
        a: "L'accès est donné tout de suite, sur la page de confirmation et par email.",
      },
      {
        q: "Quels moyens de paiement sont acceptés ?",
        a: "Carte bancaire, Apple Pay et Google Pay selon votre pays, et Mobile Money en Afrique.",
      },
      {
        q: "Faut-il savoir programmer ?",
        a: "Non. Le kit explique chaque réglage, sans code.",
      },
      {
        q: "Puis-je poser une question si je bloque ?",
        a: "Oui, le support par email est inclus.",
      },
    ],
    status: "published",
    trigger_keyword: "AGENT",
    page_config: {
      cta_label: "Acheter maintenant",
      page: {
        badge: "Produit digital",
        format_badge: "Guide PDF · 6 modules",
        price: 29990,
        compare_price: 49990,
        currency: "XOF",
        downloads: "+40",
        hero_style: "card",
        scene_image: "/products/demo-scene.svg",
        highlights: [
          { icon: "clock", label: "Réponses à toute heure" },
          { icon: "bolt", label: "Mise en place en une journée" },
          { icon: "headset", label: "Support par email inclus" },
        ],
        trust: [
          { icon: "lock", label: "Paiement sécurisé" },
          { icon: "download", label: "Accès immédiat" },
          { icon: "headset", label: "Support inclus" },
        ],
        secondary_label: "Voir le contenu",
        payment_note: "Mobile Money, carte bancaire, Apple Pay et Google Pay selon votre pays.",
        guarantee: "Accès immédiat après paiement, support par email inclus.",
        previews: [
          "/products/demo-page-1.svg",
          "/products/demo-page-2.svg",
          "/products/demo-page-3.svg",
        ],
        testimonials: [
          {
            quote: "Exemple de témoignage : remplacez-le par un vrai retour d'un client.",
            author: "Prénom N., commerçante (exemple)",
          },
          {
            quote: "Deuxième exemple, à remplacer lui aussi par une vraie citation.",
            author: "Prénom N., gérant (exemple)",
          },
        ],
        contents_title: "Ce que contient le kit",
        benefits: [
          {
            title: "Gagnez du temps chaque jour",
            text: "Les questions qui reviennent sans cesse reçoivent une réponse automatique, vous gardez vos échanges pour ce qui compte.",
          },
          {
            title: "Ne ratez plus un client",
            text: "Un message reçu le soir ou le week-end obtient une réponse, pas un silence.",
          },
          {
            title: "Un ton qui vous ressemble",
            text: "Les modèles se réglent sur votre façon de parler à vos clients.",
          },
          {
            title: "Vous gardez la main",
            text: "Vous décidez des cas où l'agent répond et de ceux qu'il vous transmet.",
          },
        ],
        details: [
          { label: "Format", value: "PDF + modèles à copier" },
          { label: "Langue", value: "Français" },
          { label: "Niveau", value: "Débutant, aucun code" },
          { label: "Accès", value: "Immédiat après paiement" },
          { label: "Mises à jour", value: "Incluses" },
        ],
      },
      capture: { mode: "off" },
    },
    regions: [
      {
        region_key: "monde",
        label_fr: "Monde",
        label_en: "Worldwide",
        checkout_url: "https://wbmmdpnz.mychariow.com/mta-ai-agent/checkout",
        platform_name: "chariow",
        sort_order: 0,
        is_active: true,
      },
    ],
  });

  return { productId: result.productId ?? null, slug };
}

export interface CsvImportResult {
  /** Line number in the CSV file (the header is line 1). */
  line: number;
  slug: string;
  action: "created" | "updated" | "error";
  message: string;
}

/**
 * Admin: creates or updates products from CSV lines (matched on the slug). On an update, empty cells
 * keep what the page already has. A new product without a payment link is saved as a draft.
 */
export async function importProductsFromCsv(
  rows: Record<string, string>[],
): Promise<CsvImportResult[]> {
  const results: CsvImportResult[] = [];

  for (const [index, row] of rows.entries()) {
    const line = index + 2;
    const patch = mapCsvRow(row);
    if (!patch.slug) {
      results.push({ line, slug: "", action: "error", message: "slug manquant ou invalide" });
      continue;
    }

    try {
      const { data: existing } = await supabaseAdmin
        .from("digital_products")
        .select("*, product_regions(*)")
        .eq("slug", patch.slug)
        .maybeSingle();
      const current = (existing as unknown as Record<string, unknown> | null) ?? null;

      if (!current && !patch.title) {
        results.push({
          line,
          slug: patch.slug,
          action: "error",
          message: "title obligatoire pour créer une page",
        });
        continue;
      }

      const base = current ? resolvePageConfig(current["page_config"]) : DEFAULT_SALES_PAGE_CONFIG;
      const pageConfig = {
        ...base,
        ...(patch.cta_label ? { cta_label: patch.cta_label } : {}),
        page: { ...base.page, ...patch.page },
        capture: { ...base.capture, ...(patch.capture_mode ? { mode: patch.capture_mode } : {}) },
      };

      const existingRegions = (
        (current?.["product_regions"] as Record<string, unknown>[] | undefined) ?? []
      ).map((r, i) => ({
        region_key: String(r["region_key"] ?? "monde"),
        label_fr: String(r["label_fr"] ?? "Monde"),
        label_en: String(r["label_en"] ?? "Worldwide"),
        checkout_url: String(r["checkout_url"] ?? ""),
        platform_name: String(r["platform_name"] ?? "chariow"),
        sort_order: typeof r["sort_order"] === "number" ? r["sort_order"] : i,
        is_active: r["is_active"] !== false,
      }));

      const regions = patch.checkout_url
        ? [
            {
              region_key: "monde",
              label_fr: "Monde",
              label_en: "Worldwide",
              checkout_url: patch.checkout_url,
              platform_name: /chariow/i.test(patch.checkout_url)
                ? "chariow"
                : /whop/i.test(patch.checkout_url)
                  ? "whop"
                  : "autre",
              sort_order: 0,
              is_active: true,
            },
          ]
        : existingRegions;

      const notes = [...patch.warnings];
      let status: "draft" | "published" | "archived" =
        patch.status ??
        (current?.["status"] as "draft" | "published" | "archived" | undefined) ??
        "draft";
      if (status === "published" && regions.length === 0) {
        status = "draft";
        notes.push("gardée en brouillon : il manque checkout_url");
      }

      const coverImage =
        patch.cover_image ?? (current?.["cover_image"] as string | null | undefined) ?? "";
      const trigger =
        patch.trigger_keyword ?? (current?.["trigger_keyword"] as string | null | undefined) ?? "";

      await saveAdminProduct({
        ...(current ? { id: String(current["id"]) } : {}),
        slug: patch.slug,
        title: patch.title ?? String(current?.["title"] ?? ""),
        headline: patch.headline ?? String(current?.["headline"] ?? ""),
        ...(coverImage ? { cover_image: coverImage } : {}),
        description: patch.description ?? String(current?.["description"] ?? ""),
        features: patch.features ?? (current?.["features"] as string[] | undefined) ?? [],
        faq: patch.faq ?? (current?.["faq"] as { q: string; a: string }[] | undefined) ?? [],
        status,
        ...(trigger ? { trigger_keyword: trigger } : {}),
        page_config: pageConfig,
        regions,
      });

      results.push({
        line,
        slug: patch.slug,
        action: current ? "updated" : "created",
        message: notes.length > 0 ? notes.join(" ; ") : "ok",
      });
    } catch (err) {
      results.push({
        line,
        slug: patch.slug,
        action: "error",
        message: err instanceof Error ? err.message : "erreur inconnue",
      });
    }
  }

  return results;
}

/**
 * Admin: delete product and associated regions.
 */
export async function deleteAdminProduct(id: string) {
  await supabaseAdmin.from("product_regions").delete().eq("product_id", id);
  const { error } = await supabaseAdmin.from("digital_products").delete().eq("id", id);
  if (error) throw new Error(error.message);
  return { success: true };
}
