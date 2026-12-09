import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CloudDownload,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  Paperclip,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  ShieldAlert,
  StickyNote,
  UserPlus,
  UserRound,
} from "lucide-react";

import {
  addMailThreadNote,
  createProspectFromMail,
  getMailMessage,
  listAdminMailTemplates,
  listMailInbox,
  replyToMail,
  setMailSeen,
  syncMailInboxNow,
  type LinkedBrief,
  type LinkedProspect,
  type MailListEntry,
  type MailMessageResult,
  type ThreadNoteItem,
} from "@/lib/admin/mail.functions";
import type { MailAccountSummary } from "@/lib/admin/mail-accounts.server";
import {
  PROSPECT_STATUS_META,
  renderTemplateText,
  type ProspectStatus,
} from "@/lib/outreach/rules";

type SearchParams = {
  uid?: number;
  accountId?: string;
  folder?: string;
  q?: string;
};

export const Route = createFileRoute("/admin/mail")({
  validateSearch: (search: Record<string, unknown>): SearchParams => {
    const uid = Number(search["uid"]);
    const accountId = typeof search["accountId"] === "string" ? search["accountId"].trim() : "";
    const folder = typeof search["folder"] === "string" ? search["folder"].trim() : "";
    const q = typeof search["q"] === "string" ? search["q"].trim().slice(0, 120) : "";
    return {
      ...(Number.isInteger(uid) && uid > 0 ? { uid } : {}),
      ...(accountId ? { accountId } : {}),
      ...(folder ? { folder } : {}),
      ...(q ? { q } : {}),
    };
  },
  head: () => ({
    meta: [{ name: "robots", content: "noindex, nofollow" }, { title: "Messagerie — Volka Admin" }],
  }),
  component: AdminMailPage,
});

// ─── Helpers ────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = {
  new: "Nouveau",
  read: "Lu",
  replied: "Répondu",
  won: "Gagné",
  lost: "Perdu",
  spam: "Spam",
};

const STATUS_STYLE: Record<string, string> = {
  new: "bg-gold/20 text-gold border-gold/40",
  replied: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30",
  won: "bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30",
  spam: "bg-destructive/15 text-destructive border-destructive/30",
};

const statusStyle = (status: string) =>
  STATUS_STYLE[status] ?? "bg-muted text-muted-foreground border-border";

function formatListDate(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  }
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString(
    "fr-FR",
    sameYear
      ? { day: "numeric", month: "short" }
      : { day: "numeric", month: "short", year: "2-digit" },
  );
}

const displayName = (a: { name: string; address: string }) =>
  a.name || a.address || "Expéditeur inconnu";

/** Devine le pays d'après l'extension de l'adresse ; à défaut, France (modifiable ensuite dans Prospects). */
function guessCountryFromEmail(email: string): string {
  const tld = email.trim().toLowerCase().split(".").pop() ?? "";
  const map: Record<string, string> = {
    fr: "FR",
    be: "BE",
    ch: "CH",
    de: "DE",
    uk: "GB",
    bj: "BJ",
    sn: "SN",
    ci: "CI",
    tg: "TG",
    ca: "CA",
  };
  return map[tld] ?? "FR";
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}

// ─── Page ───────────────────────────────────────────────────────────────────

