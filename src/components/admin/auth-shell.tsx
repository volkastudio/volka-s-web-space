import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

/** Input style shared by the sign-in and password-reset pages (16px: no zoom on iPhone). */
export const authFieldClass =
  "h-12 rounded-sm border-border bg-background text-base text-foreground placeholder:text-muted-foreground/70 focus-visible:border-gold-ink focus-visible:ring-gold/40";

/**
 * Frame of the back-office sign-in pages: a picture panel on large screens
 * (public/images/login-bg.webp), a slim dark header on phones, and the form on the right.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-svh bg-background text-foreground lg:grid-cols-2">
      <aside className="relative isolate flex flex-col justify-between overflow-hidden bg-forest-black px-5 py-6 text-paper sm:px-8 lg:min-h-svh lg:px-14 lg:py-12">
        <img
          src="/images/login-bg.webp"
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 -z-10 hidden size-full object-cover lg:block"
        />
        {/* Darkens the picture where the logo and the title sit, so the text stays readable */}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 hidden bg-[linear-gradient(to_bottom,rgba(7,10,9,0.75)_0%,rgba(7,10,9,0)_22%,rgba(7,10,9,0)_48%,rgba(7,10,9,0.92)_100%)] lg:block"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <a href="/" aria-label="Volka" className="inline-flex min-h-11 items-center">
            <img
              src="/volka-wordmark-light-cropped.png"
              alt="Volka"
              className="h-6 w-auto lg:h-7"
              decoding="async"
            />
          </a>
          <a
            href="/"
            className="inline-flex min-h-11 items-center gap-2 text-sm text-paper/80 transition-colors hover:text-paper"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Retour au site
          </a>
        </div>

        <div className="relative z-10 hidden max-w-xl lg:block">
          <h2 className="font-display text-6xl font-light leading-[1.02] tracking-tight text-balance xl:text-7xl">
            Le back office de Volka.
          </h2>
        </div>
      </aside>

      <main className="flex items-center justify-center px-5 py-12 sm:px-8 lg:py-16">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
