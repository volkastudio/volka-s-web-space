import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  CalendarClock,
  Check,
  Download,
  Globe,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldBan,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { listAdminMailAccounts } from "@/lib/admin/mail.functions";
import type { MailAccountSummary } from "@/lib/admin/mail-accounts.server";
import {
  addAdminProspectActivity,
  addAdminSuppressedDomain,
  commitProspectImport,
  deleteAdminProspects,
  getAdminProspectDetail,
  listAdminCountryRules,
  listAdminProspectBatches,
  listAdminProspects,
  listAdminSuppressedDomains,
  previewProspectImport,
  removeAdminSuppressedDomain,
  saveAdminCountryRule,
  saveAdminProspect,
  undoProspectImport,
} from "@/lib/outreach/prospects.functions";
import type {
  CountryRuleRow,
  ProspectActivityRow,
  ProspectImportPreviewItem,
  ProspectRow,
  SuppressedDomainRow,
} from "@/lib/outreach/prospects.server";
import {
  buildProspectCsvTemplate,
  parseProspectCsvText,
  type ParsedProspectRow,
} from "@/lib/outreach/prospect-csv";
import {
  COUNTRY_REGIME_META,
  PROSPECT_STATUSES,
  PROSPECT_STATUS_META,
  buildWhatsAppLink,
  type ProspectActivityKind,
  type ProspectStatus,
} from "@/lib/outreach/rules";
import { endOfToday, fromDateInput, inDays, toDateInput } from "@/lib/admin/crm";

export const Route = createFileRoute("/admin/prospects")({
  head: () => ({
    meta: [{ name: "robots", content: "noindex, nofollow" }, { title: "Prospects — Volka Admin" }],
  }),
  component: AdminProspectsPage,
});

