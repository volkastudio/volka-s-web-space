import * as React from "react";

import {
  paymentMethodSrc,
  paymentMethodsFor,
  type PaymentMethod,
} from "@/lib/sales/payment-methods";
import { useVisitorCountry } from "@/lib/sales/visitor-country";

// How many times the row is repeated in the moving banner. The row slides by exactly one copy, so the
// loop has no jump.
const COPIES = 4;
// Seconds the banner takes to move past one method (about 30 px per second).
const SECONDS_PER_METHOD = 2.2;
// A very short row does not need to move.
const CAROUSEL_FROM = 5;

// Plain CSS animation (no script needed, so it also runs before hydration). It slides by exactly one
// copy of the row, so the loop has no jump. It pauses while the visitor hovers, touches or focuses it.
// It is a slow strip of logos, so it keeps moving even when the system asks for reduced motion.
const MARQUEE_CSS = `
@keyframes volka-pay-marquee { from { transform: translate3d(0,0,0); } to { transform: translate3d(-25%,0,0); } }
.volka-pay-track { animation: volka-pay-marquee var(--volka-pay-duration, 40s) linear infinite; will-change: transform; }
.volka-pay-wrap:hover .volka-pay-track,
.volka-pay-wrap:active .volka-pay-track,
.volka-pay-wrap:focus-within .volka-pay-track { animation-play-state: paused; }
`;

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
  const country = useVisitorCountry();
  const [missing, setMissing] = React.useState<ReadonlySet<string>>(new Set());

  const onMissing = React.useCallback((id: string) => {
    setMissing((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);

  const methods = paymentMethodsFor(country).filter((m) => !missing.has(m.id));
  if (methods.length === 0) return null;

  const moving = methods.length >= CAROUSEL_FROM;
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
          className="volka-pay-wrap relative overflow-hidden [-webkit-mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)] [mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)]"
        >
          <style>{MARQUEE_CSS}</style>
          <ul
            key={listKey}
            className="volka-pay-track flex w-max gap-2.5 pr-2.5"
            style={{ "--volka-pay-duration": `${methods.length * SECONDS_PER_METHOD}s` } as React.CSSProperties}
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
          </ul>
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
