import { createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { CaptureDialog } from "@/components/product/capture-dialog";
import { PRODUCT_ICONS } from "@/components/product/product-icons";
import { ProductCover } from "@/components/product/product-cover";
import { ProductTabs, type ProductTab } from "@/components/product/product-tabs";
import { Faq } from "@/components/pillar/faq";
import { Reveal } from "@/components/reveal";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SplitHeading } from "@/components/split-heading";
import { useAdsConsent } from "@/lib/analytics/consent";
import { trackPixel } from "@/lib/analytics/meta-pixel";
import { formatPrice, discountPercent } from "@/lib/sales/format-price";
import {
  captureContact,
  getPublicProduct,
  getRegionRedirectUrl,
  trackProductCta,
} from "@/lib/sales/sales.functions";
import type { DigitalProductWithRegions } from "@/lib/sales/sales.server";

const searchSchema = z.object({
  src: z.string().optional(),
});

export const Route = createFileRoute("/tools/$slug")({
  validateSearch: searchSchema,
  loader: async ({ params }) => {
    const product = await getPublicProduct({ data: { slug: params.slug } });
    if (!product) {
      throw notFound();
    }
    return product;
  },
  head: ({ loaderData }) => {
    const title = `${loaderData?.title ?? "Produit digital"} — Volka Studio`;
    const description = loaderData?.headline || loaderData?.description || "";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { name: "robots", content: "noindex" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        {
          property: "og:image",
          content: loaderData?.cover_image || "/images/product-showcase.jpg",
        },
      ],
    };
  },
  component: ProductPage,
});

const ctaClass =
  "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-sm bg-ochre px-8 text-base font-semibold text-forest-black transition hover:bg-ochre/90 active:scale-[0.98] disabled:opacity-70 sm:w-auto sm:min-w-64";

function PriceBlock({
  price,
  compare,
  currency,
  size = "lg",
}: {
  price: number;
  compare: number | null;
  currency: string;
  size?: "lg" | "sm";
}) {
  const pct = discountPercent(price, compare);
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span
        className={
          size === "lg"
            ? "font-display text-4xl font-medium leading-none text-primary md:text-5xl"
            : "font-display text-2xl font-medium leading-none text-primary"
        }
      >
        {formatPrice(price, currency)}
      </span>
      {compare !== null && compare > price && (
        <span className="text-base text-muted-foreground line-through decoration-1">
          {formatPrice(compare, currency)}
        </span>
      )}
      {pct !== null && size === "lg" && (
        <span className="rounded-sm bg-terracotta px-2 py-0.5 text-sm font-semibold text-paper">
          −{pct}%
        </span>
      )}
    </div>
  );
}

