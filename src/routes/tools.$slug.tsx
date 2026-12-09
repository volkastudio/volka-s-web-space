import { createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowRight, Download, Loader2, ShoppingBag, Sparkles } from "lucide-react";
import * as React from "react";
import { z } from "zod";

import { CaptureDialog, type FreeDeliveryResult } from "@/components/product/capture-dialog";
import { PaymentMethodsBanner } from "@/components/product/payment-methods-banner";
import { ProductContents } from "@/components/product/product-contents";
import { ProductCover } from "@/components/product/product-cover";
import { PRODUCT_ICONS } from "@/components/product/product-icons";
import { Faq } from "@/components/pillar/faq";
import { Reveal } from "@/components/reveal";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SplitHeading } from "@/components/split-heading";
import { useAdsConsent } from "@/lib/analytics/consent";
import { trackPixel } from "@/lib/analytics/meta-pixel";
import { track } from "@/lib/analytics/tracker";
import { resolveShownPrice, type FixedPrices } from "@/lib/sales/display-currency";
import { discountPercent } from "@/lib/sales/format-price";
import {
  captureContact,
  claimFreeProduct,
  getPublicProduct,
  getRegionRedirectUrl,
  trackProductCta,
} from "@/lib/sales/sales.functions";
import type { DigitalProductWithRegions } from "@/lib/sales/sales.server";
import { useVisitorCountry } from "@/lib/sales/visitor-country";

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
  fixed,
  tone = "dark",
  size = "lg",
  className = "",
}: {
  price: number;
  compare: number | null;
  currency: string;
  fixed?: FixedPrices | undefined;
  tone?: "dark" | "light";
  size?: "lg" | "md" | "sm";
  className?: string;
}) {
  const dark = tone === "dark";
  // Europeans see euros, North Americans dollars (exact when typed in the editor, else approximate);
  // everybody else the base currency.
  const shown = resolveShownPrice({ price, compare, base: currency, country: useVisitorCountry(), fixed });
  return (
    <div className={`flex flex-wrap items-baseline gap-x-3 gap-y-1 ${className}`}>
      <span
        className={`font-display font-medium leading-none ${
          size === "lg" ? "text-4xl md:text-5xl" : size === "md" ? "text-3xl" : "text-2xl"
        } ${dark ? "text-paper" : "text-forest-black"}`}
      >
        {shown.price}
      </span>
      {shown.compare !== null && (
        <span
          className={`text-base line-through decoration-1 ${dark ? "text-paper/55" : "text-forest-black/50"}`}
        >
          {shown.compare}
        </span>
      )}
      {shown.approximate && size !== "sm" && (
        <span
          className={`basis-full text-xs ${dark ? "text-paper/60" : "text-forest-black/55"} ${
            className.includes("justify-center") ? "text-center" : ""
          }`}
        >
          Prix indicatif, converti au moment du paiement.
        </span>
      )}
    </div>
  );
}