function AdminMailPage() {
  const { uid, accountId: selectedMsgAccountId, folder: selectedMsgFolder, q } = Route.useSearch();

  const [items, setItems] = React.useState<MailListEntry[]>([]);
  const [accounts, setAccounts] = React.useState<MailAccountSummary[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(25);
  const [mailbox, setMailbox] = React.useState("");
  const [sourceMode, setSourceMode] = React.useState<"synced" | "live">("live");
  const [loading, setLoading] = React.useState(true);
  const [syncing, setSyncing] = React.useState(false);
  const [syncMessage, setSyncMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<{ text: string; configured: boolean } | null>(null);

  const [accountFilter, setAccountFilter] = React.useState<string>("all");
  const [folderFilter, setFolderFilter] = React.useState<"inbound" | "outbound" | "all">("inbound");
  const [searchTerm, setSearchTerm] = React.useState(q ?? "");
  const [search, setSearch] = React.useState(q ?? "");
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [groupedByThread, setGroupedByThread] = React.useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchTerm.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const loadList = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await listMailInbox({
        data: {
          accountId: accountFilter,
          folder: folderFilter,
          page,
          search,
          unreadOnly,
          groupedByThread,
        },
      });
      setAccounts(res.accounts);
      if (res.ok) {
        setItems(res.items);
        setTotal(res.total);
        setPageSize(res.pageSize);
        setMailbox(res.mailbox);
        setSourceMode(res.source);
        setError(null);
      } else {
        setError({ text: res.error, configured: res.configured });
      }
    } catch (err) {
      setError({
        text: err instanceof Error ? err.message : "Chargement impossible.",
        configured: true,
      });
    } finally {
      setLoading(false);
    }
  }, [accountFilter, folderFilter, page, search, unreadOnly, groupedByThread]);

  React.useEffect(() => {
    void loadList();
  }, [loadList]);

  const handleSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await syncMailInboxNow({
        data: accountFilter !== "all" ? { accountId: accountFilter } : {},
      });
      setSyncMessage(
        `Synchronisé : ${res.totalInbox} reçu(s), ${res.totalSent} envoyé(s), ${res.totalReplies} réponse(s), ${res.totalBounces} rebond(s).`,
      );
      await loadList();
      window.dispatchEvent(new Event("volka:mail-changed"));
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : "Synchronisation impossible.");
    } finally {
      setSyncing(false);
    }
  };

  const markLocalSeen = React.useCallback(
    (messageUid: number, seen: boolean, msgAccountId?: string | null) => {
      setItems((prev) =>
        prev.map((i) =>
          i.uid === messageUid && (!msgAccountId || i.accountId === msgAccountId)
            ? { ...i, seen }
            : i,
        ),
      );
      window.dispatchEvent(new Event("volka:mail-changed"));
    },
    [],
  );

  const lastPage = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="p-4 sm:p-6 md:p-10 lg:p-12">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:items-start">
        <section className={uid ? "hidden lg:block" : "block"} aria-label="Boîte de réception">
          <div className="mb-4 flex items-end justify-between gap-3 border-b border-border pb-4">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-gold">Messagerie</p>
              <h1 className="mt-1 font-display text-3xl font-light sm:text-4xl">Boîte unifiée</h1>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {mailbox || "—"}{" "}
                {sourceMode === "synced" ? "· index synchronisé" : "· lecture directe"}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleSync()}
                disabled={syncing}
                title="Synchroniser les boîtes maintenant"
                className="inline-flex h-11 items-center gap-1.5 rounded-sm border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:border-gold hover:text-gold disabled:opacity-50"
              >
                {syncing ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CloudDownload className="size-4" />
                )}
                <span className="hidden sm:inline">Synchro</span>
              </button>
              <button
                type="button"
                onClick={() => void loadList()}
                disabled={loading}
                aria-label="Actualiser"
                className="inline-flex size-11 items-center justify-center rounded-sm border border-border bg-card text-muted-foreground transition-colors hover:border-gold hover:text-gold disabled:opacity-50"
              >
                <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {syncMessage && (
            <div className="mb-3 rounded-sm border border-gold/30 bg-gold/10 px-3 py-2 text-xs text-foreground">
              {syncMessage}
            </div>
          )}

          {error ? (
            <MailProblem text={error.text} configured={error.configured} />
          ) : (
            <>
              <div className="mb-3 space-y-2">
                {accounts.length > 0 && (
                  <select
                    value={accountFilter}
                    onChange={(e) => {
                      setAccountFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filtrer par boîte mail"
                    className="h-10 w-full rounded-sm border border-border bg-card px-3 text-xs font-medium focus:border-gold focus:outline-none"
                  >
                    <option value="all">Toutes les boîtes ({accounts.length})</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.email}
                      </option>
                    ))}
                  </select>
                )}

                <div className="relative">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Rechercher un nom, une adresse, un sujet"
                    className="h-11 w-full rounded-sm border border-border bg-card pl-9 pr-3 text-sm focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { label: "Reçus", value: "inbound" },
                      { label: "Envoyés", value: "outbound" },
                      { label: "Tout", value: "all" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.value}
                      type="button"
                      onClick={() => {
                        setFolderFilter(tab.value);
                        setPage(1);
                      }}
                      className={`h-9 rounded-sm px-3 text-xs font-medium transition-colors ${
                        folderFilter === tab.value
                          ? "bg-primary text-primary-foreground"
                          : "border border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setUnreadOnly((v) => !v);
                      setPage(1);
                    }}
                    className={`h-9 rounded-sm px-3 text-xs font-medium transition-colors ${
                      unreadOnly
                        ? "bg-gold text-primary"
                        : "border border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Non lus
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGroupedByThread((v) => !v);
                      setPage(1);
                    }}
                    className={`h-9 rounded-sm px-3 text-xs font-medium transition-colors ${
                      groupedByThread
                        ? "bg-pine text-paper"
                        : "border border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Fils
                  </button>
                </div>
              </div>

              <div className="overflow-hidden rounded-sm border border-border bg-card">
                {loading && items.length === 0 ? (
                  <p className="flex items-center justify-center gap-2 p-10 text-xs text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" /> Chargement des messages…
                  </p>
                ) : items.length === 0 ? (
                  <p className="flex flex-col items-center gap-2 p-10 text-center text-xs text-muted-foreground">
                    <Inbox className="size-6" />
                    {search || unreadOnly
                      ? "Aucun message ne correspond."
                      : "Aucun message synchronisé ou reçu."}
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {items.map((item) => (
                      <li key={`${item.accountId ?? "env"}-${item.folder}-${item.uid}`}>
                        <MailRow
                          item={item}
                          active={
                            item.uid === uid &&
                            (!selectedMsgAccountId || item.accountId === selectedMsgAccountId)
                          }
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {total > pageSize && (
                <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <button
                    type="button"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => p - 1)}
                    className="inline-flex h-11 items-center gap-1 rounded-sm border border-border bg-card px-4 disabled:opacity-40"
                  >
                    <ChevronLeft className="size-4" /> Plus récents
                  </button>
                  <span>
                    {page} / {lastPage}
                  </span>
                  <button
                    type="button"
                    disabled={page >= lastPage || loading}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex h-11 items-center gap-1 rounded-sm border border-border bg-card px-4 disabled:opacity-40"
                  >
                    Plus anciens <ChevronRight className="size-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <section className={uid ? "block" : "hidden lg:block"} aria-label="Message">
          {uid ? (
            <MessageView
              key={`${selectedMsgAccountId ?? "default"}-${selectedMsgFolder ?? "INBOX"}-${uid}`}
              uid={uid}
              accountId={selectedMsgAccountId ?? null}
              folder={selectedMsgFolder ?? "INBOX"}
              accounts={accounts}
              onSeenChange={markLocalSeen}
            />
          ) : (
            <div className="hidden min-h-64 flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-border p-10 text-center text-xs text-muted-foreground lg:flex">
              <MailOpen className="size-6" />
              Sélectionnez un message pour le lire, avec le brief ou le prospect à côté.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ─── List row ───────────────────────────────────────────────────────────────

function MailRow({ item, active }: { item: MailListEntry; active: boolean }) {
  return (
    <Link
      to="/admin/mail"
      search={{
        uid: item.uid,
        ...(item.accountId ? { accountId: item.accountId } : {}),
        ...(item.folder && item.folder !== "INBOX" ? { folder: item.folder } : {}),
      }}
      className={`block px-4 py-3.5 transition-colors hover:bg-muted/30 ${active ? "bg-muted/50" : ""}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          {!item.seen && (
            <span aria-label="Non lu" className="size-2 shrink-0 rounded-full bg-gold" />
          )}
          <span
            className={`truncate text-sm ${item.seen ? "text-foreground/80" : "font-semibold text-foreground"}`}
          >
            {item.direction === "outbound"
              ? `À : ${item.contact.address}`
              : displayName(item.contact)}
          </span>
        </span>
        <span className="shrink-0 text-[11px] text-muted-foreground">
          {formatListDate(item.date)}
        </span>
      </div>

      <p
        className={`mt-0.5 truncate text-xs ${item.seen ? "text-muted-foreground" : "font-medium text-foreground"}`}
      >
        {item.subject || "(sans objet)"}
      </p>

      {item.snippet && (
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground/80">{item.snippet}</p>
      )}

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
        {item.accountEmail && (
          <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 text-muted-foreground">
            {item.accountEmail.split("@")[0]}@
          </span>
        )}
        {item.kind === "bounce" && (
          <span className="rounded border border-destructive/40 bg-destructive/15 px-1.5 py-0.5 font-semibold text-destructive">
            Rebond
          </span>
        )}
        {item.kind === "auto_reply" && (
          <span className="rounded border border-gold/40 bg-gold/15 px-1.5 py-0.5 font-semibold text-gold-ink">
            Absence
          </span>
        )}
        {item.brief && (
          <span className="inline-flex items-center gap-1 text-gold-ink">
            <UserRound className="size-3" />
            Brief · {STATUS_LABEL[item.brief.status] ?? item.brief.status}
          </span>
        )}
        {item.prospect && (
          <span className="inline-flex items-center gap-1 text-pine">
            <UserRound className="size-3" />
            Prospect ·{" "}
            {PROSPECT_STATUS_META[item.prospect.status as ProspectStatus]?.label ??
              item.prospect.status}
          </span>
        )}
      </div>
    </Link>
  );
}

