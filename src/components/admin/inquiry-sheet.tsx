import * as React from "react";
import { Link } from "@tanstack/react-router";
import { ExternalLink, Mail, MessageSquare, Phone, X } from "lucide-react";
import { InquiryCrmPanel } from "@/components/admin/inquiry-crm-panel";
import {
  STATUS_META,
  asStatus,
  inquiryLocation,
  leadPriority,
  offerLabel,
  relTime,
  sourceLabel,
  type InquiryRow,
} from "@/lib/admin/crm";

interface Props {
  inquiry: InquiryRow | null;
  onClose: () => void;
  onUpdated: (row: InquiryRow) => void;
}

/** Quick view of one prospect, slid in from the right so the board stays in place. */
export function InquirySheet({ inquiry, onClose, onUpdated }: Props) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const open = inquiry !== null;

  React.useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, onClose]);

  if (!inquiry) return null;

  const status = asStatus(inquiry.status);
  const priority = leadPriority(inquiry);
  const cleanPhone = inquiry.phone?.replace(/[^0-9+]/g, "") ?? "";
  const mailto = `mailto:${inquiry.email}?subject=${encodeURIComponent(
    `Volka Studio — Suite à votre brief (${offerLabel(inquiry.offer)})`,
  )}`;
  const whatsapp = cleanPhone
    ? `https://wa.me/${cleanPhone.replace(/^\+/, "")}?text=${encodeURIComponent(
        `Bonjour ${inquiry.name}, nous avons bien reçu votre brief pour Volka Studio.`,
      )}`
    : null;

  const contactBtn =
    "inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-sm border border-border bg-card px-3 text-xs font-medium transition-colors hover:border-gold hover:text-gold-ink";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Prospect ${inquiry.name}`}
    >
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="relative flex h-dvh w-full max-w-lg flex-col bg-background shadow-2xl outline-none animate-in slide-in-from-right duration-200"
      >
        <header className="shrink-0 border-b border-border p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate font-display text-2xl font-medium">{inquiry.name}</h2>
              {inquiry.company && (
                <p className="truncate text-sm text-muted-foreground">{inquiry.company}</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${STATUS_META[status].badge}`}
                >
                  {STATUS_META[status].label}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${priority.className}`}
                  title="Estimé d'après le budget, l'offre et le délai"
                >
                  {priority.label}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Reçu {relTime(inquiry.created_at)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="flex size-11 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain p-5">
          <div className="flex flex-wrap gap-2">
            <a href={mailto} className={contactBtn}>
              <Mail className="size-3.5" aria-hidden="true" />
              Email
            </a>
            {whatsapp && (
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={contactBtn}>
                <MessageSquare className="size-3.5" aria-hidden="true" />
                WhatsApp
              </a>
            )}
            {inquiry.phone && (
              <a href={`tel:${inquiry.phone}`} className={contactBtn}>
                <Phone className="size-3.5" aria-hidden="true" />
                Appeler
              </a>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Offre</dt>
              <dd className="mt-0.5 font-medium">{offerLabel(inquiry.offer)}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Budget</dt>
              <dd className="mt-0.5 font-medium">{inquiry.budget_range}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Délai</dt>
              <dd className="mt-0.5">{inquiry.timeline}</dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Localisation</dt>
              <dd className="mt-0.5">{inquiryLocation(inquiry) ?? "—"}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Venu de</dt>
              <dd className="mt-0.5">{sourceLabel(inquiry)}</dd>
            </div>
          </dl>

          <div className="space-y-1.5">
            <h3 className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
              Ce qu'ils construisent
            </h3>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
              {inquiry.vision}
            </p>
            {inquiry.challenge && (
              <>
                <h3 className="pt-2 text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                  Blocage actuel
                </h3>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                  {inquiry.challenge}
                </p>
              </>
            )}
          </div>

          {inquiry.internal_notes && (
            <div className="rounded-sm border border-border bg-muted/40 p-3">
              <h3 className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                Anciennes notes internes
              </h3>
              <p className="mt-1 whitespace-pre-wrap text-sm text-foreground/85">
                {inquiry.internal_notes}
              </p>
            </div>
          )}

          <div className="border-t border-border pt-5">
            <InquiryCrmPanel inquiry={inquiry} onUpdated={onUpdated} />
          </div>
        </div>

        <footer className="shrink-0 border-t border-border p-4">
          <Link
            to="/admin/inquiries/$id"
            params={{ id: inquiry.id }}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-sm border border-border bg-card px-4 text-xs font-medium uppercase tracking-[0.14em] transition-colors hover:border-gold hover:text-gold-ink"
          >
            <span>Ouvrir la fiche complète</span>
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </Link>
        </footer>
      </div>
    </div>
  );
}
