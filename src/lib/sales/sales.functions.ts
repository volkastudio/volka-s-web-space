import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { logAdminAction, requireSalesToolsAuth } from "@/integrations/supabase/admin-middleware";
import type { DigitalProductWithRegions } from "./sales.server";

const productRegionSchema = z.object({
  region_key: z.string().min(1).max(80),
  label_fr: z.string().min(1).max(160),
  label_en: z.string().min(1).max(160),
  checkout_url: z.string().min(1).max(1000),
  platform_name: z.string().min(1).max(80),
  sort_order: z.number().int().min(0).max(1000),
  is_active: z.boolean(),
});

const saveProductSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().min(1).max(120),
  title: z.string().min(1).max(200),
  headline: z.string().min(1).max(400),
  cover_image: z.string().max(500).optional(),
  description: z.string().max(10_000),
  features: z.array(z.string().max(500)).max(50),
  faq: z.array(z.object({ q: z.string().max(500), a: z.string().max(2000) })).max(50),
  status: z.enum(["draft", "published", "archived"]),
  trigger_keyword: z.string().max(120).optional(),
  page_config: z.unknown().optional(),
  regions: z.array(productRegionSchema).max(20),
});

const buyerInputSchema = z.object({
  email: z.string().trim().email().max(200),
  name: z.string().max(160).optional(),
  country: z.string().max(120).optional(),
  product_id: z.string().uuid().optional(),
  product_title: z.string().min(1).max(200),
  platform: z.string().min(1).max(80),
  platform_order_ref: z.string().max(200).optional(),
  amount_cents: z.number().int().min(0).optional(),
  currency: z.string().max(10).optional(),
  marketing_consent: z.enum(["yes", "no", "unknown"]),
  consent_note: z.string().max(500).optional(),
  source_tag: z.string().max(120).optional(),
});

const buyerImportRowSchema = z.object({
  email: z.string().trim().email().max(200),
  name: z.string().max(160).optional(),
  country: z.string().max(120).optional(),
  product_title: z.string().min(1).max(200),
  platform: z.string().min(1).max(80),
  platform_order_ref: z.string().max(200).optional(),
  amount_cents: z.number().int().min(0).optional(),
  currency: z.string().max(10).optional(),
  marketing_consent: z.enum(["yes", "no", "unknown"]).optional(),
  consent_note: z.string().max(500).optional(),
  source_tag: z.string().max(120).optional(),
});

function getClientIp(headers: Headers): string | undefined {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip") || headers.get("cf-connecting-ip") || undefined;
}

/**
 * Public: Get product and its checkout regions.
 */
export const getPublicProduct = createServerFn({ method: "GET" })
  .validator((data: { slug: string }) =>
    z.object({ slug: z.string().min(1) }).parse(data)
  )
  .handler(async ({ data }): Promise<DigitalProductWithRegions | null> => {
    const { getProductBySlug } = await import("./sales.server");
    return await getProductBySlug(data.slug);
  });

/**
 * Public: Record that the user clicked the main "Obtenir" CTA.
 */
export const trackProductCta = createServerFn({ method: "POST" })
  .validator((data: { slug: string }) =>
    z.object({ slug: z.string().min(1) }).parse(data)
  )
  .handler(async ({ data }): Promise<{ success: boolean }> => {
    const { recordCtaClick } = await import("./sales.server");
    await recordCtaClick(data.slug);
    return { success: true };
  });

/**
 * Public: store the email entered on a sales page (optional step) before the redirect.
 * Always resolves; the page redirects to the checkout whatever the result.
 */
export const captureContact = createServerFn({ method: "POST" })
  .validator((data: {
    slug: string;
    regionKey?: string | undefined;
    email: string;
    name?: string | undefined;
    marketingConsent?: boolean | undefined;
    sourceTag?: string | undefined;
  }) =>
    z
      .object({
        slug: z.string().min(1).max(120),
        regionKey: z.string().max(120).optional(),
        email: z.string().min(3).max(200),
        name: z.string().max(120).optional(),
        marketingConsent: z.boolean().optional(),
        sourceTag: z.string().max(120).optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }): Promise<{ success: boolean }> => {
    let clientIp: string | undefined;
    try {
      const { getRequest } = await import("@tanstack/react-start/server");
      const req = getRequest();
      if (req) clientIp = getClientIp(req.headers);
    } catch {
      // no server context available
    }
    try {
      const { captureProductContact } = await import("./sales.server");
      return await captureProductContact(data, clientIp);
    } catch (err) {
      console.error("captureContact failed:", err);
      return { success: false };
    }
  });

/**
 * Public: a visitor asks for a free product (lead magnet). Stores the contact, emails the link and
 * returns it so the page can offer an immediate download. Never throws.
 */
