import { createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowRight, Check, Download, Loader2 } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { CaptureDialog } from "@/components/product/capture-dialog";
import { PreviewGallery } from "@/components/product/preview-gallery";
import { PRODUCT_ICONS } from "@/components/product/product-icons";
import { ProductCover } from "@/components/product/product-cover";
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

const ctaBase =
  "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-sm bg-ochre px-8 text-base font-semibold text-forest-black transition hover:bg-ochre/90 active:scale-[0.98] disabled:opacity-70";

const h2Class = "font-display text-3xl font-light leading-[1.1] tracking-tight text-primary md:text-4xl";

function PriceBlock({
  price,
  compare,
  currency,
  tone = "dark",
  size = "lg",
  chip = true,
}: {
  price: number;
  compare: number | null;
  currency: string;
  tone?: "dark" | "light";
  size?: "lg" | "sm";
  /** "Économie de N %" next to the price (dark tone only). */
  chip?: boolean;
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
      {pct !== null && size === "lg" && chip && dark && (
        <span className="rounded-sm border border-gold/60 px-2 py-0.5 text-xs font-semibold text-gold">
          −{pct} %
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

  const features = product.features.filter(Boolean);
  const intro = product.description.trim();
  const faq = product.faq.filter((item) => item.q && item.a);
  const previews = page.previews;
  const hasAside = previews.length > 0 || page.details.length > 0;
  const hasContent = features.length > 0 || intro.length > 0 || hasAside;
  const unavailable = !region;
  const pct = page.price !== null ? discountPercent(page.price, page.compare_price) : null;
  const photoStyle = page.hero_style === "photo";
  const scene = page.scene_image || product.cover_image;

  // The main button, shared by both hero styles. A function (not a component) so it never remounts.
  const buyButton = (className = "") =>
    unavailable ? (
      <p className="text-sm opacity-70">Ce produit n'est pas encore disponible. Revenez bientôt.</p>
    ) : (
      <button type="button" onClick={onBuy} disabled={busy} className={`${ctaBase} ${className}`}>
        {busy && !dialogOpen ? (
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        ) : (
          <>
            {config.cta_label}
            <ArrowRight className="size-5" aria-hidden="true" />
          </>
        )}
      </button>
    );

  const seeContentLink = (className: string) =>
    hasContent && page.secondary_label ? (
      <a
        href="#contenu"
        onClick={scrollToContent}
        className={`link-underline min-h-11 items-center justify-center text-sm font-medium ${className}`}
      >
        {page.secondary_label}
      </a>
    ) : null;

  const keyPoints = (tone: "light" | "dark") =>
    page.highlights.length > 0 ? (
      <ul className="grid gap-2">
        {page.highlights.map((item) => {
          const Icon = PRODUCT_ICONS[item.icon];
          return (
            <li
              key={item.label}
              className={`flex items-center gap-3 text-[0.95rem] leading-snug ${
                tone === "dark" ? "text-paper/90" : "text-paper"
              }`}
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-paper/10">
                <Icon className="size-[1.1rem] text-gold" aria-hidden="true" />
              </span>
              <span>{item.label}</span>
            </li>
          );
        })}
      </ul>
    ) : null;

  const barVisibility =
    ctaPosition === "above"
      ? "translate-y-0"
      : ctaPosition === "below"
        ? "translate-y-0 lg:translate-y-full"
        : "translate-y-full";

  // Alternating backgrounds below the hero. The FAQ is always ivory, so the section before it is not.
  const benefitsTone =
    page.testimonials.length > 0 ? "bg-ivory" : "border-t border-primary/10 bg-background";

  return (
    <main id="main" className="bg-background text-foreground">
      {/* ─── Hero ─── */}
      {photoStyle ? (
        // Style "photo": a full-bleed scene, and a solid dark panel (rounded, overlapping the picture)
        // carrying the text. Phone: picture on top, panel below. Large screen: panel over the picture.
        <section className="relative bg-forest-black text-paper lg:min-h-[46rem]">
          <SiteHeader variant="overlay" />
          <div className="relative h-[36svh] min-h-[14rem] max-h-[24rem] overflow-hidden lg:absolute lg:inset-0 lg:h-auto lg:max-h-none lg:min-h-0">
            {scene ? (
              <img
                src={scene}
                alt={product.title}
                className="absolute inset-0 size-full object-cover"
                fetchPriority="high"
              />
            ) : (
              <ProductCover title={product.title} />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-28 bg-linear-to-b from-black/55 to-transparent"
            />
          </div>

          <div className="relative -mt-8 rounded-t-[2rem] bg-forest-black px-5 pb-8 pt-7 sm:px-10 lg:mx-auto lg:mt-0 lg:flex lg:min-h-[46rem] lg:max-w-7xl lg:items-end lg:rounded-none lg:bg-transparent lg:px-10 lg:pb-16 lg:pt-40">
            <div className="lg:w-[33rem] lg:rounded-[2rem] lg:bg-forest-black lg:p-10">
              {(page.badge || page.format_badge) && (
                <div className="mb-3 flex flex-wrap gap-2">
                  {page.badge && (
                    <span className="rounded-sm border border-paper/30 px-2 py-0.5 text-xs font-medium text-paper/90">
                      {page.badge}
                    </span>
                  )}
                  {page.format_badge && (
                    <span className="rounded-sm bg-paper/10 px-2 py-0.5 text-xs font-medium text-paper">
                      {page.format_badge}
                    </span>
                  )}
                </div>
              )}
              <h1 className="text-balance font-display text-[2rem] font-light leading-[1.05] tracking-tight sm:text-5xl lg:text-[3.25rem]">
                {product.title}
              </h1>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 lg:mt-5 lg:justify-start">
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

              {product.headline && (
                <p className="mt-3 line-clamp-2 text-pretty text-[0.95rem] leading-relaxed text-paper/75 lg:mt-4 lg:line-clamp-none">
                  {product.headline}
                </p>
              )}

              {page.highlights.length > 0 && <div className="mt-4 lg:mt-6">{keyPoints("dark")}</div>}

              <div ref={ctaRef} className="mt-5 lg:mt-7">
                {buyButton()}
                {error && (
                  <p role="alert" className="mt-3 text-sm text-ochre">
                    {error}
                  </p>
                )}
                {seeContentLink("mt-1 hidden w-full text-paper sm:inline-flex lg:justify-start")}
              </div>
            </div>
          </div>
        </section>
      ) : (
        // Style "card": coloured background, big headline, and a white card holding the product
        // picture (a 3D document on pure white), the price and the buy button.
        <section className="relative overflow-hidden bg-linear-to-b from-primary via-primary to-forest-black text-paper">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(70%_55%_at_85%_0%,rgba(255,255,255,0.14),transparent)]"
          />
          <SiteHeader variant="overlay" />
          <div className="relative mx-auto grid max-w-7xl gap-5 px-5 pb-8 pt-[5.5rem] sm:px-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-x-16 lg:gap-y-6 lg:pb-20 lg:pt-36">
            <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
              {page.badge && (
                <span className="inline-block rounded-sm border border-paper/30 px-2 py-0.5 text-xs font-medium text-paper/90">
                  {page.badge}
                </span>
              )}
              <h1 className="mt-3 text-balance font-display text-[2.3rem] font-light leading-[1.02] tracking-tight sm:text-6xl lg:mt-5 lg:text-7xl">
                {product.title}
              </h1>
              {product.headline && (
                <p className="mt-3 line-clamp-2 max-w-xl text-pretty text-base leading-relaxed text-paper/80 sm:line-clamp-none lg:mt-5 lg:text-lg">
                  {product.headline}
                </p>
              )}
            </div>

            {/* White card */}
            <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
              <div className="rounded-[1.75rem] bg-white p-3 text-forest-black shadow-[0_34px_60px_-30px_rgba(0,0,0,0.7)] lg:p-4">
                <div className="relative h-44 overflow-hidden rounded-[1.25rem] bg-white sm:h-64 lg:h-[25rem]">
                  {product.cover_image ? (
                    <img
                      src={product.cover_image}
                      alt={product.title}
                      className="size-full object-contain mix-blend-multiply"
                      fetchPriority="high"
                    />
                  ) : (
                    <ProductCover title={product.title} />
                  )}
                  {pct !== null && (
                    <span className="absolute left-2 top-2 rounded-sm bg-ochre px-2.5 py-1 text-xs font-bold text-forest-black sm:left-3 sm:top-3 sm:text-sm">
                      −{pct} %
                    </span>
                  )}
                  {page.format_badge && (
                    <span className="absolute bottom-2 left-2 rounded-sm bg-forest-black px-2.5 py-1 text-xs font-medium text-paper sm:bottom-3 sm:left-3">
                      {page.format_badge}
                    </span>
                  )}
                </div>

                <div className="px-1 pb-1 pt-3 lg:px-2 lg:pt-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    {page.price !== null && (
                      <PriceBlock
                        price={page.price}
                        compare={page.compare_price}
                        currency={page.currency}
                        tone="light"
                      />
                    )}
                    {page.downloads && (
                      <p className="inline-flex items-center gap-1.5 text-sm font-medium text-forest-black/70">
                        <Download className="size-4 text-primary" aria-hidden="true" />
                        {downloadsLabel(page.downloads)}
                      </p>
                    )}
                  </div>
                  <div ref={ctaRef}>
                    {buyButton()}
                    {error && (
                      <p role="alert" className="mt-3 text-sm text-terracotta">
                        {error}
                      </p>
                    )}
                  </div>
                  {seeContentLink("mt-1 hidden w-full text-forest-black sm:inline-flex")}
                </div>
              </div>
            </div>

            {/* Key points: under the card on a phone, under the headline on a large screen */}
            {page.highlights.length > 0 && (
              <div className="lg:col-start-1 lg:row-start-2 lg:self-start">{keyPoints("light")}</div>
            )}
          </div>
        </section>
      )}

      {/* ─── Reassurance band (same under both styles) ─── */}
      {(page.trust.length > 0 || page.payment_note || page.guarantee) && (
        <div className="border-b border-primary/10 bg-ivory px-5 py-5 sm:px-10">
          <div className="mx-auto flex max-w-7xl flex-col items-center gap-2 text-center">
            {page.trust.length > 0 && (
              <ul className="flex flex-wrap justify-center gap-x-7 gap-y-2">
                {page.trust.map((item) => {
                  const Icon = PRODUCT_ICONS[item.icon];
                  return (
                    <li
                      key={item.label}
                      className="flex items-center gap-2 text-sm font-medium text-primary"
                    >
                      <Icon className="size-4 shrink-0 text-forest" aria-hidden="true" />
                      {item.label}
                    </li>
                  );
                })}
              </ul>
            )}
            {page.guarantee && <p className="text-sm text-foreground/80">{page.guarantee}</p>}
            {page.payment_note && (
              <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
                {page.payment_note}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ─── What you get: checklist on the left, pictures and facts on the right ─── */}
      {hasContent && (
        <section id="contenu" className="scroll-mt-6 px-5 py-12 sm:px-10 md:py-20">
          <div
            className={`mx-auto grid gap-10 ${
              hasAside ? "max-w-7xl lg:grid-cols-[1.1fr_0.9fr] lg:gap-16" : "max-w-3xl"
            }`}
          >
            <div>
              <h2 className={h2Class}>{page.contents_title}</h2>
              {intro && (
                <p className="mt-4 max-w-xl whitespace-pre-line text-base leading-relaxed text-foreground/85">
                  {intro}
                </p>
              )}
              {features.length > 0 && (
                <ul className="mt-6 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                  {features.map((item) => (
                    <li key={item} className="flex items-start gap-3 text-[0.95rem] leading-snug">
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm bg-forest text-paper">
                        <Check className="size-3.5" aria-hidden="true" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {hasAside && (
              <div className="space-y-8">
                {previews.length > 0 && (
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-primary">
                      Un aperçu de l'intérieur
                    </h3>
                    <PreviewGallery images={previews} title={product.title} />
                  </div>
                )}
                {page.details.length > 0 && (
                  <dl className="divide-y divide-primary/10 border border-primary/15 bg-ivory px-5">
                    {page.details.map((detail) => (
                      <div
                        key={detail.label}
                        className="flex items-baseline justify-between gap-6 py-3 text-sm"
                      >
                        <dt className="text-muted-foreground">{detail.label}</dt>
                        <dd className="text-right font-medium text-foreground">{detail.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ─── What it changes: short columns, no cards ─── */}
      {page.benefits.length > 0 && (
        <section className={`px-5 py-12 sm:px-10 md:py-16 ${benefitsTone}`}>
          <div className="mx-auto max-w-7xl">
            <h2 className={h2Class}>Ce que ça change pour vous</h2>
            <ul className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-x-8 gap-y-6">
              {page.benefits.map((benefit) => (
                <li key={benefit.title} className="border-t-2 border-gold pt-4">
                  <h3 className="font-display text-xl font-medium leading-snug text-primary">
                    {benefit.title}
                  </h3>
                  {benefit.text && (
                    <p className="mt-2 text-sm leading-relaxed text-foreground/80">{benefit.text}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ─── What customers say (only real quotes entered in the back office) ─── */}
      {page.testimonials.length > 0 && (
        <section className="px-5 py-12 sm:px-10 md:py-16">
          <div className="mx-auto max-w-7xl">
            <h2 className={h2Class}>Ce qu'en disent les clients</h2>
            <ul className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(16rem,1fr))] gap-x-10 gap-y-8">
              {page.testimonials.map((item) => (
                <li key={item.quote} className="border-l-2 border-gold pl-5">
                  <blockquote className="font-display text-xl leading-snug text-primary">
                    « {item.quote} »
                  </blockquote>
                  {item.author && <p className="mt-3 text-sm text-muted-foreground">{item.author}</p>}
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
