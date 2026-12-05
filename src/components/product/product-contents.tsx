import { Check, Download, Layers } from "lucide-react";
import { motion, useReducedMotion, type Variants } from "motion/react";
import * as React from "react";

import { PreviewGallery } from "@/components/product/preview-gallery";
import type { PageDetail } from "@/lib/sales/sales-config";

// Same idea as the bento grid in the reference component (stagger on a grid of mixed-size cards),
// written with the `motion` package the site already uses and with the site's own colours, so no
// new dependency and no shadcn Card are needed.

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.09, delayChildren: 0.05 } },
};
const itemVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 110, damping: 14 } },
};

function Cell({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <motion.div variants={itemVariants} className={className}>
      {children}
    </motion.div>
  );
}

const cardBase = "relative h-full overflow-hidden rounded-[1.5rem] p-6 md:p-7";

/** "+40" -> a number for the big figure; falls back to the count of included items. */
function bigFigure(downloads: string, itemCount: number): { value: string; label: string } | null {
  if (downloads.trim()) return { value: downloads.trim(), label: "téléchargements" };
  if (itemCount > 0) return { value: String(itemCount), label: itemCount === 1 ? "élément inclus" : "éléments inclus" };
  return null;
}

export function ProductContents({
  title,
  productTitle,
  intro,
  features,
  previews,
  details,
  downloads,
}: {
  title: string;
  productTitle: string;
  intro: string;
  features: string[];
  previews: string[];
  details: PageDetail[];
  downloads: string;
}) {
  const reduce = useReducedMotion();
  const hasList = features.length > 0 || intro.length > 0;
  const hasPreviews = previews.length > 0;
  const hasDetails = details.length > 0;
  const figure = bigFigure(downloads, features.length);

  // Layout (3 columns on a large screen):
  //   [ list (tall) ][ pages (wide, 2 rows)        ]
  //   [ figure      ][ details (wide)              ]
  // Cards that have no content are left out and the others take their space.
  const listSpan = hasPreviews ? "md:col-span-1 md:row-span-2" : "md:col-span-3";
  const previewSpan = hasList ? "md:col-span-2 md:row-span-2" : "md:col-span-3 md:row-span-2";
  const detailsSpan = figure ? "md:col-span-2" : "md:col-span-3";
  const figureSpan = hasDetails ? "md:col-span-1" : "md:col-span-3";

  return (
    <div>
      <h2 className="mx-auto max-w-2xl text-balance text-center font-display text-3xl font-light leading-[1.1] tracking-tight text-primary md:text-5xl">
        {title}
      </h2>

      <motion.div
        variants={containerVariants}
        initial={reduce ? "visible" : "hidden"}
        whileInView="visible"
        viewport={{ once: true, margin: "-60px" }}
        className="mt-10 grid grid-cols-1 gap-4 md:mt-14 md:grid-cols-3 md:gap-5 md:[grid-auto-flow:dense]"
      >
        {hasList && (
          <Cell className={listSpan}>
            <div className={`${cardBase} bg-primary text-paper`}>
              {intro && (
                <p className="whitespace-pre-line text-[0.95rem] leading-relaxed text-paper/80">{intro}</p>
              )}
              {features.length > 0 && (
                <ul className={`${intro ? "mt-6" : ""} grid gap-x-8 gap-y-3.5 ${hasPreviews ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
                  {features.map((item) => (
                    <li key={item} className="flex items-start gap-3 text-[0.95rem] leading-snug">
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-gold text-forest-black">
                        <Check className="size-3" aria-hidden="true" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Cell>
        )}

        {hasPreviews && (
          <Cell className={previewSpan}>
            <div
              className={`${cardBase} flex min-h-[22rem] flex-col bg-ivory p-0 md:p-0`}
              style={{
                backgroundImage:
                  "radial-gradient(circle at 1px 1px, rgba(18,56,45,0.14) 1px, transparent 0)",
                backgroundSize: "18px 18px",
              }}
            >
              <div className="flex items-start justify-between gap-4 p-6 pb-0 md:p-7 md:pb-0">
                <div>
                  <h3 className="font-display text-2xl font-medium leading-tight text-primary">
                    Un aperçu de l'intérieur
                  </h3>
                  <p className="mt-1 text-sm text-forest-black/60">Touchez une page pour l'agrandir.</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-medium text-paper">
                  <Layers className="size-3.5" aria-hidden="true" />
                  {previews.length} {previews.length > 1 ? "pages" : "page"}
                </span>
              </div>
              <div className="relative min-h-[17rem] flex-1">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-6 bottom-6 top-8 rounded-[1.25rem] bg-gradient-to-b from-primary/0 via-primary/5 to-primary/15"
                />
                <div className="absolute inset-0">
                  <PreviewGallery images={previews} title={productTitle} variant="fan" />
                </div>
              </div>
            </div>
          </Cell>
        )}

        {figure && (
          <Cell className={figureSpan}>
            <div className={`${cardBase} flex min-h-[11rem] flex-col items-center justify-center bg-ochre text-forest-black`}>
              <span
                aria-hidden="true"
                className="absolute inset-0 opacity-25"
                style={{
                  backgroundImage: "radial-gradient(rgba(10,35,25,0.9) 1px, transparent 1px)",
                  backgroundSize: "16px 16px",
                }}
              />
              <p className="relative font-display text-7xl font-light leading-none md:text-8xl">{figure.value}</p>
              <p className="relative mt-3 inline-flex items-center gap-1.5 text-sm font-medium">
                {downloads.trim() && <Download className="size-4" aria-hidden="true" />}
                {figure.label}
              </p>
            </div>
          </Cell>
        )}

        {hasDetails && (
          <Cell className={detailsSpan}>
            <div className={`${cardBase} bg-ivory`}>
              <h3 className="font-display text-2xl font-medium leading-tight text-primary">En bref</h3>
              <dl className="mt-4 grid gap-x-10 sm:grid-cols-2">
                {details.map((detail) => (
                  <div
                    key={detail.label}
                    className="flex items-baseline justify-between gap-4 border-b border-primary/10 py-2.5 text-sm"
                  >
                    <dt className="text-forest-black/60">{detail.label}</dt>
                    <dd className="text-right font-medium text-forest-black">{detail.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </Cell>
        )}
      </motion.div>
    </div>
  );
}