export const claimFreeProduct = createServerFn({ method: "POST" })
  .validator((data: {
    slug: string;
    email: string;
    name?: string | undefined;
    marketingConsent?: boolean | undefined;
    sourceTag?: string | undefined;
  }) =>
    z
      .object({
        slug: z.string().min(1).max(120),
        email: z.string().min(3).max(200),
        name: z.string().max(120).optional(),
        marketingConsent: z.boolean().optional(),
        sourceTag: z.string().max(120).optional(),
      })
      .parse(data)
  )
  .handler(
    async ({
      data,
    }): Promise<
      | { success: true; downloadUrl: string; emailed: boolean }
      | { success: false; error: string }
    > => {
      let clientIp: string | undefined;
      try {
        const { getRequest } = await import("@tanstack/react-start/server");
        const req = getRequest();
        if (req) clientIp = getClientIp(req.headers);
      } catch {
        // no server context available
      }
      try {
        const { claimFreeProduct: claim } = await import("./sales.server");
        return await claim(data, clientIp);
      } catch (err) {
        console.error("claimFreeProduct failed:", err);
        return { success: false, error: "Une erreur est survenue. Réessayez dans un instant." };
      }
    },
  );

/**
 * Admin: contacts collected on a sales page.
 */
export const getAdminProductContacts = createServerFn({ method: "GET" })
  .middleware([requireSalesToolsAuth])
  .validator((data: { productId: string }) =>
    z.object({ productId: z.string().uuid() }).parse(data)
  )
  .handler(async ({ data }) => {
    const { listAdminProductContacts } = await import("./sales.server");
    return await listAdminProductContacts(data.productId);
  });

/**
 * Public: Resolve destination redirect URL for region pick.
 */
export const getRegionRedirectUrl = createServerFn({ method: "POST" })
  .validator((data: { slug: string; regionKey: string; sourceTag?: string | undefined }) =>
    z
      .object({
        slug: z.string().min(1),
        regionKey: z.string().min(1),
        sourceTag: z.string().optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }): Promise<{ redirectUrl: string | null }> => {
    const { resolveRegionRedirect } = await import("./sales.server");
    const url = await resolveRegionRedirect(data.slug, data.regionKey, data.sourceTag);
    return { redirectUrl: url };
  });

/**
 * Admin: List all products.
 */
export const getAdminProducts = createServerFn({ method: "GET" })
  .middleware([requireSalesToolsAuth])
  .handler(async () => {
    const { listAdminProducts } = await import("./sales.server");
    return await listAdminProducts();
  });

/**
 * Admin: Get single product with full regions.
 */
export const getAdminProduct = createServerFn({ method: "GET" })
  .middleware([requireSalesToolsAuth])
  .validator((data: { id: string }) =>
    z.object({ id: z.string().uuid() }).parse(data)
  )
  .handler(async ({ data }) => {
    const { getAdminProductById } = await import("./sales.server");
    return await getAdminProductById(data.id);
  });

/**
 * Admin: Save/update product with its regions.
 */
export const saveProduct = createServerFn({ method: "POST" })
  .middleware([requireSalesToolsAuth])
  .validator((data: unknown) => saveProductSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { saveAdminProduct } = await import("./sales.server");
    const payload = {
      slug: data.slug,
      title: data.title,
      headline: data.headline,
      description: data.description,
      features: data.features,
      faq: data.faq,
      status: data.status,
      regions: data.regions,
      ...(data.id !== undefined ? { id: data.id } : {}),
      ...(data.cover_image !== undefined ? { cover_image: data.cover_image } : {}),
      ...(data.trigger_keyword !== undefined ? { trigger_keyword: data.trigger_keyword } : {}),
      ...(data.page_config !== undefined ? { page_config: data.page_config } : {}),
    };
    const res = await saveAdminProduct(payload);
    await logAdminAction({
      actorId: context.userId,
      action: data.id ? "product.update" : "product.create",
      entity: "digital_products",
      entityId: res.productId ?? null,
      diff: { slug: data.slug, status: data.status },
    });
    return res;
  });

/**
 * Admin: create (or refresh) the fully filled example page.
 */
export const createDemoProductPage = createServerFn({ method: "POST" })
  .middleware([requireSalesToolsAuth])
  .handler(async ({ context }) => {
    const { createDemoProduct } = await import("./sales.server");
    const res = await createDemoProduct();
    await logAdminAction({
      actorId: context.userId,
      action: "product.demo",
      entity: "digital_products",
      entityId: res.productId,
      diff: { slug: res.slug },
    });
    return res;
  });

/**
 * Admin: create or update product pages from the lines of a CSV file (parsed in the browser).
 */
