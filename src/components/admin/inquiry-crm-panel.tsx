import * as React from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  CalendarClock,
  Check,
  Mail,
  MessageSquare,
  Phone,
  Sparkles,
  StickyNote,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  addInquiryActivity,
  listInquiryActivity,
  updateInquiry,
} from "@/lib/admin/inquiries.functions";
import {
  LOST_REASONS,
  LOG_KINDS,
  PIPELINE_STAGES,
  STATUS_META,
  asStatus,
  estimateValue,
  followUpInfo,
  formatDate,
  formatEUR,
  fromDateInput,
  inDays,
  isOpen,
  nextStage,
  relTime,
  toDateInput,
  type ActivityRow,
  type InquiryPatch,
  type InquiryRow,
  type LogKind,
} from "@/lib/admin/crm";

type KindMeta = { label: string; Icon: LucideIcon };

const KIND_META: Record<string, KindMeta> = {
  note: { label: "Note", Icon: StickyNote },
  call: { label: "Appel", Icon: Phone },
  email: { label: "Email", Icon: Mail },
  whatsapp: { label: "WhatsApp", Icon: MessageSquare },
  meeting: { label: "Rendez-vous", Icon: Users },
  status: { label: "Étape", Icon: ArrowRightLeft },
  follow_up: { label: "Relance", Icon: CalendarClock },
  system: { label: "Mise à jour", Icon: Sparkles },
};

/** Unknown kinds (older rows, new system events) fall back to a generic entry. */
function kindMeta(kind: string): KindMeta {
  return KIND_META[kind] ?? { label: "Mise à jour", Icon: Sparkles };
}

const KIND_PLACEHOLDER: Record<LogKind, string> = {
  note: "Première impression, décision de prix, ce qu'il faut préparer…",
  call: "Ce qui a été dit, prochaine étape…",
  email: "Résumé de l'email envoyé ou reçu…",
  whatsapp: "Résumé de l'échange…",
  meeting: "Points abordés, décisions…",
};

interface Props {
  inquiry: InquiryRow;
  onUpdated: (row: InquiryRow) => void;
}

/**
 * Everything needed to work a prospect: stage, follow-up date, deal value,
 * a quick log (note, call, email…) and the timeline. Used in the quick-view
 * sheet on the board and on the full prospect page.
 */
