import { motion, useReducedMotion } from "motion/react";
import { useI18n } from "@/i18n/context";

/**
 * tone="dark": for dark or transparent headers (light text). tone="light": for the light header
 * (dark text), so the toggle stays readable on pages like /legal.
 */
export function LanguageSwitcher({
  className = "",
  tone = "dark",
}: {
  className?: string;
  tone?: "dark" | "light";
}) {
  const light = tone === "light";
  const { locale, setLocale } = useI18n();
  const shouldReduce = useReducedMotion();

  return (
    <div
      role="group"
      aria-label="Language selection"
      className={`relative inline-flex items-center rounded-full border p-0.5 backdrop-blur-md transition-colors ${
        light ? "border-primary/25 bg-primary/5" : "border-primary-foreground/20 bg-primary-foreground/10"
      } ${className}`}
    >
      {/* Sliding pill — always present, positioned absolutely under the active button */}
      <motion.div
        className={`pointer-events-none absolute inset-y-0.5 rounded-full shadow-sm ${light ? "bg-primary" : "bg-mint"}`}
        animate={{
          left: locale === "fr" ? "2px" : "50%",
          right: locale === "fr" ? "50%" : "2px",
        }}
        transition={
          shouldReduce
            ? { duration: 0 }
            : { type: "spring", stiffness: 450, damping: 30 }
        }
      />
      {(["fr", "en"] as const).map((lang) => {
        const isActive = locale === lang;
        return (
          <button
            key={lang}
            type="button"
            onClick={() => setLocale(lang)}
            aria-pressed={isActive}
            className={`relative z-10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors duration-200 ${
              isActive
                ? light
                  ? "text-primary-foreground"
                  : "text-primary"
                : light
                  ? "text-foreground/70 hover:text-foreground"
                  : "text-primary-foreground/70 hover:text-primary-foreground"
            }`}
          >
            {lang.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}