export const importProductsCsv = createServerFn({ method: "POST" })
  .middleware([requireSalesToolsAuth])
  .validator((data: unknown) =>
    z
      .object({
        rows: z.array(z.record(z.string(), z.string().max(20_000))).min(1).max(100),
      })
      .parse(data)
  )
  .handler(async ({ data, context }) => {
    const { importProductsFromCsv } = await import("./sales.server");
    const results = await importProductsFromCsv(data.rows);
    await logAdminAction({
      actorId: context.userId,
      action: "product.import_csv",
      entity: "digital_products",
      diff: {
        created: results.filter((r) => r.action === "created").length,
        updated: results.filter((r) => r.action === "updated").length,
        errors: results.filter((r) => r.action === "error").length,
      },
    });
    return results;
  });

/**
 * Admin: Clone product.
 */
export const duplicateProduct = createServerFn({ method: "POST" })
  .middleware([requireSalesToolsAuth])
  .validator((data: { id: string }) =>
    z.object({ id: z.string().uuid() }).parse(data)
  )
  .handler(async ({ data, context }) => {
    const { duplicateAdminProduct } = await import("./sales.server");
    const cloned = await duplicateAdminProduct(data.id);
    await logAdminAction({
      actorId: context.userId,
      action: "product.duplicate",
      entity: "digital_products",
      entityId: cloned.id,
      diff: { sourceId: data.id },
    });
    return cloned;
  });

/**
 * Admin: List buyers.
 */
export const getAdminBuyers = createServerFn({ method: "GET" })
  .middleware([requireSalesToolsAuth])
  .validator((data: {
    search?: string | undefined;
    consent?: string | undefined;
    platform?: string | undefined;
    limit?: number | undefined;
    offset?: number | undefined;
  }) =>
    z
      .object({
        search: z.string().max(120).optional(),
        consent: z.enum(["all", "yes", "no", "unknown"]).optional(),
        platform: z.string().max(80).optional(),
        limit: z.number().int().min(1).max(200).optional(),
        offset: z.number().int().min(0).optional(),
      })
      .parse(data || {})
  )
  .handler(async ({ data }) => {
    const { listAdminBuyers } = await import("./sales.server");
    return await listAdminBuyers({
      ...(data.search !== undefined ? { search: data.search } : {}),
      ...(data.consent !== undefined ? { consent: data.consent } : {}),
      ...(data.platform !== undefined ? { platform: data.platform } : {}),
      ...(data.limit !== undefined ? { limit: data.limit } : {}),
      ...(data.offset !== undefined ? { offset: data.offset } : {}),
    });
  });

/**
 * Admin: Add buyer manually.
 */
export const addAdminBuyer = createServerFn({ method: "POST" })
  .middleware([requireSalesToolsAuth])
  .validator((data: unknown) => buyerInputSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { createAdminBuyer } = await import("./sales.server");
    const created = await createAdminBuyer({
      email: data.email,
      product_title: data.product_title,
      platform: data.platform,
      marketing_consent: data.marketing_consent,
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.country !== undefined ? { country: data.country } : {}),
      ...(data.product_id !== undefined ? { product_id: data.product_id } : {}),
      ...(data.platform_order_ref !== undefined ? { platform_order_ref: data.platform_order_ref } : {}),
      ...(data.amount_cents !== undefined ? { amount_cents: data.amount_cents } : {}),
      ...(data.currency !== undefined ? { currency: data.currency } : {}),
      ...(data.consent_note !== undefined ? { consent_note: data.consent_note } : {}),
      ...(data.source_tag !== undefined ? { source_tag: data.source_tag } : {}),
    });
    await logAdminAction({
      actorId: context.userId,
      action: "buyer.create",
      entity: "buyers",
      entityId: created.id,
      diff: { platform: data.platform, product_title: data.product_title },
    });
    return created;
  });

/**
 * Admin: Import CSV batch.
 */
export const importBuyersCsv = createServerFn({ method: "POST" })
  .middleware([requireSalesToolsAuth])
  .validator((data: unknown) =>
    z.object({ rows: z.array(buyerImportRowSchema).max(2000) }).parse(data)
  )
  .handler(async ({ data, context }) => {
    const { importAdminBuyersBatch } = await import("./sales.server");
    const cleaned = data.rows.map((r) => ({
      email: r.email,
      product_title: r.product_title,
      platform: r.platform,
      ...(r.name !== undefined ? { name: r.name } : {}),
      ...(r.country !== undefined ? { country: r.country } : {}),
      ...(r.platform_order_ref !== undefined ? { platform_order_ref: r.platform_order_ref } : {}),
      ...(r.amount_cents !== undefined ? { amount_cents: r.amount_cents } : {}),
      ...(r.currency !== undefined ? { currency: r.currency } : {}),
      ...(r.marketing_consent !== undefined ? { marketing_consent: r.marketing_consent } : {}),
      ...(r.consent_note !== undefined ? { consent_note: r.consent_note } : {}),
      ...(r.source_tag !== undefined ? { source_tag: r.source_tag } : {}),
    }));
    const res = await importAdminBuyersBatch(cleaned);
    await logAdminAction({
      actorId: context.userId,
      action: "buyer.import_csv",
      entity: "buyers",
      diff: { importedCount: res.importedCount, skippedCount: res.skippedCount },
    });
    return res;
  });