export function InquiryCrmPanel({ inquiry, onUpdated }: Props) {
  const [activity, setActivity] = React.useState<ActivityRow[] | null>(null);
  const [activityError, setActivityError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [kind, setKind] = React.useState<LogKind>("note");
  const [body, setBody] = React.useState("");
  const [valueDraft, setValueDraft] = React.useState(
    inquiry.deal_value_eur === null ? "" : String(inquiry.deal_value_eur),
  );

  const status = asStatus(inquiry.status);
  const open = isOpen(status);
  const next = nextStage(status);
  const stageIndex = (PIPELINE_STAGES as readonly string[]).indexOf(status);
  const follow = followUpInfo(inquiry);
  const estimate = estimateValue(inquiry);

  // Reload the timeline whenever the prospect changes under us (stage, follow-up, value, contact).
  React.useEffect(() => {
    let alive = true;
    listInquiryActivity({ data: { id: inquiry.id } })
      .then((rows) => {
        if (!alive) return;
        setActivity(rows);
        setActivityError(null);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setActivityError(
          err instanceof Error ? err.message : "Impossible de charger l'historique.",
        );
      });
    return () => {
      alive = false;
    };
  }, [
    inquiry.id,
    inquiry.status_changed_at,
    inquiry.follow_up_at,
    inquiry.deal_value_eur,
    inquiry.last_contacted_at,
  ]);

  React.useEffect(() => {
    setValueDraft(inquiry.deal_value_eur === null ? "" : String(inquiry.deal_value_eur));
  }, [inquiry.id, inquiry.deal_value_eur]);

  const save = async (patch: InquiryPatch) => {
    setBusy(true);
    setError(null);
    try {
      const updated = await updateInquiry({ data: { id: inquiry.id, ...patch } });
      onUpdated(updated);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  const commitValue = () => {
    const trimmed = valueDraft.trim();
    const parsed = trimmed === "" ? null : Math.round(Number(trimmed));
    if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) {
      setValueDraft(inquiry.deal_value_eur === null ? "" : String(inquiry.deal_value_eur));
      return;
    }
    if (parsed !== inquiry.deal_value_eur) void save({ deal_value_eur: parsed });
  };

  const submitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === "note" && !body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await addInquiryActivity({ data: { id: inquiry.id, kind, body } });
      setActivity((prev) => [res.activity, ...(prev ?? [])]);
      setBody("");
      onUpdated(res.inquiry);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Ajout impossible.");
    } finally {
      setBusy(false);
    }
  };

  const quickFollowUps: { label: string; days: number }[] = [
    { label: "Demain", days: 1 },
    { label: "Dans 3 jours", days: 3 },
    { label: "Dans 1 semaine", days: 7 },
  ];

  const label = "text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground";

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-sm border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          {error}
        </p>
      )}

      {/* Stage */}
      <section aria-label="Étape" className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className={label}>Étape</h3>
          <span className="text-[11px] text-muted-foreground">{STATUS_META[status].hint}</span>
        </div>

        {open || status === "won" ? (
          <ol className="grid grid-cols-5 gap-1.5">
            {PIPELINE_STAGES.map((s, i) => {
              const done = stageIndex >= 0 && i <= stageIndex;
              const current = i === stageIndex;
              return (
                <li key={s}>
                  <button
                    type="button"
                    disabled={busy || current}
                    aria-current={current ? "step" : undefined}
                    onClick={() => void save({ status: s })}
                    className={`flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-sm border px-1 py-1.5 text-center transition-colors ${
                      current
                        ? "border-gold bg-primary text-primary-foreground"
                        : done
                          ? "border-primary/30 bg-primary/10 text-foreground hover:border-gold"
                          : "border-border bg-card text-muted-foreground hover:border-gold hover:text-foreground"
                    }`}
                  >
                    <span
                      className={`grid size-5 place-items-center rounded-full text-[10px] font-bold ${
                        current ? "bg-gold text-primary" : done ? "bg-primary text-primary-foreground" : "bg-muted"
                      }`}
                    >
                      {done && !current ? <Check className="size-3" aria-hidden="true" /> : i + 1}
                    </span>
                    <span className="text-[10px] leading-tight">{STATUS_META[s].short}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-sm border border-border bg-muted/40 p-3">
            <span
              className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${STATUS_META[status].badge}`}
            >
              {STATUS_META[status].label}
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void save({ status: "read" })}
              className="min-h-11 text-xs font-medium text-gold-ink hover:underline"
            >
              Rouvrir le prospect
            </button>
          </div>
        )}

        {open && next && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void save({ status: next })}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-sm bg-primary px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-primary-foreground shadow-xs transition-opacity hover:opacity-90 active:scale-[0.99] disabled:opacity-50"
          >
            <span>Passer à « {STATUS_META[next].label} »</span>
            <ArrowRight className="size-3.5 text-gold" aria-hidden="true" />
          </button>
        )}

        {open && (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void save({ status: "lost" })}
              className="min-h-11 flex-1 rounded-sm border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-gold hover:text-foreground"
            >
              Marquer perdu
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void save({ status: "spam" })}
              className="min-h-11 rounded-sm border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-destructive/40 hover:text-destructive"
            >
              Spam
            </button>
          </div>
        )}

        {status === "lost" && (
          <label className="block space-y-1.5">
            <span className={label}>Raison</span>
            <select
              value={inquiry.lost_reason ?? ""}
              disabled={busy}
              onChange={(e) => void save({ lost_reason: e.target.value || null })}
              className="h-11 w-full rounded-sm border border-border bg-card px-3 text-xs"
            >
              <option value="">Non précisée</option>
              {LOST_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
        )}
      </section>

      {/* Follow-up */}
      {open && (
        <section aria-label="Relance" className="space-y-2.5 border-t border-border pt-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className={label}>Prochaine relance</h3>
            {follow && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${follow.className}`}
              >
                {follow.label}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quickFollowUps.map((q) => (
              <button
                key={q.days}
                type="button"
                disabled={busy}
                onClick={() => void save({ follow_up_at: inDays(q.days) })}
                className="min-h-11 rounded-sm border border-border bg-card px-3 text-xs font-medium transition-colors hover:border-gold hover:text-gold-ink"
              >
                {q.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Date de relance"
              value={toDateInput(inquiry.follow_up_at)}
              disabled={busy}
              onChange={(e) => void save({ follow_up_at: fromDateInput(e.target.value) })}
              className="h-11 min-w-0 flex-1 rounded-sm border border-border bg-card px-3 text-xs"
            />
            {inquiry.follow_up_at && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void save({ follow_up_at: null })}
                className="min-h-11 rounded-sm px-3 text-xs text-muted-foreground hover:text-foreground"
              >
                Retirer
              </button>
            )}
          </div>
        </section>
      )}

      {/* Value */}
      <section aria-label="Valeur" className="space-y-2 border-t border-border pt-5">
        <label htmlFor={`deal-${inquiry.id}`} className={label}>
          Valeur du projet (€ HT)
        </label>
        <input
          id={`deal-${inquiry.id}`}
          type="number"
          inputMode="numeric"
          min={0}
          step={50}
          value={valueDraft}
          disabled={busy}
          placeholder={estimate !== null ? String(estimate) : "0"}
          onChange={(e) => setValueDraft(e.target.value)}
          onBlur={commitValue}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          className="h-11 w-full rounded-sm border border-border bg-card px-3 text-sm tabular-nums"
        />
        <p className="text-[11px] text-muted-foreground">
          {inquiry.deal_value_eur === null
            ? estimate !== null
              ? `Estimation depuis l'offre : ${formatEUR(estimate)}. Saisissez le montant réel dès le devis.`
              : "Saisissez le montant du devis pour suivre votre pipeline."
            : "Compté dans le pipeline à la place de l'estimation."}
        </p>
      </section>

      {/* Log */}
      <section aria-label="Historique" className="space-y-3 border-t border-border pt-5">
        <h3 className={label}>Ajouter à l'historique</h3>
        <form onSubmit={submitLog} className="space-y-2.5">
          <div role="radiogroup" aria-label="Type d'entrée" className="flex flex-wrap gap-1.5">
            {LOG_KINDS.map((k) => {
              const { Icon, label: text } = kindMeta(k);
              const active = kind === k;
              return (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setKind(k)}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-sm border px-3 text-xs font-medium transition-colors ${
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:border-gold hover:text-foreground"
                  }`}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {text}
                </button>
              );
            })}
          </div>
          <textarea
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={KIND_PLACEHOLDER[kind]}
            aria-label="Détail"
            className="w-full resize-y rounded-sm border border-border bg-card p-3 text-sm focus:border-gold focus:outline-none"
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] text-muted-foreground">
              {kind !== "note" && (status === "new" || status === "read")
                ? "Passera le prospect à « Échange en cours »."
                : ""}
            </p>
            <button
              type="submit"
              disabled={busy || (kind === "note" && !body.trim())}
              className="inline-flex min-h-11 shrink-0 items-center rounded-sm border border-border bg-card px-4 text-xs font-medium uppercase tracking-[0.14em] transition-colors hover:border-gold hover:text-gold-ink disabled:opacity-40"
            >
              Ajouter
            </button>
          </div>
        </form>

        {activityError && <p className="text-xs text-destructive">{activityError}</p>}

        <ol className="space-y-0">
          {(activity ?? []).map((a) => {
            const meta = kindMeta(a.kind);
            const Icon = meta.Icon;
            return (
              <li key={a.id} className="flex gap-3 border-l border-border pb-4 pl-4 last:pb-0">
                <span className="-ml-[26px] mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-border bg-card text-muted-foreground">
                  <Icon className="size-3" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs">
                    <span className="font-medium">{meta.label}</span>
                    <span className="text-muted-foreground" title={formatDate(a.created_at, true)}>
                      {" "}
                      · {relTime(a.created_at)}
                    </span>
                  </p>
                  {a.body && (
                    <p className="mt-0.5 whitespace-pre-wrap text-sm leading-relaxed text-foreground/85">
                      {a.body}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
          <li className="flex gap-3 border-l border-border pl-4">
            <span className="-ml-[26px] mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-border bg-card text-muted-foreground">
              <Sparkles className="size-3" aria-hidden="true" />
            </span>
            <p className="text-xs">
              <span className="font-medium">Brief reçu</span>
              <span className="text-muted-foreground" title={formatDate(inquiry.created_at, true)}>
                {" "}
                · {relTime(inquiry.created_at)}
              </span>
            </p>
          </li>
        </ol>
        {activity === null && !activityError && (
          <p className="text-xs text-muted-foreground">Chargement de l'historique…</p>
        )}
      </section>
    </div>
  );
}
