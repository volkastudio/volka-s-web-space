import { ArrowRight, Check, Download, Loader2, X } from "lucide-react";
import * as React from "react";

import type { SalesPageConfig } from "@/lib/sales/sales-config";

/** What the dialog shows once a free product has been claimed. */
export type FreeDeliveryResult = {
  downloadUrl: string;
  emailed: boolean;
  email: string;
  title: string;
  message: string;
  fileLabel: string;
};

type CaptureDialogProps = {
  open: boolean;
  capture: SalesPageConfig["capture"];
  busy: boolean;
  /** Error from the server after submitting (free products). */
  submitError?: string | null;
  /** Set once the free product has been delivered: replaces the form with the download. */
  delivery?: FreeDeliveryResult | null;
  onClose: () => void;
  onSubmit: (values: { email: string; name: string; consent: boolean }) => void;
  onSkip: () => void;
};

const inputClass =
  "w-full min-h-12 rounded-sm border border-primary/25 bg-background px-4 text-base text-foreground placeholder:text-muted-foreground focus:border-terracotta focus:outline-none";

/**
 * The optional "where should we write to you?" step, shown over the page before the visitor is sent
 * to the checkout. Only used when the page's email step is switched on in the back office.
 * Built on the native <dialog> element, so focus handling and Escape come from the browser.
 */
export function CaptureDialog({
  open,
  capture,
  busy,
  submitError = null,
  delivery = null,
  onClose,
  onSubmit,
  onSkip,
}: CaptureDialogProps) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const [email, setEmail] = React.useState("");
  const [name, setName] = React.useState("");
  const [consent, setConsent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = email.trim();
    const valid = /^\S+@\S+\.\S+$/.test(trimmed);
    if (capture.mode === "required" && !valid) {
      setError("Entrez une adresse email valide pour continuer.");
      return;
    }
    setError(null);
    if (!valid) {
      onSkip();
      return;
    }
    onSubmit({ email: trimmed, name: name.trim(), consent });
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto w-[calc(100%-2.5rem)] max-w-md rounded-sm bg-background p-0 text-foreground backdrop:bg-forest-black/70"
    >
      {delivery ? (
        <div className="relative space-y-5 p-6 md:p-8">
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="absolute right-3 top-3 flex size-10 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
          <div className="flex size-12 items-center justify-center rounded-sm bg-forest-black text-gold">
            <Check className="size-6" aria-hidden="true" />
          </div>
          <div className="space-y-2 pr-8">
            <p className="font-display text-2xl font-medium leading-snug">{delivery.title}</p>
            <p className="text-sm leading-relaxed text-foreground/80">{delivery.message}</p>
            <p className="text-sm leading-relaxed text-foreground/80" role="status">
              {delivery.emailed
                ? `Le lien vient aussi d'être envoyé à ${delivery.email}. Pensez à vérifier vos courriers indésirables.`
                : "L'email n'a pas pu partir : téléchargez le document avec le bouton ci-dessous."}
            </p>
          </div>
          <a
            href={delivery.downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-sm bg-ochre px-6 text-base font-semibold text-forest-black transition hover:bg-ochre/90"
          >
            <Download className="size-5" aria-hidden="true" />
            {delivery.fileLabel}
          </a>
          <div className="text-center">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-4 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Fermer
            </button>
          </div>
        </div>
      ) : (
      <form onSubmit={submit} noValidate className="relative space-y-4 p-6 md:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute right-3 top-3 flex size-10 items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <X className="size-5" aria-hidden="true" />
        </button>

        <div className="space-y-1 pr-8">
          <p className="font-display text-2xl font-medium leading-snug">{capture.title}</p>
          {capture.subtitle && <p className="text-sm text-muted-foreground">{capture.subtitle}</p>}
        </div>

        {capture.ask_name && (
          <input
            type="text"
            name="name"
            autoComplete="given-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Votre prénom"
            aria-label="Votre prénom"
            className={inputClass}
          />
        )}

        <input
          type="email"
          name="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={capture.email_label}
          aria-label={capture.email_label}
          required={capture.mode === "required"}
          className={inputClass}
        />

        {capture.consent_label && (
          <label className="flex cursor-pointer items-start gap-3 text-sm leading-snug text-foreground/80">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-terracotta"
            />
            <span>{capture.consent_label}</span>
          </label>
        )}

        {(error || submitError) && (
          <p role="alert" className="text-sm text-terracotta">
            {error || submitError}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-sm bg-ochre px-6 text-base font-semibold text-forest-black transition hover:bg-ochre/90 disabled:opacity-70"
        >
          {busy ? (
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          ) : (
            <>
              {capture.button_label}
              <ArrowRight className="size-5" aria-hidden="true" />
            </>
          )}
        </button>

        {capture.mode === "optional" && (
          <div className="text-center">
            <button
              type="button"
              disabled={busy}
              onClick={onSkip}
              className="min-h-11 px-4 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              {capture.skip_label}
            </button>
          </div>
        )}
      </form>
      )}
    </dialog>
  );
}