/**
 * Admin: Get email sequences and stats.
 */
export const getAdminSequences = createServerFn({ method: "GET" })
  .middleware([requireSalesToolsAuth])
  .handler(async () => {
    const { getAdminEmailSequences } = await import("./sales.server");
    return await getAdminEmailSequences();
  });

/**
 * Admin: Toggle sequence active state.
 */
export const toggleSequence = createServerFn({ method: "POST" })
  .middleware([requireSalesToolsAuth])
  .validator((data: { sequenceId: string; active: boolean }) =>
    z.object({ sequenceId: z.string().uuid(), active: z.boolean() }).parse(data)
  )
  .handler(async ({ data, context }) => {
    const { toggleSequenceActive } = await import("./sales.server");
    const res = await toggleSequenceActive(data.sequenceId, data.active);
    await logAdminAction({
      actorId: context.userId,
      action: "email_sequence.toggle",
      entity: "email_sequences",
      entityId: data.sequenceId,
      diff: { active: data.active },
    });
    return res;
  });

/**
 * Admin: Update sequence step.
 */
export const updateStep = createServerFn({ method: "POST" })
  .middleware([requireSalesToolsAuth])
  .validator(
    (data: {
      stepId: string;
      delay_days?: number;
      subject_fr?: string;
      body_fr?: string;
    }) =>
      z
        .object({
          stepId: z.string().uuid(),
          delay_days: z.number().int().min(1).max(90).optional(),
          subject_fr: z.string().min(1).optional(),
          body_fr: z.string().min(1).optional(),
        })
        .parse(data)
  )
  .handler(async ({ data, context }) => {
    const { updateSequenceStep } = await import("./sales.server");
    const patch: { delay_days?: number; subject_fr?: string; body_fr?: string } = {};
    if (data.delay_days !== undefined) patch.delay_days = data.delay_days;
    if (data.subject_fr !== undefined) patch.subject_fr = data.subject_fr;
    if (data.body_fr !== undefined) patch.body_fr = data.body_fr;
    const res = await updateSequenceStep(data.stepId, patch);
    await logAdminAction({
      actorId: context.userId,
      action: "email_sequence_step.update",
      entity: "email_sequence_steps",
      entityId: data.stepId,
      diff: patch,
    });
    return res;
  });

/**
 * Admin: Send a test email for a sequence step.
 */
export const sendTestSequence = createServerFn({ method: "POST" })
  .middleware([requireSalesToolsAuth])
  .validator((data: { stepId: string; recipientEmail: string }) =>
    z.object({ stepId: z.string().uuid(), recipientEmail: z.string().email() }).parse(data)
  )
  .handler(async ({ data }) => {
    const { sendTestSequenceEmail } = await import("./sales.server");
    return await sendTestSequenceEmail(data.stepId, data.recipientEmail);
  });

/**
 * Admin: Delete a digital product and its associated regions.
 */
export const deleteProduct = createServerFn({ method: "POST" })
  .middleware([requireSalesToolsAuth])
  .validator((data: { id: string }) =>
    z.object({ id: z.string().uuid() }).parse(data)
  )
  .handler(async ({ data, context }) => {
    const { deleteAdminProduct } = await import("./sales.server");
    const res = await deleteAdminProduct(data.id);
    await logAdminAction({
      actorId: context.userId,
      action: "product.delete",
      entity: "digital_products",
      entityId: data.id,
    });
    return res;
  });

/**
 * Public: One-click unsubscribe from buyer follow-up emails (HMAC-verified or rate-limited form).
 */
export const submitUnsubscribe = createServerFn({ method: "POST" })
  .validator((data: { email: string; token?: string }) =>
    z
      .object({
        email: z.string().email().max(200),
        token: z.string().max(128).optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    let clientIp: string | undefined;
    try {
      const { getRequest } = await import("@tanstack/react-start/server");
      const req = getRequest();
      if (req) clientIp = getClientIp(req.headers);
    } catch {
      // no server context available
    }

    const { suppressEmail, verifyUnsubscribeToken } = await import("./sales.server");
    if (data.token) {
      if (!verifyUnsubscribeToken(data.email, data.token)) {
        throw new Error("Jeton de désabonnement invalide.");
      }
      return await suppressEmail(data.email, "unsubscribe");
    }

    return await suppressEmail(data.email, "unsubscribe", clientIp);
  });