function ProductPage() {
  const product = Route.useLoaderData() as DigitalProductWithRegions;
  const search = Route.useSearch() as { src?: string };
  const sourceTag = search.src;
  const config = product.page_config;
  const page = config.page;
  const capture = config.capture;
  const region = product.regions[0];

  const consent = useAdsConsent();
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [showStickyBar, setShowStickyBar] = React.useState(false);

  const ctaRef = React.useRef<HTMLDivElement>(null);
  const tracked = React.useRef(false);
  const viewed = React.useRef(false);

  const pixelParams = React.useMemo(
    () => ({
      content_name: product.title,
      content_ids: [product.slug],
      content_type: "product",
      ...(page.price !== null ? { value: page.price, currency: page.currency } : {}),
    }),
    [product.title, product.slug, page.price, page.currency],
  );

  // ViewContent once the visitor has accepted advertising cookies (now or earlier).
  React.useEffect(() => {
    if (consent !== "granted" || viewed.current) return;
    viewed.current = true;
    trackPixel("ViewContent", pixelParams);
  }, [consent, pixelParams]);

  // Mobile buy bar: appears once the main button has scrolled out of view.
  React.useEffect(() => {
    const node = ctaRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        // Show only after the button went off the TOP of the screen (the visitor scrolled past it).
        setShowStickyBar(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const goToCheckout = async () => {
    if (!region) return;
    setError(null);
    setBusy(true);
    try {
      const res = await getRegionRedirectUrl({
        data: { slug: product.slug, regionKey: region.region_key, sourceTag },
      });
      if (res.redirectUrl) {
        window.location.href = res.redirectUrl;
        return;
      }
      throw new Error("No redirect URL");
    } catch (err) {
      console.error("Redirect error:", err);
      setBusy(false);
      setError("Le paiement n'a pas pu s'ouvrir. Réessayez dans un instant.");
    }
  };

  const onBuy = () => {
    if (!tracked.current) {
      tracked.current = true;
      trackProductCta({ data: { slug: product.slug } }).catch(() => {});
    }
    trackPixel("InitiateCheckout", pixelParams);
    if (capture.mode !== "off") {
      setDialogOpen(true);
      return;
    }
    void goToCheckout();
  };

  const onCaptureSubmit = async (values: { email: string; name: string; consent: boolean }) => {
    setBusy(true);
    // Never block a sale: the visitor goes to the checkout whatever the result.
    await captureContact({
      data: {
        slug: product.slug,
        ...(region ? { regionKey: region.region_key } : {}),
        email: values.email,
        ...(capture.ask_name && values.name ? { name: values.name } : {}),
        marketingConsent: values.consent,
        ...(sourceTag ? { sourceTag } : {}),
      },
    }).catch(() => undefined);
    await goToCheckout();
  };

  const scrollToContent = (event: React.MouseEvent) => {
    event.preventDefault();
    const target = document.getElementById("contenu");
    if (!target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  // ── Tabs: only the ones that have something to show ──
  const features = product.features.filter(Boolean);
  const intro = product.description.trim();
  const tabs: ProductTab[] = [];
  if (features.length > 0 || intro) {
    tabs.push({
      id: "contenu",
      label: "Contenu",
      content: (
        <div className="space-y-6">
          {intro && (
            <p className="max-w-2xl whitespace-pre-line text-base leading-relaxed text-foreground/85 md:text-lg">
              {intro}
            </p>
          )}
          {features.length > 0 && (
            <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {features.map((item) => (
                <li key={item} className="flex items-start gap-3 text-base leading-snug">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-sm bg-forest text-paper">
                    <Check className="size-4" aria-hidden="true" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ),
    });
  }
  if (page.benefits.length > 0) {
    tabs.push({
      id: "avantages",
      label: "Avantages",
      content: (
        <div className="grid gap-4 sm:grid-cols-2">
          {page.benefits.map((benefit) => (
            <div key={benefit.title} className="border border-primary/15 bg-ivory p-5 md:p-6">
              <h3 className="font-display text-xl font-medium text-primary md:text-2xl">
                {benefit.title}
              </h3>
              {benefit.text && (
                <p className="mt-2 text-base leading-relaxed text-foreground/80">{benefit.text}</p>
              )}
            </div>
          ))}
        </div>
      ),
    });
  }
  if (page.details.length > 0) {
    tabs.push({
      id: "details",
      label: "Détails",
      content: (
        <dl className="divide-y divide-primary/15 border-y border-primary/15">
          {page.details.map((detail) => (
            <div key={detail.label} className="grid gap-1 py-4 sm:grid-cols-[12rem_1fr] sm:gap-6">
              <dt className="text-sm font-medium text-muted-foreground">{detail.label}</dt>
              <dd className="text-base text-foreground">{detail.value}</dd>
            </div>
          ))}
        </dl>
      ),
    });
  }

  const faq = product.faq.filter((item) => item.q && item.a);
  const unavailable = !region;

  return (
    <main id="main" className="bg-background text-foreground">
      <SiteHeader variant="light" />

      {/* ─── Hero: picture left, buying column right ─── */}
      <section className="px-6 pb-16 pt-10 md:px-10 md:pb-24 md:pt-16">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-20">
          {/* Picture */}
          <div className="relative order-2 mx-auto w-full max-w-xl lg:order-1">
            <div
              aria-hidden="true"
              className="absolute inset-x-[8%] bottom-0 top-[6%] rounded-t-[999px] bg-gold/20"
            />
            <div className="relative flex min-h-[22rem] items-end justify-center px-6 pt-10 md:min-h-[32rem]">
              {product.cover_image ? (
                <img
                  src={product.cover_image}
                  alt={product.title}
                  className="max-h-[22rem] w-auto max-w-full object-contain drop-shadow-[0_30px_35px_rgba(10,35,25,0.28)] md:max-h-[32rem]"
                />
              ) : (
                <div className="w-full pb-8">
                  <ProductCover title={product.title} />
                </div>
              )}
            </div>
            {page.format_badge && (
              <div className="absolute -bottom-4 left-2 z-10 max-w-[70%] border border-primary/15 bg-paper px-4 py-3 shadow-[0_18px_40px_-20px_rgba(10,35,25,0.45)] md:left-0 md:px-5">
                <p className="text-sm font-medium text-primary md:text-base">{page.format_badge}</p>
              </div>
            )}
          </div>

          {/* Buying column */}
          <div className="order-1 lg:order-2">
            {page.badge && (
              <p className="inline-block rounded-sm bg-forest px-3 py-1 text-sm font-medium text-paper">
                {page.badge}
              </p>
            )}
            <h1 className="mt-5 text-balance font-display text-4xl font-light leading-[1.05] tracking-tight text-primary md:text-6xl">
              {product.title}
            </h1>
            {product.headline && (
              <p className="mt-5 max-w-xl text-pretty text-lg leading-relaxed text-foreground/80">
                {product.headline}
              </p>
            )}

            {page.highlights.length > 0 && (
              <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
                {page.highlights.map((item) => {
                  const Icon = PRODUCT_ICONS[item.icon];
                  return (
                    <li key={item.label} className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-2">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-sm border border-primary/20 text-forest">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <span className="text-sm font-medium leading-snug text-primary">{item.label}</span>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-10 border-t border-primary/15 pt-8">
              {page.price !== null && (
                <PriceBlock price={page.price} compare={page.compare_price} currency={page.currency} />
              )}

              <div ref={ctaRef} className="mt-6 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
                {unavailable ? (
                  <p className="text-sm text-muted-foreground">
                    Ce produit n'est pas encore disponible. Revenez bientôt.
                  </p>
                ) : (
                  <button type="button" onClick={onBuy} disabled={busy} className={ctaClass}>
                    {busy && !dialogOpen ? (
                      <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                    ) : (
                      <>
                        {config.cta_label}
                        <ArrowRight className="size-5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                )}
                {tabs.length > 0 && page.secondary_label && (
                  <a
                    href="#contenu"
                    onClick={scrollToContent}
                    className="link-underline inline-flex min-h-11 items-center text-base font-medium text-primary"
                  >
                    {page.secondary_label}
                  </a>
                )}
              </div>

              {error && (
                <p role="alert" className="mt-4 text-sm text-terracotta">
                  {error}
                </p>
              )}
              {page.payment_note && (
                <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
                  {page.payment_note}
                </p>
              )}
              {page.guarantee && (
                <p className="mt-3 max-w-md text-sm font-medium leading-relaxed text-primary">
                  {page.guarantee}
                </p>
              )}
            </div>

            {page.trust.length > 0 && (
              <ul className="mt-8 grid grid-cols-3 gap-3 border-t border-primary/15 pt-6">
                {page.trust.slice(0, 3).map((item) => {
                  const Icon = PRODUCT_ICONS[item.icon];
                  return (
                    <li key={item.label} className="flex flex-col items-start gap-2 text-sm text-primary">
                      <Icon className="size-5 text-forest" aria-hidden="true" />
                      <span className="leading-snug">{item.label}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* ─── Contents: tabs, with an optional second picture on a solid panel ─── */}
      {tabs.length > 0 && (
        <section id="contenu" className="scroll-mt-6 bg-ivory px-6 py-16 md:px-10 md:py-24">
          <div
            className={
              page.gallery_image
                ? "mx-auto grid max-w-7xl gap-10 lg:grid-cols-[5fr_6fr] lg:gap-16"
                : "mx-auto max-w-4xl"
            }
          >
            {page.gallery_image && (
              <Reveal>
                <div className="bg-forest p-5 md:p-8 lg:sticky lg:top-10">
                  <img
                    src={page.gallery_image}
                    alt=""
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>
              </Reveal>
            )}
            <div>
              <SplitHeading
                as="h2"
                className="mb-8 font-display text-3xl font-light leading-[1.1] tracking-tight text-primary md:text-5xl"
              >
                {page.contents_title}
              </SplitHeading>
              <ProductTabs tabs={tabs} />
            </div>
          </div>
        </section>
      )}

      {/* ─── Questions ─── */}
      {faq.length > 0 && (
        <section className="bg-background px-6 py-16 md:px-10 md:py-24">
          <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <SplitHeading
              as="h2"
              className="font-display text-3xl font-light leading-[1.1] tracking-tight text-primary md:text-5xl lg:sticky lg:top-10 lg:self-start"
            >
              Questions fréquentes
            </SplitHeading>
            <Reveal delay={100}>
              <Faq items={faq} />
            </Reveal>
          </div>
        </section>
      )}

      <SiteFooter />

      {/* Mobile buy bar (hidden on large screens, where the hero button stays near) */}
      {!unavailable && (
        <div
          aria-hidden={!showStickyBar}
          className={`fixed inset-x-0 bottom-0 z-40 border-t border-primary/15 bg-background px-4 py-3 shadow-[0_-12px_30px_-20px_rgba(10,35,25,0.5)] transition-transform duration-300 lg:hidden ${
            showStickyBar ? "translate-y-0" : "translate-y-full"
          }`}
        >
          <div className="flex items-center justify-between gap-4">
            {page.price !== null ? (
              <PriceBlock price={page.price} compare={page.compare_price} currency={page.currency} size="sm" />
            ) : (
              <span className="font-display text-xl text-primary">{product.title}</span>
            )}
            <button
              type="button"
              onClick={onBuy}
              disabled={busy}
              tabIndex={showStickyBar ? 0 : -1}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-sm bg-ochre px-6 text-base font-semibold text-forest-black disabled:opacity-70"
            >
              {config.cta_label}
            </button>
          </div>
        </div>
      )}

      <CaptureDialog
        open={dialogOpen}
        capture={capture}
        busy={busy}
        onClose={() => {
          if (!busy) setDialogOpen(false);
        }}
        onSubmit={(values) => void onCaptureSubmit(values)}
        onSkip={() => void goToCheckout()}
      />
    </main>
  );
}
