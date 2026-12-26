import { Link } from "@tanstack/react-router";
import { ArrowUpRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";

import { LanguageSwitcher } from "@/components/language-switcher";
import { TealBackground } from "@/components/teal-background";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/context";

/**
 * SiteHeader variants:
 * - `dark`    — opaque dark background (primary colour). Used on interior pages.
 * - `light`   — opaque light background. Used on light-background pages.
 * - `overlay` — absolutely positioned, transparent with frosted glass nav items. Floats over the hero image.
 *               The parent section must be `relative`.
 */
export function SiteHeader({ variant = "dark" }: { variant?: "dark" | "light" | "overlay" }) {
  const [menuOpen, setMenuOpen] = useState(false);
  // The mobile menu is drawn in <body> (portal). Pages place this header inside sections that are
  // `relative isolate`; a `fixed z-50` menu left in there is only stacked within that section, so
  // the content that follows (search box, tabs, images) paints on top of it.
  const [portalReady, setPortalReady] = useState(false);
  useEffect(() => setPortalReady(true), []);
  const { t } = useI18n();
  const close = () => setMenuOpen(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileNavRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  // Close on Escape, lock body scroll, trap focus inside dialog, and restore trigger focus on close
  useEffect(() => {
    if (!menuOpen) {
      document.body.style.overflow = "";
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        menuButtonRef.current?.focus();
      }
      return;
    }
    wasOpenRef.current = true;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      const container = mobileNavRef.current;
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      focusables[0]?.focus();
    }, 50);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        return;
      }
      if (e.key === "Tab") {
        const container = mobileNavRef.current;
        if (!container) return;
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  const isOverlay = variant === "overlay";
  const isDark = variant === "dark" || variant === "overlay";

  const wrapperClass = [
    isOverlay ? "absolute inset-x-0 top-0" : "relative",
    "z-30 transition-all duration-300",
    isOverlay
      ? "border-b border-primary-foreground/10 bg-primary/20 backdrop-blur-md"
      : isDark
        ? "border-b border-primary-foreground/15 bg-primary/95 backdrop-blur-xl"
        : "border-b border-border/80 bg-background/90 backdrop-blur-xl",
    isDark ? "text-primary-foreground" : "text-foreground",
  ]
    .filter(Boolean)
    .join(" ");

  const navItems = [
    { label: t.nav.cases, to: "/cases" as const, hash: undefined },
    { label: t.nav.journal, to: "/journal" as const, hash: undefined },
    { label: t.nav.services, to: "/" as const, hash: "services" },
    { label: t.nav.offres, to: "/" as const, hash: "offers" },
    { label: t.nav.studio, to: "/" as const, hash: "about" },
  ];

  return (
    <>
      <header className={wrapperClass}>
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 md:px-10 md:py-5 lg:px-14">
          {/* Logo — Full 'volka studio' wordmark on desktop, larger 'V' icon on mobile */}
          <Link
            to="/"
            className="flex items-center"
            aria-label="Volka Studio home"
          >
            {/* Desktop: Complete 'volka studio' wordmark */}
            <img
              src={isDark ? "/volka-wordmark-light.png" : "/volka-wordmark-dark.png"}
              alt="Volka Studio"
              width={200}
              height={36}
              // Lazy: the browser then loads only the variant that is displayed, and the framework
              // does not add a preload for it (the header logo is small and never the LCP image).
              loading="lazy"
              decoding="async"
              className="hidden sm:block h-8 md:h-9 w-auto object-contain transition-opacity hover:opacity-90"
            />
            {/* Mobile: Larger 'V' monogram icon */}
            <img
              src={isDark ? "/volka-icon-light.png" : "/volka-icon-dark.png"}
              alt="Volka"
              width={36}
              height={36}
              loading="lazy"
              decoding="async"
              className="block sm:hidden size-9 object-contain transition-opacity hover:opacity-90"
            />
          </Link>

          {/* Desktop nav */}
          <nav
            className="hidden items-center gap-4 lg:gap-7 text-xs font-medium uppercase tracking-[0.14em] md:flex"
            aria-label="Main navigation"
          >
            {navItems.map((item) => (
              <Link
                key={item.label}
                className="whitespace-nowrap transition-colors hover:text-gold"
                to={item.to}
                {...(item.hash ? { hash: item.hash } : {})}
              >
                {item.label}
              </Link>
            ))}

            {/* Liquid Glass Language Switcher (follows the header: light text on dark, dark text on light) */}
            <LanguageSwitcher tone={isDark ? "dark" : "light"} />

            <Button asChild variant="volka" size="volka" className="shrink-0 whitespace-nowrap normal-case tracking-normal shadow-sm">
              <Link to="/start">
                {t.nav.start} <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          </nav>

          {/* Mobile: lang switcher + hamburger */}
          <div className="flex items-center gap-3 md:hidden">
            <LanguageSwitcher tone={isDark ? "dark" : "light"} />
            <button
              ref={menuButtonRef}
              type="button"
              aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
              className={[
                "relative flex size-10 flex-col items-center justify-center gap-[5px] transition-colors",
                isDark
                  ? "text-primary-foreground hover:text-gold"
                  : "text-foreground hover:text-primary",
              ].join(" ")}
            >
              {/* Animated hamburger → X */}
              <motion.span
                animate={menuOpen ? { rotate: 45, y: 6 } : { rotate: 0, y: 0 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="block h-px w-5 bg-current origin-center"
              />
              <motion.span
                animate={menuOpen ? { opacity: 0, scaleX: 0 } : { opacity: 1, scaleX: 1 }}
                transition={{ duration: 0.2 }}
                className="block h-px w-5 bg-current"
              />
              <motion.span
                animate={menuOpen ? { rotate: -45, y: -6 } : { rotate: 0, y: 0 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="block h-px w-5 bg-current origin-center"
              />
            </button>
          </div>
        </div>
      </header>

      {/* ─── Full-screen mobile menu overlay ─── */}
      {portalReady &&
        createPortal(
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            ref={mobileNavRef}
            id="mobile-nav"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="fixed inset-0 z-50 flex flex-col overflow-hidden md:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            {/* Calm near-black with a faint teal glow, same as the forms */}
            <div aria-hidden="true" className="absolute inset-0 bg-[#070a09]" />
            <TealBackground variant="quiet" />

            {/* Header bar inside menu */}
            <div className="relative z-10 flex items-center justify-between px-6 py-4 border-b border-primary-foreground/10">
              <Link
                to="/"
                onClick={close}
                className="flex items-center"
                aria-label="Volka home"
              >
                <img
                  src="/volka-icon-light.png"
                  alt="Volka"
                  width={36}
                  height={36}
                  className="size-9 object-contain"
                />
              </Link>
              <button
                type="button"
                onClick={close}
                aria-label="Fermer le menu"
                className="flex size-10 items-center justify-center text-primary-foreground/70 transition-colors hover:text-gold"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Nav links — staggered slide in */}
            <nav className="relative z-10 flex flex-1 flex-col justify-center px-8">
              {navItems.map((item, i) => (
                <motion.div
                  key={item.label}
                  initial={{ opacity: 0, x: -32 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{
                    duration: 0.45,
                    delay: 0.08 + i * 0.07,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <Link
                    to={item.to}
                    {...(item.hash ? { hash: item.hash } : {})}
                    onClick={close}
                    className="group flex items-baseline justify-between border-b border-primary-foreground/10 py-5"
                  >
                    <span className="font-display text-5xl font-medium text-primary-foreground transition-colors group-hover:text-gold">
                      {item.label}
                    </span>
                    <ArrowUpRight className="size-5 text-primary-foreground/30 transition-all group-hover:text-gold group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </Link>
                </motion.div>
              ))}

              {/* CTA link */}
              <motion.div
                initial={{ opacity: 0, x: -32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{
                  duration: 0.45,
                  delay: 0.08 + navItems.length * 0.07,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="mt-10"
              >
                <Link
                  to="/start"
                  onClick={close}
                  className="inline-flex h-14 items-center gap-3 rounded-sm bg-ochre px-8 text-sm font-semibold text-forest-black transition-colors hover:bg-ochre/90"
                >
                  {t.nav.start} <ArrowUpRight className="size-4" />
                </Link>
              </motion.div>
            </nav>

            {/* Footer row */}
            <motion.div
              className="relative z-10 flex items-center justify-between px-8 py-6 border-t border-primary-foreground/10"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, delay: 0.35 }}
            >
              <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary-foreground/40">
                {t.journal.studioLine}
              </p>
              <LanguageSwitcher />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