function AdminProspectsPage() {
  const [tab, setTab] = React.useState<"list" | "import" | "compliance">("list");

  return (
    <div className="p-4 sm:p-6 md:p-10 lg:p-12 space-y-6">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-gold">Prospection</p>
        <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-light">
          Fichier de prospects
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-muted-foreground max-w-2xl">
          Contacts B2B ciblés, chronologie des échanges, import CSV avec contrôle des doublons et
          règles légales par pays.
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          {(
            [
              { id: "list", label: "Prospects", Icon: Users },
              { id: "import", label: "Import CSV", Icon: Upload },
              { id: "compliance", label: "Pays & Exclusions", Icon: Globe },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex h-10 items-center gap-2 rounded-sm px-4 text-xs font-medium uppercase tracking-[0.14em] transition-colors ${
                tab === item.id
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <item.Icon className="size-3.5" />
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "list" && <ProspectsListTab />}
      {tab === "import" && <ProspectImportTab />}
      {tab === "compliance" && <ComplianceTab />}
    </div>
  );
}

// ─── 1. Prospects List & Detail Timeline ────────────────────────────────────

function ProspectsListTab() {
  const [items, setItems] = React.useState<ProspectRow[]>([]);
  const [total, setTotal] = React.useState(0);
  const [accounts, setAccounts] = React.useState<MailAccountSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [countryFilter, setCountryFilter] = React.useState("all");
  const [dueOnly, setDueOnly] = React.useState(false);

  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [checked, setChecked] = React.useState<Set<string>>(new Set());
  const [deleting, setDeleting] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, accs] = await Promise.all([
        listAdminProspects({
          data: {
            status: statusFilter,
            country: countryFilter,
            search: searchTerm.trim(),
            dueOnly,
            endOfToday: endOfToday().toISOString(),
            limit: 100,
          },
        }),
        listAdminMailAccounts().catch(() => []),
      ]);
      setItems(res.items);
      setTotal(res.totalCount);
      setAccounts(accs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chargement impossible.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, countryFilter, searchTerm, dueOnly]);

  React.useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  const toggleChecked = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allChecked = items.length > 0 && items.every((p) => checked.has(p.id));
  const toggleAll = () =>
    setChecked(allChecked ? new Set() : new Set(items.map((p) => p.id)));

  const deleteChecked = async () => {
    const ids = [...checked];
    if (ids.length === 0) return;
    const ok = window.confirm(
      `Supprimer définitivement ${ids.length} prospect${ids.length > 1 ? "s" : ""} ?\n\nLeur chronologie et leurs envois programmés seront supprimés aussi. Cette action est irréversible.`,
    );
    if (!ok) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteAdminProspects({ data: { ids } });
      if (selectedId && checked.has(selectedId)) setSelectedId(null);
      setChecked(new Set());
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suppression impossible.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-center gap-2 rounded border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Rechercher nom, société, email, ville…"
              className="h-10 w-full rounded-sm border border-border bg-card pl-9 pr-3 text-xs focus:border-gold focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-sm border border-border bg-card px-3 text-xs"
          >
            <option value="all">Tous statuts</option>
            {PROSPECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PROSPECT_STATUS_META[s].label}
              </option>
            ))}
          </select>
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="h-10 rounded-sm border border-border bg-card px-3 text-xs"
          >
            <option value="all">Tous pays</option>
            <option value="FR">France (FR)</option>
            <option value="GB">Royaume-Uni (GB)</option>
            <option value="BE">Belgique (BE)</option>
            <option value="CH">Suisse (CH)</option>
            <option value="BJ">Bénin (BJ)</option>
            <option value="SN">Sénégal (SN)</option>
            <option value="CI">Côte d'Ivoire (CI)</option>
            <option value="TG">Togo (TG)</option>
          </select>
          <button
            type="button"
            onClick={() => setDueOnly((v) => !v)}
            className={`inline-flex h-10 items-center gap-1.5 rounded-sm px-3 text-xs font-medium ${
              dueOnly
                ? "bg-gold text-primary"
                : "border border-border bg-card text-muted-foreground"
            }`}
          >
            <CalendarClock className="size-3.5" /> À relancer
          </button>
        </div>

        <Button
          type="button"
          variant="volka"
          size="sm"
          onClick={() => {
            setCreating(true);
            setSelectedId(null);
          }}
        >
          <Plus className="size-3.5 mr-1" /> Ajouter un prospect
        </Button>
      </div>

      {creating && (
        <NewProspectForm
          accounts={accounts}
          onCancel={() => setCreating(false)}
          onCreated={(row) => {
            setCreating(false);
            setSelectedId(row.id);
            void load();
          }}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:items-start">
        <div className="overflow-hidden rounded-sm border border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5 text-xs text-muted-foreground">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={allChecked}
                onChange={toggleAll}
                disabled={items.length === 0}
                className="size-4 accent-[var(--gold)]"
                aria-label="Tout sélectionner"
              />
              {checked.size > 0
                ? `${checked.size} sélectionné${checked.size > 1 ? "s" : ""}`
                : `${total} prospect${total > 1 ? "s" : ""}`}
            </label>
            {checked.size > 0 && (
              <button
                type="button"
                onClick={() => void deleteChecked()}
                disabled={deleting}
                className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-destructive/40 px-3 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-60"
              >
                {deleting ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Trash2 className="size-3.5" />
                )}
                Supprimer la sélection
              </button>
            )}
          </div>
          {loading ? (
            <p className="flex items-center justify-center gap-2 p-10 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Chargement…
            </p>
          ) : items.length === 0 ? (
            <p className="p-10 text-center text-xs text-muted-foreground">
              Aucun prospect trouvé. Ajoutez-en un ou importez un fichier CSV.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((p) => {
                const fullName = `${p.first_name} ${p.last_name}`.trim() || p.email;
                const meta =
                  PROSPECT_STATUS_META[p.status as ProspectStatus] ?? PROSPECT_STATUS_META.new;
                return (
                  <li key={p.id} className="flex items-center">
                    <input
                      type="checkbox"
                      checked={checked.has(p.id)}
                      onChange={() => toggleChecked(p.id)}
                      className="ml-4 size-4 shrink-0 accent-[var(--gold)]"
                      aria-label={`Sélectionner ${fullName}`}
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedId(p.id)}
                      className={`flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30 ${
                        selectedId === p.id ? "bg-muted/50" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {fullName}
                          {p.company && (
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              · {p.company}
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {p.email} · {p.country} · source : {p.source}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div>
          {selectedId ? (
            <ProspectDetailPanel
              key={selectedId}
              prospectId={selectedId}
              accounts={accounts}
              onUpdated={() => void load()}
              onDeleted={() => {
                setSelectedId(null);
                void load();
              }}
            />
          ) : (
            <div className="hidden rounded-sm border border-dashed border-border p-10 text-center text-xs text-muted-foreground lg:block">
              Sélectionnez un prospect pour ouvrir sa fiche et sa chronologie.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function NewProspectForm({
  accounts,
  onCancel,
  onCreated,
}: {
  accounts: MailAccountSummary[];
  onCancel: () => void;
  onCreated: (row: ProspectRow) => void;
}) {
  const [email, setEmail] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [company, setCompany] = React.useState("");
  const [jobTitle, setJobTitle] = React.useState("");
  const [country, setCountry] = React.useState("FR");
  const [city, setCity] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [source, setSource] = React.useState("manual");
  const [customFirstLine, setCustomFirstLine] = React.useState("");
  const [preferredAccountId, setPreferredAccountId] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      const row = await saveAdminProspect({
        data: {
          email,
          firstName,
          lastName,
          company,
          jobTitle,
          country,
          city,
          phone: phone || null,
          source,
          customFirstLine,
          preferredAccountId: preferredAccountId || null,
        },
      });
      onCreated(row);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Création impossible.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-lg border border-gold/40 bg-card p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-border pb-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider">Nouveau prospect</h2>
        <button type="button" onClick={onCancel} className="text-xs text-muted-foreground">
          Annuler
        </button>
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email *"
          className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
        />
        <input
          type="text"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          placeholder="Prénom"
          className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
        />
        <input
          type="text"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          placeholder="Nom"
          className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
        />
        <input
          type="text"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          placeholder="Société"
          className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
        />
        <input
          type="text"
          value={jobTitle}
          onChange={(e) => setJobTitle(e.target.value)}
          placeholder="Poste"
          className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
        />
        <input
          type="text"
          required
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          placeholder="Pays (FR, GB…) *"
          className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
        />
        <input
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="Ville"
          className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
        />
        <input
          type="text"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Téléphone / WhatsApp"
          className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
        />
        <input
          type="text"
          required
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder="Source (linkedin, maps…) *"
          className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          type="text"
          value={customFirstLine}
          onChange={(e) => setCustomFirstLine(e.target.value)}
          placeholder="Première phrase personnalisée ({{première_phrase}})"
          className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
        />
        <select
          value={preferredAccountId}
          onChange={(e) => setPreferredAccountId(e.target.value)}
          className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
        >
          <option value="">Expéditeur attribué automatiquement</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.email}
            </option>
          ))}
        </select>
      </div>
      <div className="flex justify-end">
        <Button type="submit" variant="volka" size="sm" disabled={saving}>
          {saving ? (
            <Loader2 className="size-3.5 animate-spin mr-1" />
          ) : (
            <Check className="size-3.5 mr-1" />
          )}
          Créer le prospect
        </Button>
      </div>
    </form>
  );
}

const PRIORITY_LABELS = { hot: "Chaud", warm: "Tiède", cold: "Froid" } as const;
const LEGAL_BASIS_LABELS = {
  legitimate_interest: "Intérêt légitime (B2B)",
  consent: "Consentement",
  existing_client: "Client existant",
} as const;

const fieldClass = "h-10 w-full rounded-sm border border-border bg-background px-3 text-xs";

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
      {children}
    </span>
  );
}

/** Full edit form of an existing prospect (every field the file holds). */
function EditProspectForm({
  prospect,
  accounts,
  onCancel,
  onSaved,
}: {
  prospect: ProspectRow;
  accounts: MailAccountSummary[];
  onCancel: () => void;
  onSaved: (row: ProspectRow) => void;
}) {
  const [email, setEmail] = React.useState(prospect.email);
  const [firstName, setFirstName] = React.useState(prospect.first_name);
  const [lastName, setLastName] = React.useState(prospect.last_name);
  const [company, setCompany] = React.useState(prospect.company);
  const [jobTitle, setJobTitle] = React.useState(prospect.job_title);
  const [country, setCountry] = React.useState(prospect.country);
  const [city, setCity] = React.useState(prospect.city ?? "");
  const [phone, setPhone] = React.useState(prospect.phone ?? "");
  const [website, setWebsite] = React.useState(prospect.website ?? "");
  const [linkedinUrl, setLinkedinUrl] = React.useState(prospect.linkedin_url ?? "");
  const [instagram, setInstagram] = React.useState(prospect.instagram_handle ?? "");
  const [language, setLanguage] = React.useState<"fr" | "en">(
    prospect.language === "en" ? "en" : "fr",
  );
  const [sector, setSector] = React.useState(prospect.sector ?? "");
  const [companySize, setCompanySize] = React.useState(prospect.company_size ?? "");
  const [source, setSource] = React.useState(prospect.source);
  const [legalBasis, setLegalBasis] = React.useState(prospect.legal_basis);
  const [priority, setPriority] = React.useState(prospect.priority);
  const [tags, setTags] = React.useState((prospect.tags ?? []).join(", "));
  const [customFirstLine, setCustomFirstLine] = React.useState(prospect.custom_first_line);
  const [notes, setNotes] = React.useState(prospect.internal_notes ?? "");
  const [accountId, setAccountId] = React.useState(prospect.preferred_account_id ?? "");
  const [saving, setSaving] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      const row = await saveAdminProspect({
        data: {
          id: prospect.id,
          email: email.trim(),
          firstName,
          lastName,
          company,
          jobTitle,
          country,
          city: city || null,
          phone: phone || null,
          website: website || null,
          linkedinUrl: linkedinUrl || null,
          instagramHandle: instagram || null,
          language,
          sector: sector || null,
          companySize: companySize || null,
          source,
          legalBasis: legalBasis as keyof typeof LEGAL_BASIS_LABELS,
          priority: priority as keyof typeof PRIORITY_LABELS,
          tags: tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 20),
          customFirstLine,
          internalNotes: notes || null,
          preferredAccountId: accountId || null,
        },
      });
      onSaved(row);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-sm border border-gold/40 bg-card p-5">
      <div className="flex items-center justify-between border-b border-border pb-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider">Modifier le prospect</h2>
        <button type="button" onClick={onCancel} className="text-xs text-muted-foreground">
          Annuler
        </button>
      </div>
      {err && (
        <p role="alert" className="text-xs text-destructive">
          {err}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <FieldLabel>Email *</FieldLabel>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Prénom</FieldLabel>
          <input type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Nom</FieldLabel>
          <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Société</FieldLabel>
          <input type="text" value={company} onChange={(e) => setCompany(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Poste</FieldLabel>
          <input type="text" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Pays (FR, GB…) *</FieldLabel>
          <input type="text" required value={country} onChange={(e) => setCountry(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Ville</FieldLabel>
          <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Téléphone / WhatsApp</FieldLabel>
          <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Langue des emails</FieldLabel>
          <select value={language} onChange={(e) => setLanguage(e.target.value === "en" ? "en" : "fr")} className={fieldClass}>
            <option value="fr">Français</option>
            <option value="en">Anglais</option>
          </select>
        </label>
        <label>
          <FieldLabel>Site web</FieldLabel>
          <input type="text" value={website} onChange={(e) => setWebsite(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>LinkedIn</FieldLabel>
          <input type="text" value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Instagram</FieldLabel>
          <input type="text" value={instagram} onChange={(e) => setInstagram(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Secteur</FieldLabel>
          <input type="text" value={sector} onChange={(e) => setSector(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Taille de la société</FieldLabel>
          <input type="text" value={companySize} onChange={(e) => setCompanySize(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Source *</FieldLabel>
          <input type="text" required value={source} onChange={(e) => setSource(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <FieldLabel>Base légale</FieldLabel>
          <select value={legalBasis} onChange={(e) => setLegalBasis(e.target.value)} className={fieldClass}>
            {Object.entries(LEGAL_BASIS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <FieldLabel>Priorité</FieldLabel>
          <select value={priority} onChange={(e) => setPriority(e.target.value)} className={fieldClass}>
            {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <FieldLabel>Boîte d'envoi dédiée</FieldLabel>
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={fieldClass}>
            <option value="">Automatique</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.email}
              </option>
            ))}
          </select>
        </label>
        <label className="sm:col-span-2">
          <FieldLabel>Étiquettes (séparées par des virgules)</FieldLabel>
          <input type="text" value={tags} onChange={(e) => setTags(e.target.value)} className={fieldClass} />
        </label>
        <label className="sm:col-span-2">
          <FieldLabel>Première phrase personnalisée</FieldLabel>
          <input type="text" value={customFirstLine} onChange={(e) => setCustomFirstLine(e.target.value)} className={fieldClass} />
        </label>
        <label className="sm:col-span-2">
          <FieldLabel>Notes internes</FieldLabel>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className="w-full rounded-sm border border-border bg-background px-3 py-2 text-xs"
          />
        </label>
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={saving}>
          Annuler
        </Button>
        <Button type="submit" variant="volka" size="sm" disabled={saving}>
          {saving ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Check className="mr-1 size-3.5" />}
          Enregistrer
        </Button>
      </div>
    </form>
  );
}

function ProspectDetailPanel({
  prospectId,
  accounts,
  onUpdated,
  onDeleted,
}: {
  prospectId: string;
  accounts: MailAccountSummary[];
  onUpdated: () => void;
  onDeleted: () => void;
}) {
  const [prospect, setProspect] = React.useState<ProspectRow | null>(null);
  const [activity, setActivity] = React.useState<ProspectActivityRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [logKind, setLogKind] = React.useState<ProspectActivityKind>("note");
  const [logBody, setLogBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminProspectDetail({ data: { id: prospectId } });
      setProspect(res.prospect);
      setActivity(res.activity);
    } finally {
      setLoading(false);
    }
  }, [prospectId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  if (loading || !prospect) {
    return (
      <div className="rounded-sm border border-border bg-card p-6 text-xs text-muted-foreground">
        Chargement de la fiche…
      </div>
    );
  }

  const patchProspect = async (patch: Parameters<typeof saveAdminProspect>[0]["data"]) => {
    setBusy(true);
    setActionError(null);
    try {
      const updated = await saveAdminProspect({ data: patch });
      setProspect(updated);
      onUpdated();
      await load();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Modification impossible.");
    } finally {
      setBusy(false);
    }
  };

  const removeProspect = async () => {
    const name = `${prospect.first_name} ${prospect.last_name}`.trim() || prospect.email;
    const ok = window.confirm(
      `Supprimer définitivement ${name} ?\n\nSa chronologie et ses envois programmés seront supprimés aussi. Cette action est irréversible.`,
    );
    if (!ok) return;
    setBusy(true);
    setActionError(null);
    try {
      await deleteAdminProspects({ data: { ids: [prospect.id] } });
      onDeleted();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Suppression impossible.");
      setBusy(false);
    }
  };

  if (editing) {
    return (
      <EditProspectForm
        prospect={prospect}
        accounts={accounts}
        onCancel={() => setEditing(false)}
        onSaved={(row) => {
          setProspect(row);
          setEditing(false);
          onUpdated();
          void load();
        }}
      />
    );
  }

  const addLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logBody.trim()) return;
    setBusy(true);
    try {
      const item = await addAdminProspectActivity({
        data: { prospectId: prospect.id, kind: logKind, body: logBody.trim() },
      });
      setActivity((prev) => [item, ...prev]);
      setLogBody("");
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const waLink = buildWhatsAppLink(
    prospect.phone,
    `Bonjour ${prospect.first_name || ""}, c'est Volka Studio.`,
  );

  return (
    <div className="rounded-sm border border-border bg-card p-5 space-y-4">
      <div className="border-b border-border pb-3">
        <p className="text-base font-medium text-foreground">
          {`${prospect.first_name} ${prospect.last_name}`.trim() || prospect.email}
        </p>
        <p className="text-xs text-muted-foreground">
          {prospect.job_title ? `${prospect.job_title} · ` : ""}
          {prospect.company || "Société non renseignée"} ({prospect.country})
        </p>
        <p className="mt-1 text-xs font-mono text-foreground">{prospect.email}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {waLink && (
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-sm border border-pine/40 bg-pine/10 px-2.5 py-1 text-xs font-medium text-pine hover:bg-pine/20"
            >
              <MessageSquare className="size-3.5" /> Écrire sur WhatsApp
            </a>
          )}
          <button
            type="button"
            onClick={() => setEditing(true)}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-sm border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:border-gold disabled:opacity-60"
          >
            <Pencil className="size-3.5" /> Modifier
          </button>
          <button
            type="button"
            onClick={() => void removeProspect()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-sm border border-destructive/40 px-2.5 py-1 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-60"
          >
            <Trash2 className="size-3.5" /> Supprimer
          </button>
        </div>
        {actionError && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {actionError}
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Statut
          </label>
          <select
            value={prospect.status}
            disabled={busy}
            onChange={(e) =>
              void patchProspect({
                id: prospect.id,
                email: prospect.email,
                country: prospect.country,
                source: prospect.source,
                status: e.target.value as ProspectStatus,
              })
            }
            className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-2 text-xs"
          >
            {PROSPECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PROSPECT_STATUS_META[s].label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Boîte d'envoi dédiée
          </label>
          <select
            value={prospect.preferred_account_id ?? ""}
            disabled={busy}
            onChange={(e) =>
              void patchProspect({
                id: prospect.id,
                email: prospect.email,
                country: prospect.country,
                source: prospect.source,
                preferredAccountId: e.target.value || null,
              })
            }
            className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-2 text-xs"
          >
            <option value="">Automatique</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.email}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Follow-up date */}
      <div className="space-y-1.5">
        <label className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Prochaine relance
        </label>
        <div className="flex flex-wrap gap-1.5">
          <input
            type="date"
            value={toDateInput(prospect.follow_up_at)}
            onChange={(e) =>
              void patchProspect({
                id: prospect.id,
                email: prospect.email,
                country: prospect.country,
                source: prospect.source,
                followUpAt: fromDateInput(e.target.value),
              })
            }
            className="h-9 rounded-sm border border-border bg-background px-2 text-xs"
          />
          {[
            { label: "Demain", days: 1 },
            { label: "+3 j", days: 3 },
            { label: "+7 j", days: 7 },
          ].map((b) => (
            <button
              key={b.label}
              type="button"
              onClick={() =>
                void patchProspect({
                  id: prospect.id,
                  email: prospect.email,
                  country: prospect.country,
                  source: prospect.source,
                  followUpAt: inDays(b.days),
                })
              }
              className="h-9 rounded-sm border border-border px-2.5 text-xs hover:border-gold"
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {/* Log activity */}
      <form onSubmit={addLog} className="space-y-2 border-t border-border pt-3">
        <div className="flex gap-1.5">
          {(["note", "call", "whatsapp", "email", "meeting"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setLogKind(k)}
              className={`h-8 rounded-sm px-2.5 text-[11px] capitalize ${
                logKind === k
                  ? "bg-primary text-primary-foreground"
                  : "border border-border text-muted-foreground"
              }`}
            >
              {k === "note"
                ? "Note"
                : k === "call"
                  ? "Appel"
                  : k === "whatsapp"
                    ? "WhatsApp"
                    : k === "email"
                      ? "Email"
                      : "RDV"}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={logBody}
            onChange={(e) => setLogBody(e.target.value)}
            placeholder="Consigner un échange ou une note…"
            className="h-9 flex-1 rounded-sm border border-border bg-background px-3 text-xs"
          />
          <Button type="submit" variant="volka" size="sm" disabled={busy || !logBody.trim()}>
            Ajouter
          </Button>
        </div>
      </form>

      {/* Timeline */}
      <div className="border-t border-border pt-3 space-y-2">
        <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Chronologie ({activity.length})
        </p>
        <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {activity.map((ev) => (
            <li key={ev.id} className="rounded-sm bg-muted/40 px-3 py-2 text-xs">
              <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                <span className="uppercase font-semibold">{ev.kind}</span>
                <span>
                  {new Date(ev.created_at).toLocaleString("fr-FR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </span>
              </div>
              <p className="mt-1 text-foreground">{ev.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ─── 2. CSV Import + Undo Tab ───────────────────────────────────────────────

function ProspectImportTab() {
  const [csvText, setCsvText] = React.useState("");
  const [filename, setFilename] = React.useState("prospects.csv");
  const [defaultSource, setDefaultSource] = React.useState("");
  const [defaultCountry, setDefaultCountry] = React.useState("FR");
  const [parsed, setParsed] = React.useState<ParsedProspectRow[]>([]);
  const [preview, setPreview] = React.useState<{
    items: ProspectImportPreviewItem[];
    readyCount: number;
    duplicateCount: number;
    clientCount: number;
    suppressedCount: number;
    invalidCount: number;
  } | null>(null);
  const [batches, setBatches] = React.useState<
    Array<{
      id: string;
      filename: string;
      row_count: number;
      imported_count: number;
      skipped_count: number;
      created_at: string;
      undone_at: string | null;
    }>
  >([]);
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const loadBatches = React.useCallback(async () => {
    const rows = await listAdminProspectBatches();
    setBatches(rows);
  }, []);

  React.useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  const downloadTemplate = () => {
    const blob = new Blob([buildProspectCsvTemplate()], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modele-prospects-volka.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result ?? ""));
    reader.readAsText(file, "utf-8");
  };

  const handleAnalyze = async () => {
    const rows = parseProspectCsvText(csvText, {
      ...(defaultSource ? { source: defaultSource } : {}),
      ...(defaultCountry ? { country: defaultCountry } : {}),
    });
    setParsed(rows);
    setBusy(true);
    try {
      const res = await previewProspectImport({ data: { rows } });
      setPreview(res);
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    if (parsed.length === 0) return;
    setBusy(true);
    try {
      const res = await commitProspectImport({ data: { filename, rows: parsed } });
      setFeedback(
        `Import terminé : ${res.importedCount} importé(s), ${res.skippedCount} ignoré(s).`,
      );
      setPreview(null);
      setCsvText("");
      setParsed([]);
      await loadBatches();
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async (batchId: string) => {
    if (!window.confirm("Annuler cet import et supprimer les prospects créés par ce lot ?")) return;
    setBusy(true);
    try {
      const res = await undoProspectImport({ data: { batchId } });
      setFeedback(`Import annulé : ${res.deletedCount} prospect(s) retiré(s).`);
      await loadBatches();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      {feedback && (
        <div className="rounded border border-gold/30 bg-gold/10 p-3 text-xs text-foreground">
          {feedback}
        </div>
      )}

      <div className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider">
            Importer un fichier CSV
          </h2>
          <button
            type="button"
            onClick={downloadTemplate}
            className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-border px-3 text-xs hover:border-gold"
          >
            <Download className="size-3.5" /> Modèle CSV
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFile}
            className="text-xs file:mr-3 file:rounded-sm file:border-0 file:bg-primary file:px-3 file:py-2 file:text-xs file:text-primary-foreground"
          />
          <input
            type="text"
            value={defaultSource}
            onChange={(e) => setDefaultSource(e.target.value)}
            placeholder="Source par défaut (ex: linkedin)"
            className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
          />
          <input
            type="text"
            value={defaultCountry}
            onChange={(e) => setDefaultCountry(e.target.value)}
            placeholder="Pays par défaut (ex: FR)"
            className="h-10 rounded-sm border border-border bg-background px-3 text-xs"
          />
        </div>

        <textarea
          rows={6}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder="Ou collez directement les lignes CSV ici (séparateur , ou ;)…"
          className="w-full rounded-sm border border-border bg-background p-3 font-mono text-xs"
        />

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="volka"
            size="sm"
            disabled={busy || !csvText.trim()}
            onClick={() => void handleAnalyze()}
          >
            {busy ? <Loader2 className="size-3.5 animate-spin mr-1" /> : null}
            Vérifier les doublons
          </Button>
        </div>
      </div>

      {preview && (
        <div className="rounded-lg border border-gold/40 bg-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-3 text-xs">
              <span className="font-semibold text-emerald-600">{preview.readyCount} prêt(s)</span>
              <span className="text-muted-foreground">{preview.duplicateCount} doublon(s)</span>
              <span className="text-gold-ink">{preview.clientCount} client(s) existant(s)</span>
              <span className="text-destructive">{preview.suppressedCount} supprimé(s)</span>
              <span className="text-destructive">{preview.invalidCount} invalide(s)</span>
            </div>
            <Button
              type="button"
              variant="volka"
              size="sm"
              disabled={busy || preview.readyCount === 0}
              onClick={() => void handleCommit()}
            >
              Importer {preview.readyCount} prospect(s)
            </Button>
          </div>

          <div className="max-h-72 overflow-y-auto border-t border-border pt-3">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] uppercase text-muted-foreground">
                  <th className="py-1.5">Ligne</th>
                  <th>Email</th>
                  <th>Pays</th>
                  <th>Source</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {preview.items.slice(0, 100).map((row) => (
                  <tr key={row.lineNumber}>
                    <td className="py-1.5">{row.lineNumber}</td>
                    <td className="font-mono">{row.email}</td>
                    <td>{row.country}</td>
                    <td>{row.source}</td>
                    <td
                      className={
                        row.status === "ready" ? "text-emerald-600" : "text-muted-foreground"
                      }
                    >
                      {row.status === "ready" ? "Prêt" : row.note}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {batches.length > 0 && (
        <div className="rounded-lg border border-border bg-card p-5 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider">Historique des imports</h3>
          <ul className="divide-y divide-border text-xs">
            {batches.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-medium">{b.filename}</p>
                  <p className="text-muted-foreground">
                    {b.imported_count} importé(s), {b.skipped_count} ignoré(s) ·{" "}
                    {new Date(b.created_at).toLocaleString("fr-FR")}
                    {b.undone_at ? " · Annulé" : ""}
                  </p>
                </div>
                {!b.undone_at && b.imported_count > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleUndo(b.id)}
                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-border px-2.5 text-xs hover:border-destructive hover:text-destructive"
                  >
                    <RotateCcw className="size-3.5" /> Annuler cet import
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ─── 3. Country Rules & Suppressed Domains Tab ──────────────────────────────

function ComplianceTab() {
  const [rules, setRules] = React.useState<CountryRuleRow[]>([]);
  const [domains, setDomains] = React.useState<SuppressedDomainRow[]>([]);
  const [newDomain, setNewDomain] = React.useState("");
  const [newCode, setNewCode] = React.useState("");
  const [newName, setNewName] = React.useState("");

  const load = React.useCallback(async () => {
    const [r, d] = await Promise.all([listAdminCountryRules(), listAdminSuppressedDomains()]);
    setRules(r);
    setDomains(d);
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-lg border border-border bg-card p-5 space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider">Règles légales par pays</h2>
        <p className="text-[11px] text-muted-foreground">
          Une campagne bloque automatiquement les pays marqués « Accord préalable requis » (sans
          consentement explicite) ou « Interdit ».
        </p>

        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {rules.map((r) => (
            <div
              key={r.country_code}
              className="flex items-center justify-between gap-3 rounded-sm border border-border p-3 text-xs"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {r.country_name} ({r.country_code})
                </p>
                <p className="text-[11px] text-muted-foreground">{r.note}</p>
              </div>
              <select
                value={r.regime}
                onChange={async (e) => {
                  await saveAdminCountryRule({
                    data: {
                      countryCode: r.country_code,
                      countryName: r.country_name,
                      regime: e.target.value as "allowed" | "consent_required" | "forbidden",
                      note: r.note,
                    },
                  });
                  await load();
                }}
                className={`h-8 shrink-0 rounded-sm border px-2 text-[11px] font-medium ${
                  COUNTRY_REGIME_META[r.regime as keyof typeof COUNTRY_REGIME_META]?.badge ?? ""
                }`}
              >
                <option value="allowed">Autorisé (B2B)</option>
                <option value="consent_required">Accord requis</option>
                <option value="forbidden">Interdit</option>
              </select>
            </div>
          ))}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newCode.trim() || !newName.trim()) return;
            await saveAdminCountryRule({
              data: {
                countryCode: newCode.trim(),
                countryName: newName.trim(),
                regime: "consent_required",
                note: "Ajouté depuis le back office",
              },
            });
            setNewCode("");
            setNewName("");
            await load();
          }}
          className="flex gap-2 border-t border-border pt-3"
        >
          <input
            type="text"
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            placeholder="Code (ex: LU)"
            className="h-9 w-24 rounded-sm border border-border bg-background px-2 text-xs uppercase"
          />
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nom du pays"
            className="h-9 flex-1 rounded-sm border border-border bg-background px-3 text-xs"
          />
          <Button type="submit" variant="volka" size="sm">
            Ajouter
          </Button>
        </form>
      </section>

      <section className="rounded-lg border border-border bg-card p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
          <ShieldBan className="size-4 text-terracotta" /> Domaines à ne jamais contacter
        </h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newDomain.trim()) return;
            await addAdminSuppressedDomain({
              data: { domain: newDomain.trim(), reason: "manual" },
            });
            setNewDomain("");
            await load();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
            placeholder="exemple-concurrent.com"
            className="h-9 flex-1 rounded-sm border border-border bg-background px-3 text-xs"
          />
          <Button type="submit" variant="volka" size="sm">
            Bloquer
          </Button>
        </form>

        <ul className="divide-y divide-border text-xs">
          {domains.length === 0 ? (
            <li className="py-6 text-center text-muted-foreground">Aucun domaine bloqué.</li>
          ) : (
            domains.map((d) => (
              <li key={d.domain} className="flex items-center justify-between py-2.5">
                <span className="font-mono">{d.domain}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await removeAdminSuppressedDomain({ data: { domain: d.domain } });
                    await load();
                  }}
                  className="text-destructive hover:underline"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}
