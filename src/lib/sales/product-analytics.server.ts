// Server side of Ventes → Statistiques: reads the product_analytics() SQL function (see the migration
// 20261205120000_product_analytics.sql) and adds the purchases recorded in the buyers table.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { ProductAnalytics, ProductAnalyticsRow } from "./product-analytics.types";

const looseRpc = supabaseAdmin as unknown as {
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
};

const EMPTY_TOTALS = {
  views: 0,
  visitors: 0,
  engaged: 0,
  cta_clicks: 0,
  cta_visitors: 0,
  outbound: 0,
  outbound_visitors: 0,
  leads: 0,
};

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function rows(value: unknown): ProductAnalyticsRow[] {
  if (!Array.isArray(value)) return [];
  return value.map((raw) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    return {
      key: typeof r["key"] === "string" ? r["key"] : "—",
      views: num(r["views"]),
      visitors: num(r["visitors"]),
      cta_clicks: num(r["cta_clicks"]),
      outbound: num(r["outbound"]),
      leads: num(r["leads"]),
    };
  });
}

export async function fetchProductAnalytics(days: number, slug?: string): Promise<ProductAnalytics> {
  const { data, error } = await looseRpc.rpc("product_analytics", {
    p_days: days,
    p_slug: slug ?? null,
  });
  if (error) {
    if (/product_analytics|function/i.test(error.message)) {
      throw new Error(
        "La fonction de statistiques n'existe pas encore dans la base. Appliquez la migration 20261205120000_product_analytics.sql.",
      );
    }
    throw new Error(error.message);
  }

  const raw = (data ?? {}) as Record<string, unknown>;
  const totals = { ...EMPTY_TOTALS, ...((raw["totals"] ?? {}) as Record<string, number>) };
  const dims = (raw["dims"] ?? {}) as Record<string, unknown>;
  const byDayRaw = Array.isArray(raw["by_day"]) ? (raw["by_day"] as Record<string, unknown>[]) : [];

  // Purchases entered in Acheteurs (manual or CSV). Chariow sales that were never imported are not here;
  // the Meta Pixel Purchase event set up in Chariow is the live source for ads.
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  let productId: string | null = null;
  if (slug) {
    const { data: product } = await supabaseAdmin
      .from("digital_products")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();
    productId = product?.id ?? null;
  }
  const purchases = { count: 0, revenue: {} as Record<string, number> };
  if (!slug || productId) {
    let query = supabaseAdmin
      .from("buyers")
      .select("amount_cents, currency")
      .gte("created_at", since)
      .not("product_id", "is", null)
      .limit(5000);
    if (productId) query = query.eq("product_id", productId);
    const { data: buyers } = await query;
    for (const buyer of buyers ?? []) {
      purchases.count += 1;
      if (typeof buyer.amount_cents === "number") {
        const currency = buyer.currency || "EUR";
        purchases.revenue[currency] = (purchases.revenue[currency] ?? 0) + buyer.amount_cents / 100;
      }
    }
  }

  return {
    days,
    totals: {
      views: num(totals.views),
      visitors: num(totals.visitors),
      engaged: num(totals.engaged),
      cta_clicks: num(totals.cta_clicks),
      cta_visitors: num(totals.cta_visitors),
      outbound: num(totals.outbound),
      outbound_visitors: num(totals.outbound_visitors),
      leads: num(totals.leads),
    },
    by_day: byDayRaw.map((d) => ({
      day: typeof d["day"] === "string" ? d["day"] : "",
      views: num(d["views"]),
      cta_clicks: num(d["cta_clicks"]),
      outbound: num(d["outbound"]),
    })),
    source: rows(dims["source"]),
    campaign: rows(dims["campaign"]),
    device: rows(dims["device"]),
    country: rows(dims["country"]),
    style: rows(dims["style"]),
    product: rows(dims["product"]),
    button: rows(dims["button"]),
    purchases,
  };
}
