import { createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowRight, Check, Download, Loader2 } from "lucide-react";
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
  "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-sm bg-ochre px-8 text-base font-semibold text-forest-black transition hover:bg-ochre/90 active:scale-[0.98] disabled:opacity-70 sm:w-auto sm:min-w-72";

function PriceBlock({
  price,
  compare,
  currency,
  tone = "dark",
  size = "lg",
}: {
  price: number;
  compare: number | null;
  currency: string;
  tone?: "dark" | "light";
  size?: "lg" | "sm";
}) {
  const pct = discountPercent(price, compare);
  const dark = tone === "dark";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span
        className={`font-display font-medium leading-none ${
          size === "lg" ? "text-4xl md:text-5xl" : "text-2xl"
        } ${dark ? "text-paper" : "text-primary"}`}
      >
        {formatPrice(price, currency)}
      </span>
      {compare !== null && compare > price && (
        <span
          className={`text-base line-through decoration-1 ${dark ? "text-paper/55" : "text-muted-foreground"}`}
        >
          {formatPrice(compare, currency)}
        </span>
      )}
      {pct !== null && size === "lg" && (
        <span className="rounded-sm border border-gold/60 px-2 py-0.5 text-xs font-semibold text-gold sm:text-sm">
          Économie de {pct} %
        </span>
      )}
    </div>
  );
}

/** "+40" -> "+40 téléchargements"; "1" -> "1 téléchargement". */
function downloadsLabel(raw: string): string {
  const digits = Number(raw.replace(/[^0-9]/g, ""));
  return digits === 1 && !raw.includes("+") ? `${raw} téléchargement` : `${raw} téléchargements`;
}