/** Shown instead of the price on a free product. */
function FreePrice({
  tone = "dark",
  size = "md",
  className = "",
}: {
  tone?: "dark" | "light";
  size?: "md" | "sm";
  className?: string;
}) {
  return (
    <div className={`flex items-baseline ${className}`}>
      <span
        className={`font-display font-medium leading-none ${
          size === "md" ? "text-3xl" : "text-2xl"
        } ${tone === "dark" ? "text-paper" : "text-forest-black"}`}
      >
        Gratuit
      </span>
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
  // Free product (lead magnet): the button opens the form, then the visitor gets the file.
  const isFree = config.free.enabled;

  const consent = useAdsConsent();
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [delivery, setDelivery] = React.useState<FreeDeliveryResult | null>(null);
  const [ctaPosition, setCtaPosition] = React.useState<CtaPosition>("visible");

  const ctaRef = React.useRef<HTMLDivElement>(null);
  const tracked = React.useRef(false);
  const viewed = React.useRef(false);
  const viewLogged = React.useRef(false);

  // First-party analytics (no cookie, anonymous, shown in Ventes → Statistiques). Every event carries
  // the page style so the two hero styles can be compared.
  const heroStyle = page.hero_style;
  const trackSales = React.useCallback(
    (name: "sales_view" | "sales_cta_click" | "sales_outbound" | "sales_lead" | "engagement", extra: Record<string, unknown> = {}, depth?: { scrollDepth: number; durationSeconds: number }) =>
      track(name, {
        entityType: "sales",
        entityId: product.slug,
        ...(depth ?? {}),
        metadata: { hero_style: heroStyle, ...extra },
      }),
    [product.slug, heroStyle],
  );

  // One page view per visit
  React.useEffect(() => {
    if (viewLogged.current) return;
    viewLogged.current = true;
    trackSales("sales_view");
  }, [trackSales]);

  // "Engaged" visit: the visitor scrolled 30 % of the page, or stayed 20 seconds with the tab open.
  React.useEffect(() => {
    const started = Date.now();
    let sent = false;
    let maxScroll = 0;
    let timer = 0;
    const stop = () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
    const send = () => {
      if (sent) return;
      sent = true;
      stop();
      trackSales("engagement", {}, {
        scrollDepth: Math.min(100, Math.round(maxScroll)),
        durationSeconds: Math.round((Date.now() - started) / 1000),
      });
    };
    function onScroll() {
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      if (total <= 0) return;
      maxScroll = Math.max(maxScroll, (window.scrollY / total) * 100);
      if (maxScroll >= 30) send();
    }
    timer = window.setTimeout(() => {
      if (document.visibilityState === "visible") send();
    }, 20_000);
    window.addEventListener("scroll", onScroll, { passive: true });
    return stop;
  }, [trackSales]);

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
        trackSales("sales_outbound");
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

  const onBuy = (location: "hero" | "bar" = "hero") => {
    trackSales("sales_cta_click", { location });
    if (!tracked.current) {
      tracked.current = true;
      trackProductCta({ data: { slug: product.slug } }).catch(() => {});
    }
    if (isFree) {
      setSubmitError(null);
      setDialogOpen(true);
      return;
    }
    trackPixel("InitiateCheckout", pixelParams);
    if (capture.mode !== "off") {
      setDialogOpen(true);
      return;
    }
    void goToCheckout();
  };

  const onCaptureSubmit = async (values: { email: string; name: string; consent: boolean }) => {
    if (isFree) {
      setBusy(true);
      setSubmitError(null);
      trackSales("sales_lead");
      const res = await claimFreeProduct({
        data: {
          slug: product.slug,
          email: values.email,
          ...(capture.ask_name && values.name ? { name: values.name } : {}),
          marketingConsent: values.consent,
          ...(sourceTag ? { sourceTag } : {}),
        },
      }).catch(() => null);
      setBusy(false);
      if (res && res.success) {
        trackPixel("Lead", {
          content_name: product.title,
          content_ids: [product.slug],
          content_type: "product",
        });
        setDelivery({
          downloadUrl: res.downloadUrl,
          emailed: res.emailed,
          email: values.email,
          title: config.free.success_title,
          message: config.free.success_message,
          fileLabel: config.free.file_label,
        });
      } else {
        setSubmitError(
          res && !res.success ? res.error : "Une erreur est survenue. Réessayez dans un instant.",
        );
      }
      return;
    }
    setBusy(true);
    trackSales("sales_lead");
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
  const hasContent = features.length > 0 || intro.length > 0 || previews.length > 0;
  const unavailable = !region && !isFree;
  // The banner replaces the old sentence "Mobile Money, carte bancaire...". A note typed by hand in the
  // editor still shows under the banner; the old default sentence does not.
  const customPaymentNote =
    page.payment_note && !/^Mobile Money, carte bancaire/i.test(page.payment_note.trim())
      ? page.payment_note
      : "";
  const pct = page.price !== null ? discountPercent(page.price, page.compare_price) : null;
  // Exact prices for Europe and North America, typed in the editor (empty = approximate conversion).
  const fixedPrices: FixedPrices = {
    EUR: { price: page.price_eur, compare: page.compare_price_eur },
    USD: { price: page.price_usd, compare: page.compare_price_usd },
  };
  const photoStyle = page.hero_style === "photo";
  const scene = page.scene_image || product.cover_image;

  // The main button, shared by both hero styles. A function (not a component) so it never remounts.
  const buyButton = () =>
    unavailable ? (
      <p className="text-sm opacity-70">Ce produit n'est pas encore disponible. Revenez bientôt.</p>
    ) : (
      <button type="button" onClick={() => onBuy("hero")} disabled={busy} className={ctaBase}>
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

  // The 3 key points as white pills (like the inspiration screens).
  const keyPills = (className = "") =>
    page.highlights.length > 0 ? (
      <ul className={`flex flex-wrap justify-center gap-2.5 ${className}`}>
        {page.highlights.map((item) => {
          const Icon = PRODUCT_ICONS[item.icon];
          return (
            <li
              key={item.label}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold leading-tight text-forest-black"
            >
              <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
              {item.label}
            </li>
          );
        })}
      </ul>
    ) : null;

  const downloadsChip = page.downloads ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-paper/10 px-3 py-1 text-xs font-medium text-paper">
      <Download className="size-3.5 text-gold" aria-hidden="true" />
      {downloadsLabel(page.downloads)}
    </span>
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
        // Style "photo": the product picture runs full width at the top; a black panel with rounded
        // top corners overlaps its bottom edge and carries centred text: price, name, downloads,
        // key-point pills, short text, buy button. Large screen: the panel sits over the picture.
        <section className="relative flex min-h-svh flex-col bg-forest-black text-paper">
          <SiteHeader variant="overlay" />
          <div className="relative min-h-[15rem] flex-1 overflow-hidden lg:absolute lg:inset-0 lg:min-h-0">
            {scene ? (
              <img
                src={scene}
                alt={product.title}
                className="absolute inset-0 size-full object-cover object-[60%_50%]"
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

          <div className="relative -mt-9 rounded-t-[2.25rem] bg-forest-black px-6 pb-9 pt-9 text-center sm:px-10 lg:mx-auto lg:mt-0 lg:flex lg:w-full lg:max-w-7xl lg:flex-1 lg:items-end lg:rounded-none lg:bg-transparent lg:px-10 lg:pb-20 lg:pt-40">
            <div className="mx-auto w-full max-w-md lg:mx-0 lg:w-[27rem] lg:max-w-none lg:rounded-[2.25rem] lg:bg-forest-black lg:p-10">
              {isFree && <FreePrice className="justify-center" />}
              {!isFree && page.price !== null && (
                <PriceBlock
                  price={page.price}
                  compare={page.compare_price}
                  currency={page.currency}
                  fixed={fixedPrices}
                  size="md"
                  className="justify-center"
                />
              )}
              <h1 className="mt-3 text-balance font-display text-[2.4rem] font-light leading-[1.04] tracking-tight sm:text-5xl">
                {product.title}
              </h1>
              {(downloadsChip || page.format_badge) && (
                <p className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-paper/80">
                  {downloadsChip}
                  {page.format_badge && <span>{page.format_badge}</span>}
                </p>
              )}
              {page.highlights.length > 0 && <div className="mt-5">{keyPills()}</div>}
              {product.headline && (
                <p className="mt-5 line-clamp-2 text-pretty text-sm leading-relaxed text-paper/65">
                  {product.headline}
                </p>
              )}
              <div ref={ctaRef} className="mt-7">
                {buyButton()}
                {error && (
                  <p role="alert" className="mt-3 text-sm text-ochre">
                    {error}
                  </p>
                )}
                {seeContentLink("mt-1 hidden w-full text-paper sm:inline-flex")}
              </div>
            </div>
          </div>
        </section>
      ) : (
        // Style "card": green gradient, big headline, and a white card holding the product picture
        // (a 3D document on pure white) and the price. The round bag button overlaps the card's bottom
        // edge; the real buy button sits under the card. Side cards peek out, like a carousel.
        <section className="relative flex min-h-svh flex-col overflow-hidden bg-linear-to-b from-forest-black via-primary to-forest text-paper">
          <SiteHeader variant="overlay" />
          <div className="relative mx-auto my-auto grid w-full max-w-7xl gap-9 px-6 pb-10 pt-24 text-center sm:px-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-x-24 lg:py-32 lg:text-left">
            <div>
              <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-start">
                {page.badge && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-paper/10 px-3 py-1 text-xs font-medium text-paper">
                    <Sparkles className="size-3.5 text-gold" aria-hidden="true" />
                    {page.badge}
                  </span>
                )}
                {downloadsChip}
              </div>
              <h1 className="mt-4 text-balance font-display text-[2.7rem] font-light leading-[1.02] tracking-tight sm:text-6xl lg:mt-6 lg:text-7xl">
                {product.title}
              </h1>
              {product.headline && (
                <p className="mx-auto mt-4 line-clamp-2 max-w-sm text-pretty text-[0.95rem] leading-relaxed text-paper/75 lg:mx-0 lg:mt-6 lg:line-clamp-none lg:max-w-lg lg:text-base">
                  {product.headline}
                </p>
              )}
              {page.highlights.length > 0 && (
                <div className="mt-10 hidden lg:block">{keyPills("lg:justify-start")}</div>
              )}
            </div>

            <div>
              <div className="relative mx-auto max-w-sm lg:max-w-md">
                <span
                  aria-hidden="true"
                  className="absolute -left-3 inset-y-5 w-8 rounded-[1.5rem] bg-white/25 lg:-left-10 lg:w-16"
                />
                <span
                  aria-hidden="true"
                  className="absolute -right-3 inset-y-5 w-8 rounded-[1.5rem] bg-white/25 lg:-right-10 lg:w-16"
                />
                <div className="relative rounded-[1.75rem] bg-white px-5 pb-10 pt-5 text-forest-black">
                  <div className="relative h-40 overflow-hidden rounded-[1.25rem] bg-white p-3 sm:h-56 lg:h-72 lg:p-5">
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
                  </div>
                  {!isFree && pct !== null && (
                    <span className="absolute right-4 top-4 rounded-full bg-forest-black px-2.5 py-1 text-xs font-bold text-white">
                      −{pct} %
                    </span>
                  )}
                  {isFree && <FreePrice tone="light" className="mt-4 justify-center" />}
                  {!isFree && page.price !== null && (
                    <PriceBlock
                      price={page.price}
                      compare={page.compare_price}
                      currency={page.currency}
                      fixed={fixedPrices}
                      tone="light"
                      size="md"
                      className="mt-4 justify-center"
                    />
                  )}
                  {!unavailable && (
                    <button
                      type="button"
                      onClick={() => onBuy("hero")}
                      disabled={busy}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="absolute -bottom-6 left-1/2 flex size-12 -translate-x-1/2 items-center justify-center rounded-full bg-forest-black text-white shadow-lg transition active:scale-95"
                    >
                      {isFree ? <Download className="size-5" /> : <ShoppingBag className="size-5" />}
                    </button>
                  )}
                </div>
              </div>

              <div ref={ctaRef} className="mx-auto mt-10 max-w-sm lg:max-w-md">
                {buyButton()}
                {error && (
                  <p role="alert" className="mt-3 text-sm text-ochre">
                    {error}
                  </p>
                )}
                {seeContentLink("mt-1 hidden w-full text-paper sm:inline-flex")}
              </div>
              {page.highlights.length > 0 && <div className="mt-6 lg:hidden">{keyPills()}</div>}
            </div>
          </div>
        </section>
      )}

      {/* ─── Reassurance band (same under both styles) ─── */}
      {(page.trust.length > 0 || page.guarantee || !unavailable || customPaymentNote) && (
        <div className="border-b border-primary/10 bg-ivory px-5 py-5 sm:px-10">
          <div className="mx-auto flex max-w-7xl flex-col items-center gap-3 text-center">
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
            {/* Payment methods: shown for the visitor's country, moving like a carousel when the row is long */}
            {!unavailable && !isFree && <PaymentMethodsBanner className="w-full max-w-3xl" />}
            {customPaymentNote && (
              <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
                {customPaymentNote}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ─── What you get: bento grid (checklist, fanned page previews, key figure, facts) ─── */}
      {hasContent && (
        <section id="contenu" className="scroll-mt-6 px-5 py-12 sm:px-10 md:py-20">
          <div className="mx-auto max-w-7xl">
            <ProductContents
              title={page.contents_title}
              productTitle={product.title}
              intro={intro}
              features={features}
              previews={previews}
            />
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
              <p className="hidden truncate font-display text-xl font-medium text-forest-black lg:block">
                {product.title}
              </p>
              {isFree ? (
                <FreePrice tone="light" size="sm" />
              ) : page.price !== null ? (
                <PriceBlock
                  price={page.price}
                  compare={page.compare_price}
                  currency={page.currency}
                  fixed={fixedPrices}
                  tone="light"
                  size="sm"
                />
              ) : (
                <span className="font-display text-xl font-medium text-forest-black lg:hidden">
                  {product.title}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onBuy("bar")}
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
        capture={isFree ? { ...capture, mode: "required" as const } : capture}
        busy={busy}
        submitError={submitError}
        delivery={delivery}
        onClose={() => {
          if (!busy) setDialogOpen(false);
        }}
        onSubmit={(values) => void onCaptureSubmit(values)}
        onSkip={() => void goToCheckout()}
      />
    </main>
  );
}
