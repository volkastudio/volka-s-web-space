import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requirePermission } from "@/integrations/supabase/admin-middleware";
import type { ProductAnalytics } from "./product-analytics.types";

/**
 * Admin: funnel, sources, devices, countries and hero-style comparison for product pages.
 * Raw events are kept 30 days, so the period is 1 to 30 days.
 */
export const getProductAnalytics = createServerFn({ method: "GET" })
  .middleware([requirePermission("analytics.view", "sales.manage")])
  .validator((data: { days: number; slug?: string | undefined }) =>
    z
      .object({
        days: z.number().int().min(1).max(30),
        slug: z.string().max(120).optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }): Promise<ProductAnalytics> => {
    const { fetchProductAnalytics } = await import("./product-analytics.server");
    return await fetchProductAnalytics(data.days, data.slug);
  });
