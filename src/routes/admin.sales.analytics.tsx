import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Loader2, Info } from "lucide-react";

import { getAdminProducts } from "@/lib/sales/sales.functions";
import { getProductAnalytics } from "@/lib/sales/product-analytics.functions";
import type { ProductAnalytics, ProductAnalyticsRow } from "@/lib/sales/product-analytics.types";

export const Route = createFileRoute("/admin/sales/analytics")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Statistiques des pages produit — Volka Admin" },
    ],
  }),
  loader: async () => {
    const products = (await getAdminProducts()) as unknown as { slug: string; title: string }[];
    return products.map((p) => ({ slug: p.slug, title: p.title }));
  },
  component: AdminProductAnalyticsPage,
});

const PERIODS = [7, 14, 30] as const;

const DEVICE_LABELS: Record<string, string> = {
  mobile: "Téléphone",
  tablet: "Tablette",
  desktop: "Ordinateur",
  unknown: "Inconnu",
};
const STYLE_LABELS: Record<string, string> = { card: "Carte (fond vert)", photo: "Photo (pleine largeur)" };
const BUTTON_LABELS: Record<string, string> = {
  hero: "Bouton du haut de page",
  bar: "Barre d'achat fixe",
};

function percent(part: number, whole: number): string {
  if (whole <= 0) return "—";
  const value = (part / whole) * 100;
  return `${value >= 10 ? Math.round(value) : value.toFixed(1)} %`;
}