type CtaPosition = "visible" | "above" | "below";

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
  const [ctaPosition, setCtaPosition] = React.useState<CtaPosition>("visible");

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

  // Buy bar: tells us where the main button is. On a phone the bar shows whenever the button is out of
  // view (even below the fold on a small screen); on a large screen only once it has been scrolled past.
  React.useEffect(() => {
    const node = ctaRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setCtaPosition(
          entry.isIntersecting ? "visible" : entry.boundingClientRect.top < 0 ? "above" : "below",
        );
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
            <div key={benefit.title} className="border border-primary/15 bg-background p-5 md:p-6">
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
  const previews = page.previews;
  const hasPreviews = previews.length > 0;
  const unavailable = !region;

  // The product picture. Cut-out (default): shown whole with a soft shadow. Full scene: framed.
  const visual = product.cover_image ? (
    page.cover_fit === "fit" ? (
      <img
        src={product.cover_image}
        alt={product.title}
        className="relative block h-auto w-full object-contain drop-shadow-[0_26px_26px_rgba(0,0,0,0.5)] lg:mx-auto lg:max-h-[34rem] lg:w-auto"
      />
    ) : (
      <div className="relative aspect-[4/5] overflow-hidden rounded-sm shadow-[0_26px_50px_-20px_rgba(0,0,0,0.7)]">
        <img src={product.cover_image} alt={product.title} className="absolute inset-0 size-full object-cover" />
      </div>
    )
  ) : (
    <div className="relative aspect-[3/4] overflow-hidden rounded-sm shadow-[0_26px_50px_-20px_rgba(0,0,0,0.7)] ring-1 ring-paper/15">
      <ProductCover title={product.title} />
    </div>
  );

  const barVisibility =
    ctaPosition === "above"
      ? "translate-y-0"
      : ctaPosition === "below"
        ? "translate-y-0 lg:translate-y-full"
        : "translate-y-full";

  return (
    <main id="main" className="bg-background text-foreground">
      <SiteHeader variant="dark" />

      {/* ─── Hero ───
          Phone: title and a small cover side by side, then price and the buy button right below, so
          the button is on the first screen. Large screen: text left, product on a soft circle right. */}
      <section
        className={`relative overflow-hidden bg-primary text-paper ${
          hasPreviews ? "pb-28 lg:pb-40" : "pb-12 lg:pb-20"
        } pt-6 lg:pt-14`}
      >
        <div className="relative mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-6 px-6 sm:px-10 lg:grid-cols-[1.1fr_1fr] lg:gap-x-16 lg:gap-y-8 lg:px-10">
          {/* Intro */}
          <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
            {(page.badge || page.format_badge) && (
              <div className="flex flex-wrap gap-2">
                {page.badge && (
                  <span className="rounded-sm border border-paper/30 px-2.5 py-1 text-xs font-medium text-paper/90">
                    {page.badge}
                  </span>
                )}
                {page.format_badge && (
                  <span className="rounded-sm bg-paper/10 px-2.5 py-1 text-xs font-medium text-paper">
                    {page.format_badge}
                  </span>
                )}
              </div>
            )}
            <h1 className="mt-4 text-balance font-display text-[2.15rem] font-light leading-[1.04] tracking-tight text-paper sm:text-5xl lg:mt-6 lg:text-7xl">
              {product.title}
            </h1>
            {product.headline && (
              <p className="mt-4 max-w-xl text-pretty text-[0.95rem] leading-relaxed text-paper/80 sm:text-lg">
                {product.headline}
              </p>
            )}
          </div>

          {/* Product */}
          <div className="relative w-[34vw] max-w-[10.5rem] rotate-3 self-start sm:w-[30vw] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:w-full lg:max-w-none lg:rotate-0 lg:self-center">
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 size-[170%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-paper/[0.07] lg:size-[125%]"
            />
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 hidden size-[105%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-gold/25 lg:block"
            />
            {visual}
          </div>

          {/* Buying block */}
          <div className="col-span-2 lg:col-span-1 lg:col-start-1 lg:row-start-2">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 lg:justify-start">
              {page.price !== null && (
                <PriceBlock price={page.price} compare={page.compare_price} currency={page.currency} />
              )}
              {page.downloads && (
                <p className="inline-flex items-center gap-1.5 text-sm font-medium text-paper/85">
                  <Download className="size-4 text-gold" aria-hidden="true" />
                  {downloadsLabel(page.downloads)}
                </p>
              )}
            </div>

            <div ref={ctaRef} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
              {unavailable ? (
                <p className="text-sm text-paper/70">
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
                  className="link-underline hidden min-h-11 items-center text-base font-medium text-paper sm:inline-flex"
                >
                  {page.secondary_label}
                </a>
              )}
            </div>

            {error && (
              <p role="alert" className="mt-3 text-sm text-ochre">
                {error}
              </p>
            )}

            {page.trust.length > 0 && (
              <ul className="mt-5 grid grid-cols-3 divide-x divide-paper/20 border-t border-paper/15 pt-4 lg:max-w-xl">
                {page.trust.slice(0, 3).map((item) => {
                  const Icon = PRODUCT_ICONS[item.icon];
                  return (
                    <li
                      key={item.label}
                      className="flex items-center gap-2 px-3 text-[11px] leading-snug text-paper/85 first:pl-0 last:pr-0 sm:text-sm"
                    >
                      <Icon className="size-5 shrink-0 text-gold" aria-hidden="true" />
                      <span>{item.label}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            {page.payment_note && (
              <p className="mt-3 max-w-xl text-xs leading-relaxed text-paper/60">{page.payment_note}</p>
            )}
            {page.guarantee && (
              <p className="mt-2 max-w-xl text-xs font-medium leading-relaxed text-paper/85">
                {page.guarantee}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ─── Inside the product: pages straddle the dark and light backgrounds ─── */}
      {hasPreviews && (
        <div className="relative z-10 -mt-24 pb-6 lg:-mt-32 lg:pb-10">
          <ul
            className={`mx-auto flex max-w-6xl snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-4 sm:px-10 lg:snap-none lg:items-end lg:justify-center lg:gap-0 lg:overflow-visible lg:pb-0`}
          >
            {previews.map((src, i) => {
              const fan = previews.length === 3;
              const tilt = !fan ? "" : i === 0 ? "lg:-rotate-3" : i === 2 ? "lg:rotate-3" : "lg:-translate-y-6";
              return (
                <li
                  key={src}
                  className={`w-[58%] shrink-0 snap-center sm:w-[40%] lg:w-1/4 lg:max-w-[17.5rem] ${
                    fan ? "lg:-mx-3" : "lg:mx-3"
                  } ${tilt}`}
                >
                  <img
                    src={src}
                    alt={`Aperçu de ${product.title}, ${i + 1}`}
                    loading="lazy"
                    className="aspect-[3/4] w-full bg-paper object-cover shadow-[0_28px_50px_-22px_rgba(10,35,25,0.65)]"
                  />
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* ─── Highlights ─── */}
      {page.highlights.length > 0 && (
        <section className="px-6 py-10 sm:px-10 md:py-14">
          <ul className="mx-auto grid max-w-7xl gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {page.highlights.map((item) => {
              const Icon = PRODUCT_ICONS[item.icon];
              return (
                <li
                  key={item.label}
                  className="flex items-center gap-3 border border-primary/10 bg-ivory p-3"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-forest text-paper">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-medium leading-snug text-primary">{item.label}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* ─── Contents ─── */}
      {tabs.length > 0 && (
        <section id="contenu" className="scroll-mt-6 bg-ivory px-6 py-16 sm:px-10 md:py-24">
          <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <SplitHeading
              as="h2"
              className="font-display text-3xl font-light leading-[1.1] tracking-tight text-primary md:text-5xl lg:sticky lg:top-10 lg:self-start"
            >
              {page.contents_title}
            </SplitHeading>
            <div>
              <ProductTabs tabs={tabs} />
            </div>
          </div>
        </section>
      )}

      {/* ─── What customers say (only real quotes entered in the back office) ─── */}
      {page.testimonials.length > 0 && (
        <section className="px-6 py-16 sm:px-10 md:py-24">
          <div className="mx-auto max-w-7xl">
            <SplitHeading
              as="h2"
              className="font-display text-3xl font-light leading-[1.1] tracking-tight text-primary md:text-5xl"
            >
              Ce qu'en disent les clients
            </SplitHeading>
            <ul className="mt-10 grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]">
              {page.testimonials.map((item) => (
                <li key={item.quote} className="border border-primary/10 bg-ivory p-6 md:p-8">
                  <blockquote className="font-display text-xl leading-snug text-primary md:text-2xl">
                    « {item.quote} »
                  </blockquote>
                  {item.author && <p className="mt-4 text-sm text-muted-foreground">{item.author}</p>}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ─── Questions ─── */}
      {faq.length > 0 && (
        <section className="bg-ivory px-6 py-16 sm:px-10 md:py-24">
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

      {/* Buy bar: on a phone whenever the main button is out of view; on a large screen after it. */}
      {!unavailable && (
        <div
          aria-hidden={ctaPosition === "visible"}
          className={`fixed inset-x-0 bottom-0 z-40 border-t border-primary/15 bg-background px-4 py-3 shadow-[0_-12px_30px_-20px_rgba(10,35,25,0.5)] transition-transform duration-300 ${barVisibility}`}
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 sm:px-6">
            <div className="min-w-0">
              <p className="hidden truncate font-display text-xl text-primary lg:block">{product.title}</p>
              {page.price !== null ? (
                <PriceBlock
                  price={page.price}
                  compare={page.compare_price}
                  currency={page.currency}
                  tone="light"
                  size="sm"
                />
              ) : (
                <span className="font-display text-xl text-primary lg:hidden">{product.title}</span>
              )}
            </div>
            <button
              type="button"
              onClick={onBuy}
              disabled={busy}
              tabIndex={ctaPosition === "visible" ? -1 : 0}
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
