import { Check, Layers } from "lucide-react";
import { motion, useReducedMotion, type Variants } from "motion/react";
import * as React from "react";

import { PreviewGallery } from "@/components/product/preview-gallery";

// Bento-style grid (stagger on cards of different sizes) written with the `motion` package the site
// already uses and with the site's own colours: no new dependency.

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.1, delayChildren: 0.05 } },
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

export function ProductContents({
  title,
  productTitle,
  intro,
  features,
  previews,
}: {
  title: string;
  productTitle: string;
  intro: string;
  features: string[];
  previews: string[];
}) {
  const reduce = useReducedMotion();
  const hasList = features.length > 0 || intro.length > 0;
  const hasPreviews = previews.length > 0;

  // Two cards side by side on a large screen: the list (1/3) and the pages (2/3).
  // With only one of them, it takes the full width.
  const listSpan = hasPreviews ? "md:col-span-1" : "md:col-span-3";
  const previewSpan = hasList ? "md:col-span-2" : "md:col-span-3";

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
        className="mt-10 grid grid-cols-1 gap-4 md:mt-14 md:grid-cols-3 md:gap-5"
      >
        {hasList && (
          <Cell className={listSpan}>
            <div className="relative h-full overflow-hidden rounded-[1.5rem] bg-primary p-6 text-paper md:p-8">
              {intro && (
                <p className="whitespace-pre-line text-[0.95rem] leading-relaxed text-paper/80">{intro}</p>
              )}
              {features.length > 0 && (
                <ul
                  className={`${intro ? "mt-6" : ""} grid gap-x-8 gap-y-3.5 ${
                    hasPreviews ? "" : "sm:grid-cols-2 lg:grid-cols-3"
                  }`}
                >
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
              className="relative flex h-full min-h-[24rem] flex-col overflow-hidden rounded-[1.5rem] bg-ivory"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 1px 1px, rgba(18,56,45,0.14) 1px, transparent 0)",
                backgroundSize: "18px 18px",
              }}
            >
              <div className="flex items-start justify-between gap-4 p-6 pb-0 md:p-8 md:pb-0">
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
                  className="absolute inset-x-6 bottom-6 top-8 rounded-[1.25rem] bg-linear-to-b from-primary/0 via-primary/5 to-primary/15"
                />
                <div className="absolute inset-0">
                  <PreviewGallery images={previews} title={productTitle} variant="fan" />
                </div>
              </div>
            </div>
          </Cell>
        )}
      </motion.div>
    </div>
  );
}
