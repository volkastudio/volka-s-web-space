import { motion, useReducedMotion } from "motion/react";
import * as React from "react";

import {
  paymentMethodSrc,
  paymentMethodsFor,
  type PaymentMethod,
} from "@/lib/sales/payment-methods";

// How many times the row is repeated in the moving banner. The row slides by exactly one copy, so the
// loop has no jump.
const COPIES = 4;
// Seconds the banner takes to move past one method (about 30 px per second).
const SECONDS_PER_METHOD = 2.2;
// A short row does not need to move.
const CAROUSEL_FROM = 7;

// The visitor's country, asked once per page load from /api/c (nothing is stored).
let countryRequest: Promise<string | null> | null = null;
function requestCountry(): Promise<string | null> {
  countryRequest ??= fetch("/api/c", { cache: "no-store" })
    .then((res) => (res.ok ? (res.json() as Promise<{ country?: unknown }>) : { country: null }))
    .then((json) => (typeof json.country === "string" ? json.country : null))
    .catch(() => null);
  return countryRequest;
}

function useVisitorCountry(): string | null {
  const [country, setCountry] = React.useState<string | null>(null);
  React.useEffect(() => {
    let alive = true;
    void requestCountry().then((value) => {
      if (alive) setCountry(value);
    });
    return () => {
      alive = false;
    };
  }, []);
  return country;
}

function Chip({
  method,
  decorative,
  onMissing,
}: {
  method: PaymentMethod;
  decorative: boolean;
  onMissing: (id: string) => void;
}) {
  return (
    <li className="shrink-0" aria-hidden={decorative || undefined}>
      <span className="flex h-11 items-center rounded-md border border-primary/10 bg-white px-3">
        <img
          src={paymentMethodSrc(method.id)}
          alt={decorative ? "" : method.label}
          title={decorative ? undefined : method.label}
          loading="lazy"
          decoding="async"
          // A method whose picture is not in the folder yet (Apple Pay, Google Pay) simply does not show.
          onError={() => onMissing(method.id)}
          className="h-6 w-auto max-w-24 object-contain"
        />
      </span>
    </li>
  );
}

/**
 * Small banner of the payment methods. Shows the ones that exist in the visitor's country; while the
 * country is unknown (or when the list knows nothing about it) it shows all of them. A long row moves
 * like a carousel, a short one stays still.
 */
export function PaymentMethodsBanner({ className = "" }: { className?: string }) {
  const reduce = useReducedMotion();
  const country = useVisitorCountry();
  const [missing, setMissing] = React.useState<ReadonlySet<string>>(new Set());

  const onMissing = React.useCallback((id: string) => {
    setMissing((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);

  const methods = paymentMethodsFor(country).filter((m) => !missing.has(m.id));
  if (methods.length === 0) return null;

  const moving = methods.length >= CAROUSEL_FROM && !reduce;
  const listKey = methods.map((m) => m.id).join(",");

  return (
    <div className={className}>
      <p className="mb-2 text-center text-[11px] font-medium text-muted-foreground">
        Moyens de paiement acceptés
      </p>
      {moving ? (
        <div
          role="group"
          aria-label="Moyens de paiement acceptés"
          className="relative overflow-hidden [-webkit-mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)] [mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)]"
        >
          <motion.ul
            key={listKey}
            className="flex w-max gap-2.5 pr-2.5"
            animate={{ x: ["0%", `-${100 / COPIES}%`] }}
            transition={{
              duration: methods.length * SECONDS_PER_METHOD,
              ease: "linear",
              repeat: Infinity,
            }}
          >
            {Array.from({ length: COPIES }).flatMap((_, copy) =>
              methods.map((method) => (
                <Chip
                  key={`${copy}-${method.id}`}
                  method={method}
                  decorative={copy > 0}
                  onMissing={onMissing}
                />
              )),
            )}
          </motion.ul>
        </div>
      ) : (
        <ul className="flex flex-wrap justify-center gap-2.5" aria-label="Moyens de paiement acceptés">
          {methods.map((method) => (
            <Chip key={method.id} method={method} decorative={false} onMissing={onMissing} />
          ))}
        </ul>
      )}
    </div>
  );
}