function money(revenue: Record<string, number>): string {
  const entries = Object.entries(revenue);
  if (entries.length === 0) return "";
  return entries
    .map(([currency, amount]) => {
      try {
        return new Intl.NumberFormat("fr-FR", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
      } catch {
        return `${Math.round(amount)} ${currency}`;
      }
    })
    .join(" + ");
}

function Card({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-pine/10 bg-warm-ivory p-3.5 sm:p-4">
      <p className="text-[10px] font-medium uppercase leading-snug tracking-wider text-forest-black/50 sm:text-[11px]">
        {label}
      </p>
      <p className="mt-1 font-display text-2xl font-light text-forest-black sm:text-3xl">{value}</p>
      {hint && <p className="mt-1 text-[11px] leading-snug text-forest-black/55">{hint}</p>}
    </div>
  );
}

function Funnel({ data }: { data: ProductAnalytics }) {
  const t = data.totals;
  const steps = [
    { label: "Visiteurs", count: t.visitors },
    { label: "Engagés (30 % de la page ou 20 s)", count: t.engaged },
    { label: "Ont cliqué sur acheter", count: t.cta_visitors },
    { label: "Paiement ouvert", count: t.outbound_visitors },
    { label: "Achats enregistrés", count: data.purchases.count },
  ];
  const first = steps[0]?.count ?? 0;
  return (
    <ol className="space-y-3">
      {steps.map((step, i) => {
        const previous = i > 0 ? (steps[i - 1]?.count ?? 0) : 0;
        const width = first > 0 ? Math.max(2, Math.min(100, (step.count / first) * 100)) : 0;
        return (
          <li key={step.label}>
            <div className="mb-1 flex flex-col gap-0.5 text-xs sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
              <span className="font-medium text-forest-black">{step.label}</span>
              <span className="font-mono text-forest-black/70">
                {step.count}
                {i > 0 && (
                  <span className="ml-2 font-sans text-forest-black/45">
                    {percent(step.count, previous)} de l'étape avant
                  </span>
                )}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-sm bg-pine/10">
              <div className="h-full bg-pine" style={{ width: `${width}%` }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function DailyChart({ data }: { data: ProductAnalytics }) {
  // Fill the days without any event with zeros so the chart has no gaps.
  const byDay = new Map(data.by_day.map((d) => [d.day, d]));
  const points: { day: string; views: number; cta: number }[] = [];
  for (let i = data.days - 1; i >= 0; i--) {
    const day = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    const row = byDay.get(day);
    points.push({ day, views: row?.views ?? 0, cta: row?.cta_clicks ?? 0 });
  }
  const max = Math.max(1, ...points.map((p) => p.views));
  const width = 600;
  const height = 150;
  const step = width / points.length;
  const barWidth = Math.max(2, step * 0.62);
  const y = (value: number) => height - (value / max) * (height - 12) - 2;
  const line = points.map((p, i) => `${(i * step + step / 2).toFixed(1)},${y(p.cta).toFixed(1)}`).join(" ");
  const totalViews = points.reduce((sum, p) => sum + p.views, 0);
  const totalClicks = points.reduce((sum, p) => sum + p.cta, 0);

  return (
    <figure>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-36 w-full sm:h-auto"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Visites et clics sur acheter par jour, ${data.days} derniers jours`}
      >
        {points.map((p, i) => (
          <rect
            key={p.day}
            x={i * step + (step - barWidth) / 2}
            y={y(p.views)}
            width={barWidth}
            height={Math.max(0, height - y(p.views) - 2)}
            className="fill-pine/35"
          >
            <title>{`${p.day} : ${p.views} visites, ${p.cta} clics`}</title>
          </rect>
        ))}
        <polyline
          points={line}
          fill="none"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          className="stroke-terracotta"
        />
      </svg>
      {/* Dates as real HTML text so they stay readable on a phone (SVG text shrinks with the chart). */}
      <div className="mt-1 flex justify-between text-[11px] tabular-nums text-forest-black/55">
        <span>{points[0]?.day.slice(5)}</span>
        <span>{points[points.length - 1]?.day.slice(5)}</span>
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-forest-black/60">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-2.5 bg-pine/35" /> {totalViews} visites
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3 bg-terracotta" /> {totalClicks} clics sur acheter
        </span>
      </figcaption>
    </figure>
  );
}

function BreakdownTable({
  title,
  hint,
  rows,
  label,
  clicksOnly = false,
}: {
  title: string;
  hint?: string;
  rows: ProductAnalyticsRow[];
  label?: (key: string) => string;
  clicksOnly?: boolean;
}) {
  if (rows.length === 0) return null;
  return (
    <section className="rounded-lg border border-pine/10 bg-warm-ivory p-4">
      <h3 className="text-sm font-semibold text-forest-black">{title}</h3>
      {hint && <p className="mt-0.5 text-[11px] text-forest-black/55">{hint}</p>}
      {/* Phones: one line per row with its figures underneath */}
      <ul className="mt-3 divide-y divide-pine/10 md:hidden">
        {rows.map((row) => (
          <li key={row.key} className="py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-sm font-medium text-forest-black">
                {label ? label(row.key) : row.key}
              </span>
              {!clicksOnly && (
                <span className="shrink-0 font-mono text-xs font-semibold text-forest-black">
                  {percent(row.cta_clicks, row.views)}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-forest-black/60">
              {clicksOnly
                ? `${row.cta_clicks} clics`
                : `${row.views} visites · ${row.visitors} visiteurs · ${row.cta_clicks} clics · ${row.outbound} paiements`}
            </p>
          </li>
        ))}
      </ul>
      <div className="mt-3 hidden overflow-x-auto md:block">
        <table className="w-full text-left text-xs">
          <thead className="text-[11px] uppercase tracking-wider text-forest-black/50">
            <tr>
              <th className="py-1.5 pr-3 font-medium"> </th>
              {!clicksOnly && <th className="px-2 py-1.5 text-right font-medium">Visites</th>}
              {!clicksOnly && <th className="px-2 py-1.5 text-right font-medium">Visiteurs</th>}
              <th className="px-2 py-1.5 text-right font-medium">Clics achat</th>
              {!clicksOnly && <th className="px-2 py-1.5 text-right font-medium">Paiement</th>}
              {!clicksOnly && <th className="py-1.5 pl-2 text-right font-medium">Taux de clic</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-pine/10">
            {rows.map((row) => (
              <tr key={row.key}>
                <td className="max-w-[12rem] truncate py-2 pr-3 font-medium text-forest-black">
                  {label ? label(row.key) : row.key}
                </td>
                {!clicksOnly && <td className="px-2 py-2 text-right font-mono">{row.views}</td>}
                {!clicksOnly && <td className="px-2 py-2 text-right font-mono">{row.visitors}</td>}
                <td className="px-2 py-2 text-right font-mono">{row.cta_clicks}</td>
                {!clicksOnly && <td className="px-2 py-2 text-right font-mono">{row.outbound}</td>}
                {!clicksOnly && (
                  <td className="py-2 pl-2 text-right font-mono font-semibold text-forest-black">
                    {percent(row.cta_clicks, row.views)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AdminProductAnalyticsPage() {
  const products = Route.useLoaderData() as { slug: string; title: string }[];
  const [days, setDays] = React.useState<(typeof PERIODS)[number]>(30);
  const [slug, setSlug] = React.useState("");
  const [data, setData] = React.useState<ProductAnalytics | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getProductAnalytics({ data: { days, ...(slug ? { slug } : {}) } })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Les statistiques n'ont pas pu être chargées.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [days, slug]);

  const titleOf = (key: string) => products.find((p) => p.slug === key)?.title ?? key;
  const t = data?.totals;
  const styleRows = data?.style ?? [];
  const smallSample = styleRows.length > 1 && styleRows.some((r) => r.views < 100);

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 md:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/admin/sales/"
            className="mb-2 inline-flex items-center gap-1 text-xs text-forest-black/60 hover:text-forest-black"
          >
            <ArrowLeft className="size-3.5" /> Retour aux pages produit
          </Link>
          <h1 className="font-display text-2xl font-light text-forest-black sm:text-3xl">
            Statistiques des pages produit
          </h1>
          <p className="mt-0.5 text-xs text-forest-black/65 sm:text-sm">
            Du premier regard à l'ouverture du paiement, par source, appareil et style de page.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <select
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            aria-label="Produit"
            className="h-11 w-full rounded-md border border-pine/20 bg-warm-ivory px-3 text-sm text-forest-black sm:h-9 sm:w-auto"
          >
            <option value="">Tous les produits</option>
            {products.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.title}
              </option>
            ))}
          </select>
          <div className="flex w-full overflow-hidden rounded-md border border-pine/20 sm:inline-flex sm:w-auto" role="group" aria-label="Période">
            {PERIODS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setDays(value)}
                aria-pressed={days === value}
                className={`min-h-11 flex-1 px-3 py-2 text-xs font-medium sm:min-h-0 sm:flex-none ${
                  days === value ? "bg-pine text-paper" : "bg-warm-ivory text-forest-black/70 hover:bg-pine/10"
                }`}
              >
                {value} jours
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-terracotta/40 bg-terracotta/10 p-3 text-xs text-forest-black/80">
          {error}
        </div>
      )}

      {loading && !data && (
        <div className="flex items-center gap-2 text-sm text-forest-black/60">
          <Loader2 className="size-4 animate-spin" /> Chargement…
        </div>
      )}

      {data && t && (
        <div className={loading ? "space-y-6 opacity-60 transition-opacity" : "space-y-6 transition-opacity"}>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
            <Card label="Visiteurs" value={String(t.visitors)} hint={`${t.views} visites`} />
            <Card label="Engagés" value={percent(t.engaged, t.visitors)} hint="ont lu ou scrollé" />
            <Card label="Clic sur acheter" value={percent(t.cta_visitors, t.visitors)} hint={`${t.cta_visitors} visiteurs`} />
            <Card label="Paiement ouvert" value={percent(t.outbound_visitors, t.visitors)} hint={`${t.outbound_visitors} visiteurs`} />
            <Card label="Emails laissés" value={String(t.leads)} hint="étape email" />
            <Card
              label="Achats enregistrés"
              value={String(data.purchases.count)}
              hint={money(data.purchases.revenue) || "voir la note en bas"}
            />
          </div>

          {t.views === 0 && (
            <div className="flex items-start gap-2 rounded-md border border-ochre/40 bg-ochre/10 p-3 text-xs text-forest-black/80">
              <Info className="mt-0.5 size-4 shrink-0 text-ochre" />
              <p>
                Aucune visite enregistrée sur cette période. Vos propres visites ne sont pas comptées si vous avez
                activé « Ne pas compter mes visites » dans Statistiques du site, et les navigateurs avec « Do Not Track »
                sont ignorés.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="min-w-0 rounded-lg border border-pine/10 bg-warm-ivory p-4">
              <h2 className="mb-3 text-sm font-semibold text-forest-black">Parcours des visiteurs</h2>
              <Funnel data={data} />
            </section>
            <section className="rounded-lg border border-pine/10 bg-warm-ivory p-4">
              <h2 className="mb-3 text-sm font-semibold text-forest-black">Par jour</h2>
              <DailyChart data={data} />
            </section>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <BreakdownTable
              title="D'où viennent les visiteurs"
              hint="Le tag « ?src= » de vos liens (Lien tagué) ou le site d'origine."
              rows={data.source}
              label={(key) => (key === "direct" ? "Direct" : key)}
            />
            <BreakdownTable title="Campagnes (utm_campaign)" rows={data.campaign} />
            <BreakdownTable
              title="Appareils"
              rows={data.device}
              label={(key) => DEVICE_LABELS[key] ?? key}
            />
            <BreakdownTable title="Pays" rows={data.country} />
            <BreakdownTable
              title="Style de page"
              hint={
                smallSample
                  ? "Moins de 100 visites sur un des styles : trop tôt pour conclure."
                  : "Comparez le taux de clic de chaque style, à prix et trafic égaux."
              }
              rows={data.style}
              label={(key) => STYLE_LABELS[key] ?? key}
            />
            <BreakdownTable
              title="Quel bouton est utilisé"
              hint="Beaucoup de clics sur la barre fixe : le bouton du haut est trop bas ou pas assez visible."
              rows={data.button}
              clicksOnly
              label={(key) => BUTTON_LABELS[key] ?? key}
            />
            {!slug && <BreakdownTable title="Par produit" rows={data.product} label={titleOf} />}
          </div>

          <section className="rounded-lg border border-pine/10 bg-soft-paper/60 p-4 text-xs leading-relaxed text-forest-black/70">
            <h2 className="mb-2 text-sm font-semibold text-forest-black">Comment lire ces chiffres</h2>
            <ul className="list-disc space-y-1 pl-4">
              <li>
                Mesure maison, sans cookie et anonyme. Un visiteur qui revient un autre jour est compté de nouveau. Les
                données brutes sont gardées 30 jours.
              </li>
              <li>
                « Paiement ouvert » veut dire que le visiteur a été envoyé vers Chariow. Les achats réels se voient dans
                Chariow et, pour les publicités, dans Meta (événement Purchase configuré dans Chariow).
              </li>
              <li>
                « Achats enregistrés » ne compte que les acheteurs ajoutés dans Acheteurs (à la main ou par CSV). Importez
                l'export Chariow pour que cette étape soit complète.
              </li>
              <li>
                Vos visites et celles des navigateurs avec « Do Not Track » ne sont pas comptées. Les robots sont filtrés.
              </li>
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