// ─── Problem states ─────────────────────────────────────────────────────────

function MailProblem({ text, configured }: { text: string; configured: boolean }) {
  return (
    <div className="space-y-3 rounded-sm border border-border bg-card p-5 text-sm">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
        <p className="text-foreground">{text}</p>
      </div>
      {!configured && (
        <div className="space-y-2 text-xs text-muted-foreground">
          <p>
            Connectez vos boîtes @volkastudio.com directement depuis{" "}
            <Link to="/admin/integrations" className="text-gold underline">
              Suivi & Intégrations
            </Link>{" "}
            ou{" "}
            <Link to="/admin/mail-settings" className="text-gold underline">
              Réglages mail
            </Link>
            .
          </p>
        </div>
      )}
    </div>
  );
}

// ─── One message ────────────────────────────────────────────────────────────

function MessageView({
  uid,
  accountId,
  folder,
  accounts,
  onSeenChange,
}: {
  uid: number;
  accountId?: string | null;
  folder?: string | undefined;
  accounts: MailAccountSummary[];
  onSeenChange: (uid: number, seen: boolean, accountId?: string | null) => void;
}) {
  const [result, setResult] = React.useState<MailMessageResult | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [allowImages, setAllowImages] = React.useState(false);
  const [replying, setReplying] = React.useState(false);
  const [notes, setNotes] = React.useState<ThreadNoteItem[]>([]);
  const [noteDraft, setNoteDraft] = React.useState("");
  const [savingNote, setSavingNote] = React.useState(false);
  const [linkedProspect, setLinkedProspect] = React.useState<LinkedProspect | null>(null);
  const [creatingProspect, setCreatingProspect] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getMailMessage({ data: { uid, accountId: accountId ?? null, folder: folder ?? "INBOX" } })
      .then((res) => {
        if (cancelled) return;
        setResult(res);
        if (res.ok) {
          setNotes(res.notes);
          setLinkedProspect(res.prospect);
          onSeenChange(uid, true, res.message.accountId);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setResult({
            ok: false,
            error: err instanceof Error ? err.message : "Chargement impossible.",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [uid, accountId, folder, onSeenChange]);

  const back = (
    <Link
      to="/admin/mail"
      search={{}}
      className="inline-flex h-11 items-center gap-2 rounded-sm border border-border bg-card px-4 text-sm font-medium text-foreground hover:border-gold hover:text-gold lg:hidden"
    >
      <ArrowLeft className="size-4" /> Boîte de réception
    </Link>
  );

  if (loading) {
    return (
      <div className="space-y-4">
        {back}
        <p className="flex items-center justify-center gap-2 rounded-sm border border-border bg-card p-12 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Ouverture du message…
        </p>
      </div>
    );
  }

  if (!result || !result.ok) {
    return (
      <div className="space-y-4">
        {back}
        <MailProblem text={result?.error ?? "Message introuvable."} configured />
      </div>
    );
  }

  const { message, briefs, threadKey } = result;
  const hasRemoteImages =
    !!message.html &&
    (/<img[^>]+src=["']?https?:/i.test(message.html) || /url\(\s*["']?https?:/i.test(message.html));

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteDraft.trim()) return;
    setSavingNote(true);
    try {
      const created = await addMailThreadNote({
        data: {
          threadKey,
          contactEmail: message.contact.address,
          body: noteDraft.trim(),
        },
      });
      setNotes((prev) => [created, ...prev]);
      setNoteDraft("");
    } finally {
      setSavingNote(false);
    }
  };

  const handleCreateProspect = async () => {
    setCreatingProspect(true);
    setActionError(null);
    try {
      const row = await createProspectFromMail({
        data: {
          email: message.contact.address,
          name: message.contact.name,
          country: guessCountryFromEmail(message.contact.address),
          accountId: message.accountId,
        },
      });
      setLinkedProspect({
        id: row.id,
        email: row.email,
        first_name: row.first_name,
        last_name: row.last_name,
        company: row.company,
        country: row.country,
        status: row.status,
        phone: row.phone,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Impossible d'ajouter ce contact.");
    } finally {
      setCreatingProspect(false);
    }
  };

  return (
    <article className="space-y-4">
      {back}

      <header className="rounded-sm border border-border bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Boîte : {message.accountEmail}
          </span>
        </div>
        <h2 className="mt-2 break-words font-display text-xl font-medium sm:text-2xl">
          {message.subject || "(sans objet)"}
        </h2>
        <dl className="mt-3 space-y-1 text-xs text-muted-foreground">
          <div className="flex gap-2">
            <dt className="w-8 shrink-0">De</dt>
            <dd className="min-w-0 break-all text-foreground">
              {message.from.name
                ? `${message.from.name} <${message.from.address}>`
                : message.from.address}
            </dd>
          </div>
          {message.contact.address !== message.from.address && (
            <div className="flex gap-2">
              <dt className="w-8 shrink-0">Contact</dt>
              <dd className="min-w-0 break-all text-foreground">{message.contact.address}</dd>
            </div>
          )}
          <div className="flex gap-2">
            <dt className="w-8 shrink-0">Le</dt>
            <dd>
              {message.date
                ? new Date(message.date).toLocaleString("fr-FR", {
                    dateStyle: "long",
                    timeStyle: "short",
                  })
                : "—"}
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setReplying(true)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-sm bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            <Reply className="size-4 text-gold" /> Répondre
          </button>
          <button
            type="button"
            onClick={async () => {
              const res = await setMailSeen({
                data: { uid, seen: false, accountId: message.accountId, folder: message.folder },
              });
              if (res.ok) onSeenChange(uid, false, message.accountId);
            }}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-sm border border-border bg-card px-5 text-sm font-medium text-foreground hover:border-gold hover:text-gold"
          >
            <Mail className="size-4" /> Marquer non lu
          </button>
          {!linkedProspect && briefs.length === 0 && message.contact.address && (
            <button
              type="button"
              onClick={() => void handleCreateProspect()}
              disabled={creatingProspect}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-sm border border-border bg-card px-4 text-sm font-medium text-foreground hover:border-gold hover:text-gold disabled:opacity-50"
            >
              {creatingProspect ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <UserPlus className="size-4" />
              )}
              Ajouter aux prospects
            </button>
          )}
        </div>
        {actionError && (
          <p role="alert" className="mt-3 flex items-start gap-2 text-xs text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {actionError}
          </p>
        )}
      </header>

      <BriefAndProspectPanel
        briefs={briefs}
        prospect={linkedProspect}
        contact={message.contact.address}
      />

      <div className="overflow-hidden rounded-sm border border-border bg-card">
        {hasRemoteImages && !allowImages && (
          <div className="flex flex-col gap-2 border-b border-border bg-muted/40 p-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2">
              <ShieldAlert className="size-4 shrink-0" /> Les images distantes sont bloquées pour
              votre confidentialité.
            </span>
            <button
              type="button"
              onClick={() => setAllowImages(true)}
              className="h-10 shrink-0 rounded-sm border border-border bg-card px-4 text-sm font-medium text-foreground hover:border-gold hover:text-gold"
            >
              Afficher les images
            </button>
          </div>
        )}
        {message.html ? (
          <EmailFrame html={message.html} allowImages={allowImages} />
        ) : (
          <pre className="whitespace-pre-wrap break-words p-4 font-sans text-sm leading-relaxed text-foreground sm:p-6">
            {message.text || "(message vide)"}
          </pre>
        )}
        {message.attachments.length > 0 && (
          <ul className="space-y-1 border-t border-border p-4 text-xs text-muted-foreground">
            {message.attachments.map((a, i) => (
              <li key={`${a.filename}-${i}`} className="flex items-center gap-2">
                <Paperclip className="size-3.5 shrink-0" />
                <span className="min-w-0 truncate text-foreground">{a.filename}</span>
                <span className="shrink-0">{formatSize(a.size)}</span>
              </li>
            ))}
            <li className="pt-1">
              Les pièces jointes se téléchargent depuis la messagerie Hostinger.
            </li>
          </ul>
        )}
      </div>

      {replying && (
        <ReplyBox
          message={message}
          accounts={accounts}
          inquiryId={briefs[0]?.id ?? null}
          prospectId={linkedProspect?.id ?? null}
          onClose={() => setReplying(false)}
        />
      )}

      {/* Internal conversation notes */}
      <section className="rounded-sm border border-border bg-card p-4 space-y-3">
        <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground">
          <StickyNote className="size-3.5 text-gold" /> Notes internes sur cet échange
        </h3>
        <form onSubmit={handleAddNote} className="flex gap-2">
          <input
            type="text"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Ajouter une note interne (non visible par le contact)…"
            className="h-10 flex-1 rounded-sm border border-border bg-background px-3 text-xs focus:border-gold focus:outline-none"
          />
          <button
            type="submit"
            disabled={savingNote || !noteDraft.trim()}
            className="inline-flex h-10 items-center gap-1 rounded-sm bg-primary px-4 text-xs font-medium text-primary-foreground disabled:opacity-50"
          >
            {savingNote ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Plus className="size-3.5" />
            )}
            Noter
          </button>
        </form>
        {notes.length > 0 && (
          <ul className="space-y-2 border-t border-border pt-3">
            {notes.map((n) => (
              <li key={n.id} className="rounded-sm bg-muted/40 px-3 py-2 text-xs">
                <p className="text-foreground">{n.body}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {formatListDate(n.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}

// ─── Brief & Prospect side panel ────────────────────────────────────────────

function BriefAndProspectPanel({
  briefs,
  prospect,
  contact,
}: {
  briefs: LinkedBrief[];
  prospect: LinkedProspect | null;
  contact: string;
}) {
  if (briefs.length === 0 && !prospect) {
    return (
      <div className="rounded-sm border border-dashed border-border p-4 text-xs text-muted-foreground">
        Aucun brief ni prospect associé à{" "}
        <span className="break-all text-foreground">{contact}</span>.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {prospect && (
        <section className="rounded-sm border border-pine/40 bg-pine/5 p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-pine">
              Prospect associé
            </p>
            <p className="mt-0.5 text-sm font-medium text-foreground">
              {`${prospect.first_name} ${prospect.last_name}`.trim() || prospect.email}
              {prospect.company ? (
                <span className="text-muted-foreground"> · {prospect.company}</span>
              ) : null}
              <span className="ml-2 text-xs text-muted-foreground">({prospect.country})</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                PROSPECT_STATUS_META[prospect.status as ProspectStatus]?.badge ??
                "bg-muted text-foreground"
              }`}
            >
              {PROSPECT_STATUS_META[prospect.status as ProspectStatus]?.label ?? prospect.status}
            </span>
            <Link
              to="/admin/prospects"
              className="inline-flex h-9 items-center gap-1 text-xs font-medium text-gold-ink hover:underline"
            >
              Ouvrir <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
        </section>
      )}

      {briefs.map((brief) => (
        <section key={brief.id} className="rounded-sm border border-gold/40 bg-gold/5 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-gold">
                Brief associé
              </p>
              <p className="mt-1 break-words text-base font-medium text-foreground">
                {brief.name}
                {brief.company ? (
                  <span className="font-normal text-muted-foreground"> · {brief.company}</span>
                ) : null}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${statusStyle(brief.status)}`}
            >
              {STATUS_LABEL[brief.status] ?? brief.status}
            </span>
          </div>

          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-xs sm:grid-cols-3">
            <div className="min-w-0">
              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Offre</dt>
              <dd className="mt-0.5 break-words font-medium text-foreground">{brief.offer}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Budget</dt>
              <dd className="mt-0.5 break-words font-medium text-foreground">
                {brief.budget_range}
              </dd>
            </div>
            <div className="col-span-2 min-w-0 sm:col-span-1">
              <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Délai</dt>
              <dd className="mt-0.5 break-words font-medium text-foreground">{brief.timeline}</dd>
            </div>
          </dl>

          {brief.vision && (
            <p className="mt-3 line-clamp-4 whitespace-pre-wrap break-words border-t border-gold/20 pt-3 text-xs leading-relaxed text-foreground/85">
              {brief.vision}
            </p>
          )}

          <Link
            to="/admin/inquiries/$id"
            params={{ id: brief.id }}
            className="mt-3 inline-flex h-10 items-center gap-1.5 text-sm font-medium text-gold-ink hover:underline"
          >
            Ouvrir le brief complet <ArrowUpRight className="size-3.5" />
          </Link>
        </section>
      ))}
    </div>
  );
}

// ─── HTML email, sandboxed ──────────────────────────────────────────────────

function EmailFrame({ html, allowImages }: { html: string; allowImages: boolean }) {
  const frameRef = React.useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = React.useState(240);

  const csp = `default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data: ${allowImages ? "https: http:" : ""}`;
  const srcDoc = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<base target="_blank">
<style>html,body{margin:0;padding:0}body{padding:16px;font:14px/1.55 system-ui,-apple-system,Segoe UI,sans-serif;color:#111;background:#fff;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}pre{white-space:pre-wrap}</style>
</head><body>${html}</body></html>`;

  const measure = React.useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc) return;
    const next = Math.ceil(Math.max(doc.documentElement.scrollHeight, doc.body?.scrollHeight ?? 0));
    if (next > 0) setHeight(Math.min(next + 2, 12000));
  }, []);

  const onLoad = () => {
    measure();
    const body = frameRef.current?.contentDocument?.body;
    if (body && typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(body);
    }
  };

  return (
    <iframe
      ref={frameRef}
      title="Contenu du message"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      srcDoc={srcDoc}
      onLoad={onLoad}
      style={{ height }}
      className="block w-full border-0 bg-white"
    />
  );
}

// ─── Reply ──────────────────────────────────────────────────────────────────

function ReplyBox({
  message,
  accounts,
  inquiryId,
  prospectId,
  onClose,
}: {
  message: Extract<MailMessageResult, { ok: true }>["message"];
  accounts: MailAccountSummary[];
  inquiryId: string | null;
  prospectId: string | null;
  onClose: () => void;
}) {
  const baseSubject = message.subject || "";
  const [fromAccountId, setFromAccountId] = React.useState<string>(
    message.accountId ?? accounts[0]?.id ?? "",
  );
  const [subject, setSubject] = React.useState(
    /^re:/i.test(baseSubject) ? baseSubject : `Re: ${baseSubject}`.trim(),
  );
  const [body, setBody] = React.useState("");
  const [includeSignature, setIncludeSignature] = React.useState(true);
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const [templates, setTemplates] = React.useState<
    Awaited<ReturnType<typeof listAdminMailTemplates>>
  >([]);

  React.useEffect(() => {
    listAdminMailTemplates()
      .then((rows) => setTemplates(rows.filter((t) => t.category !== "outreach")))
      .catch(() => setTemplates([]));
  }, []);

  /** Insère un modèle avec les variables remplies pour ce contact (le texte reste modifiable). */
  const applyTemplate = (templateId: string) => {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    const fullName = message.contact.name.trim();
    const [first = "", ...rest] = fullName.split(/\s+/);
    const ctx = {
      first_name: first,
      last_name: rest.join(" "),
      sender_name: accounts.find((a) => a.id === fromAccountId)?.displayName ?? "Volka Studio",
      // La signature du compte est ajoutée à l'envoi (case ci-dessous) : on évite le doublon.
      signature: "",
    };
    setBody(renderTemplateText(tpl.text_body, ctx).replace(/\n{3,}/g, "\n\n").trimEnd());
    if (tpl.subject.trim()) {
      setSubject(renderTemplateText(tpl.subject, ctx).trim());
    }
  };

  const send = async () => {
    if (!body.trim()) return;
    setSending(true);
    setError(null);

    const quoted = message.text
      ? `\n\n${message.date ? `Le ${new Date(message.date).toLocaleString("fr-FR")}, ` : ""}${displayName(message.from)} a écrit :\n${message.text
          .split("\n")
          .slice(0, 60)
          .map((line) => `> ${line}`)
          .join("\n")}`
      : "";

    try {
      const res = await replyToMail({
        data: {
          accountId: fromAccountId || null,
          to: message.contact.address,
          subject,
          text: `${body.trim()}${quoted}`,
          includeSignature,
          inReplyTo: message.messageId,
          references: message.references,
          inquiryId,
          prospectId,
        },
      });
      if (res.ok) {
        setDone(
          `Réponse envoyée à ${message.contact.address}.${inquiryId ? " Le brief est passé en « Répondu »." : ""}`,
        );
        window.dispatchEvent(new Event("volka:mail-changed"));
      } else {
        setError(res.error ?? "L'envoi a échoué.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "L'envoi a échoué.");
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div className="flex items-start gap-3 rounded-sm border border-green-500/30 bg-green-500/10 p-4 text-xs text-green-700 dark:text-green-400">
        <Send className="mt-0.5 size-4 shrink-0" />
        <span>{done}</span>
      </div>
    );
  }

  return (
    <section className="space-y-3 rounded-sm border border-border bg-card p-4 sm:p-6">
      <h3 className="font-display text-lg font-medium">
        Répondre à {displayName(message.contact)}
      </h3>
      <p className="break-all text-xs text-muted-foreground">À : {message.contact.address}</p>

      {accounts.length > 0 && (
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-medium text-muted-foreground">Envoyer depuis</label>
          <select
            value={fromAccountId}
            onChange={(e) => setFromAccountId(e.target.value)}
            className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.displayName ? `${a.displayName} <${a.email}>` : a.email}
              </option>
            ))}
          </select>
        </div>
      )}

      <input
        type="text"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        aria-label="Objet"
        className="h-11 w-full rounded-sm border border-border bg-background px-3 text-sm focus:border-gold focus:outline-none"
      />
      {templates.length > 0 && (
        <select
          value=""
          onChange={(e) => applyTemplate(e.target.value)}
          aria-label="Insérer un modèle"
          className="h-10 w-full rounded-sm border border-border bg-background px-3 text-xs sm:w-auto"
        >
          <option value="">Insérer un modèle…</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      )}
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={8}
        autoFocus
        aria-label="Votre réponse"
        placeholder="Votre réponse…"
        className="w-full rounded-sm border border-border bg-background p-3 text-base leading-relaxed focus:border-gold focus:outline-none sm:text-sm"
      />

      <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
        <input
          type="checkbox"
          checked={includeSignature}
          onChange={(e) => setIncludeSignature(e.target.checked)}
          className="size-4 accent-gold"
        />
        Ajouter la signature du compte sélectionné
      </label>

      {error && (
        <p className="flex items-start gap-2 text-xs text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          disabled={sending}
          className="h-11 rounded-sm border border-border bg-card px-5 text-sm font-medium text-foreground hover:border-gold disabled:opacity-50"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={() => void send()}
          disabled={sending || !body.trim() || !subject.trim()}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-sm bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {sending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4 text-gold" />
          )}
          {sending ? "Envoi…" : "Envoyer"}
        </button>
      </div>
    </section>
  );
}
