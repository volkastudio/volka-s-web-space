import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Check,
  FileText,
  Loader2,
  Mail,
  Monitor,
  PenLine,
  Plus,
  Send,
  Smartphone,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { MailAccountsManager } from "@/components/admin/mail-accounts-manager";
import {
  deleteAdminMailSignature,
  deleteAdminMailTemplate,
  listAdminMailAccounts,
  listAdminMailSignatures,
  listAdminMailTemplates,
  saveAdminMailSignature,
  saveAdminMailTemplate,
  sendTestMailTemplate,
} from "@/lib/admin/mail.functions";
import type {
  MailAccountSummary,
  MailSignatureRow,
  MailTemplateRow,
} from "@/lib/admin/mail-accounts.server";
import { renderTemplateText } from "@/lib/outreach/rules";

export const Route = createFileRoute("/admin/mail-settings")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Réglages mail — Volka Admin" },
    ],
  }),
  component: AdminMailSettingsPage,
});

function AdminMailSettingsPage() {
  const [tab, setTab] = React.useState<"accounts" | "signatures" | "templates">("accounts");

  return (
    <div className="p-4 sm:p-6 md:p-10 lg:p-12 space-y-6">
      <div className="border-b border-border pb-6">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-gold">
          Prospection & Messagerie
        </p>
        <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-light">Réglages mail</h1>
        <p className="mt-1.5 text-xs sm:text-sm text-muted-foreground max-w-2xl">
          Configurez vos boîtes d'envoi @volkastudio.com, leurs signatures et vos modèles d'emails
          avec aperçu mobile et ordinateur.
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          {(
            [
              { id: "accounts", label: "Boîtes mail", Icon: Mail },
              { id: "signatures", label: "Signatures", Icon: PenLine },
              { id: "templates", label: "Modèles", Icon: FileText },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex h-10 items-center gap-2 rounded-sm px-4 text-sm font-medium transition-colors ${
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

      {tab === "accounts" && (
        <div className="max-w-4xl">
          <MailAccountsManager />
        </div>
      )}
      {tab === "signatures" && <SignaturesTab />}
      {tab === "templates" && <TemplatesTab />}
    </div>
  );
}

// ─── Signatures Tab ─────────────────────────────────────────────────────────

function SignaturesTab() {
  const [signatures, setSignatures] = React.useState<MailSignatureRow[]>([]);
  const [accounts, setAccounts] = React.useState<MailAccountSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editing, setEditing] = React.useState<{
    id?: string;
    accountId: string;
    name: string;
    textBody: string;
    htmlBody: string;
    isDefault: boolean;
  } | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [sigs, accs] = await Promise.all([listAdminMailSignatures(), listAdminMailAccounts()]);
      setSignatures(sigs);
      setAccounts(accs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chargement impossible.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      await saveAdminMailSignature({
        data: {
          ...(editing.id ? { id: editing.id } : {}),
          accountId: editing.accountId || null,
          name: editing.name,
          textBody: editing.textBody,
          htmlBody: editing.htmlBody,
          isDefault: editing.isDefault,
        },
      });
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          La signature d'une boîte s'ajoute à vos réponses depuis cette adresse et remplace{" "}
          <code>{"{{signature}}"}</code> dans les séquences de prospection.
        </p>
        <Button
          type="button"
          variant="volka"
          size="sm"
          onClick={() =>
            setEditing({
              accountId: accounts[0]?.id ?? "",
              name: "Signature Volka",
              textBody: "Durock — Volka Studio\nhttps://volkastudio.com",
              htmlBody:
                '<p><strong>Durock</strong> — Volka Studio<br><a href="https://volkastudio.com">volkastudio.com</a></p>',
              isDefault: true,
            })
          }
        >
          <Plus className="size-3.5 mr-1" /> Nouvelle signature
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {error}
        </div>
      )}

      {editing && (
        <form
          onSubmit={handleSave}
          className="rounded-lg border border-gold/40 bg-card p-5 space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-medium text-muted-foreground">Nom *</label>
              <input
                type="text"
                required
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="mt-1 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground">
                Boîte associée
              </label>
              <select
                value={editing.accountId}
                onChange={(e) => setEditing({ ...editing, accountId: e.target.value })}
                className="mt-1 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm"
              >
                <option value="">Toutes les boîtes (par défaut)</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.email}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="text-[11px] font-medium text-muted-foreground">
              Version texte simple
            </label>
            <textarea
              rows={4}
              value={editing.textBody}
              onChange={(e) => setEditing({ ...editing, textBody: e.target.value })}
              className="mt-1 w-full rounded-sm border border-border bg-background p-3 text-xs font-mono"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-muted-foreground">Version HTML</label>
            <textarea
              rows={4}
              value={editing.htmlBody}
              onChange={(e) => setEditing({ ...editing, htmlBody: e.target.value })}
              className="mt-1 w-full rounded-sm border border-border bg-background p-3 text-xs font-mono"
            />
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">Aperçu (version HTML)</p>
            <iframe
              title="Aperçu signature"
              sandbox=""
              srcDoc={`<!doctype html><html><body style="margin:0;padding:12px;background:#fff;color:#111;font:14px/1.55 system-ui,sans-serif;">${
                editing.htmlBody.trim() || `<pre style="font:inherit;white-space:pre-wrap;margin:0">${escapeText(editing.textBody)}</pre>`
              }</body></html>`}
              className="mt-1 h-24 w-full rounded border border-border bg-white"
            />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={editing.isDefault}
              onChange={(e) => setEditing({ ...editing, isDefault: e.target.checked })}
              className="size-4 accent-gold"
            />
            Signature par défaut pour cette boîte
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3 text-xs text-muted-foreground"
            >
              Annuler
            </button>
            <Button type="submit" variant="volka" size="sm" disabled={saving}>
              {saving ? (
                <Loader2 className="size-3.5 animate-spin mr-1" />
              ) : (
                <Check className="size-3.5 mr-1" />
              )}
              Enregistrer
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-xs text-muted-foreground">Chargement…</p>
      ) : signatures.length === 0 ? (
        <p className="rounded border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
          Aucune signature enregistrée.
        </p>
      ) : (
        <div className="space-y-2">
          {signatures.map((sig) => (
            <div
              key={sig.id}
              className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{sig.name}</span>
                  {sig.is_default && (
                    <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-semibold text-gold-ink">
                      Par défaut
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {accounts.find((a) => a.id === sig.account_id)?.email ?? "Toutes les boîtes"}
                </p>
                <pre className="mt-2 whitespace-pre-wrap text-xs text-foreground/80">
                  {sig.text_body}
                </pre>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      id: sig.id,
                      accountId: sig.account_id ?? "",
                      name: sig.name,
                      textBody: sig.text_body,
                      htmlBody: sig.html_body,
                      isDefault: sig.is_default,
                    })
                  }
                  className="h-9 rounded-sm border border-border px-2.5 text-xs hover:border-gold"
                >
                  Éditer
                </button>
                <button
                  type="button"
                  aria-label={`Supprimer la signature ${sig.name}`}
                  onClick={async () => {
                    if (!window.confirm(`Supprimer la signature « ${sig.name} » ?`)) return;
                    try {
                      await deleteAdminMailSignature({ data: { id: sig.id } });
                      await load();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Suppression impossible.");
                    }
                  }}
                  className="h-9 rounded-sm border border-border px-2.5 text-xs text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Templates Tab (HTML + Text + Mobile/Desktop Preview + Test Send) ────────

function escapeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const TEMPLATE_VARIABLES = [
  "prénom",
  "nom",
  "société",
  "poste",
  "ville",
  "première_phrase",
  "lien_site",
  "lien_audit",
  "signature",
] as const;

const SAMPLE_PREVIEW_CTX = {
  signature: "Durock\nVolka Studio",
  first_name: "Camille",
  last_name: "Laurent",
  company: "Atelier Exemple",
  job_title: "Fondatrice",
  city: "Lyon",
  country: "FR",
  custom_first_line: "J'ai vu votre dernière réalisation à Lyon.",
  site_url: "https://volkastudio.com",
  audit_url: "https://volkastudio.com/audit",
  sender_name: "Durock — Volka Studio",
};

function TemplatesTab() {
  const [templates, setTemplates] = React.useState<MailTemplateRow[]>([]);
  const [accounts, setAccounts] = React.useState<MailAccountSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editing, setEditing] = React.useState<{
    id?: string;
    name: string;
    category: "outreach" | "reply" | "proposal" | "follow_up";
    language: "fr" | "en";
    subject: string;
    textBody: string;
    htmlBody: string;
  } | null>(null);
  const [previewDevice, setPreviewDevice] = React.useState<"desktop" | "mobile">("desktop");
  const [testAccountId, setTestAccountId] = React.useState("");
  const [testRecipient, setTestRecipient] = React.useState("");
  const [sendingTest, setSendingTest] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [lastField, setLastField] = React.useState<"subject" | "textBody" | "htmlBody">(
    "textBody",
  );

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [tpls, accs] = await Promise.all([listAdminMailTemplates(), listAdminMailAccounts()]);
      setTemplates(tpls);
      setAccounts(accs);
      if (!testAccountId && accs[0]) setTestAccountId(accs[0].id);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Chargement impossible.");
    } finally {
      setLoading(false);
    }
  }, [testAccountId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setFeedback(null);
    try {
      await saveAdminMailTemplate({ data: editing });
      setEditing(null);
      setFeedback("Modèle enregistré.");
      await load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  const insertVariable = (name: string) => {
    if (!editing) return;
    const token = `{{${name}}}`;
    setEditing({ ...editing, [lastField]: `${editing[lastField]}${token}` });
  };

  const handleSendTest = async () => {
    if (!editing || !testRecipient.trim()) return;
    setSendingTest(true);
    setFeedback(null);
    try {
      await sendTestMailTemplate({
        data: {
          accountId: testAccountId || null,
          recipientEmail: testRecipient.trim(),
          subject: editing.subject,
          textBody: editing.textBody,
          htmlBody: editing.htmlBody,
        },
      });
      setFeedback(`Email de test envoyé à ${testRecipient.trim()}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Échec de l'envoi test.");
    } finally {
      setSendingTest(false);
    }
  };

  const renderedPreviewHtml = editing
    ? editing.htmlBody.trim()
      ? renderTemplateText(editing.htmlBody, SAMPLE_PREVIEW_CTX)
      : `<pre style="font-family:system-ui,sans-serif;white-space:pre-wrap;font-size:14px;line-height:1.55;">${escapeText(renderTemplateText(editing.textBody, SAMPLE_PREVIEW_CTX))}</pre>`
    : "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground max-w-xl">
          Modèles réutilisables pour vos réponses et vos séquences. Cliquez sur une variable pendant
          l'édition pour l'insérer dans le champ actif.
        </p>
        <Button
          type="button"
          variant="volka"
          size="sm"
          onClick={() =>
            setEditing({
              name: "Nouveau modèle",
              category: "outreach",
              language: "fr",
              subject: "{{société}} — question rapide",
              textBody:
                "Bonjour {{prénom}},\n\n{{première_phrase}}\n\nDécouvrez notre approche : {{lien_site}}\n\nBien à vous,\n{{signature}}",
              htmlBody: "",
            })
          }
        >
          <Plus className="size-3.5 mr-1" /> Nouveau modèle
        </Button>
      </div>

      {feedback && (
        <div className="rounded border border-gold/30 bg-gold/10 px-3 py-2 text-xs text-foreground">
          {feedback}
        </div>
      )}

      {editing && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleSave}
            className="rounded-lg border border-gold/40 bg-card p-5 space-y-4"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="text-[11px] font-medium text-muted-foreground">
                  Nom du modèle *
                </label>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="mt-1 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground">Catégorie</label>
                <select
                  value={editing.category}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      category: e.target.value as "outreach" | "reply" | "proposal" | "follow_up",
                    })
                  }
                  className="mt-1 h-10 w-full rounded-sm border border-border bg-background px-2 text-sm"
                >
                  <option value="outreach">Prospection</option>
                  <option value="follow_up">Relance</option>
                  <option value="proposal">Proposition HTML</option>
                  <option value="reply">Réponse type</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                Langue
                <select
                  value={editing.language}
                  onChange={(e) =>
                    setEditing({ ...editing, language: e.target.value as "fr" | "en" })
                  }
                  className="h-7 rounded-sm border border-border bg-background px-1.5 text-xs"
                >
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                </select>
              </label>
              <span className="mx-1 self-center text-[11px] text-muted-foreground">Variables :</span>
              {TEMPLATE_VARIABLES.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => insertVariable(v)}
                  className="h-7 rounded-sm border border-border px-2 font-mono text-[11px] hover:border-gold"
                >
                  {`{{${v}}}`}
                </button>
              ))}
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground">Objet *</label>
              <input
                type="text"
                required
                value={editing.subject}
                onFocus={() => setLastField("subject")}
                onChange={(e) => setEditing({ ...editing, subject: e.target.value })}
                className="mt-1 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground">
                Corps texte simple (recommandé pour la prospection à froid)
              </label>
              <textarea
                rows={7}
                value={editing.textBody}
                onFocus={() => setLastField("textBody")}
                onChange={(e) => setEditing({ ...editing, textBody: e.target.value })}
                className="mt-1 w-full rounded-sm border border-border bg-background p-3 text-xs font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground">
                Corps HTML (facultatif — idéal pour propositions et suivis clients)
              </label>
              <textarea
                rows={6}
                value={editing.htmlBody}
                onFocus={() => setLastField("htmlBody")}
                onChange={(e) => setEditing({ ...editing, htmlBody: e.target.value })}
                placeholder="<p>Bonjour {{prénom}},</p>..."
                className="mt-1 w-full rounded-sm border border-border bg-background p-3 text-xs font-mono"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-3 text-xs text-muted-foreground"
              >
                Fermer
              </button>
              <Button type="submit" variant="volka" size="sm" disabled={saving}>
                {saving ? (
                  <Loader2 className="size-3.5 animate-spin mr-1" />
                ) : (
                  <Check className="size-3.5 mr-1" />
                )}
                Enregistrer
              </Button>
            </div>
          </form>

          {/* Preview + Test Send */}
          <div className="rounded-lg border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider">Aperçu en direct</p>
                <p className="text-[11px] text-muted-foreground">
                  Objet : {renderTemplateText(editing.subject, SAMPLE_PREVIEW_CTX)}
                </p>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewDevice("desktop")}
                  className={`inline-flex h-8 items-center gap-1 rounded-sm px-2.5 text-xs ${
                    previewDevice === "desktop"
                      ? "bg-primary text-primary-foreground"
                      : "border border-border"
                  }`}
                >
                  <Monitor className="size-3.5" /> Ordi
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice("mobile")}
                  className={`inline-flex h-8 items-center gap-1 rounded-sm px-2.5 text-xs ${
                    previewDevice === "mobile"
                      ? "bg-primary text-primary-foreground"
                      : "border border-border"
                  }`}
                >
                  <Smartphone className="size-3.5" /> Mobile
                </button>
              </div>
            </div>

            <div className="flex justify-center bg-muted/40 p-4 rounded-sm">
              <iframe
                title="Aperçu modèle"
                sandbox=""
                srcDoc={`<!doctype html><html><body style="margin:0;padding:16px;background:#fff;color:#111;font:14px/1.55 system-ui,sans-serif;">${renderedPreviewHtml}</body></html>`}
                style={{ width: previewDevice === "mobile" ? 375 : "100%", height: 280 }}
                className="rounded border border-border bg-white transition-all"
              />
            </div>

            <div className="border-t border-border pt-3 space-y-2">
              <p className="text-xs font-medium">Envoyer un email de test</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select
                  value={testAccountId}
                  onChange={(e) => setTestAccountId(e.target.value)}
                  className="h-9 rounded-sm border border-border bg-background px-2 text-xs"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.email}
                    </option>
                  ))}
                </select>
                <input
                  type="email"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  placeholder="vous@volkastudio.com"
                  className="h-9 flex-1 rounded-sm border border-border bg-background px-3 text-xs"
                />
                <Button
                  type="button"
                  variant="volka"
                  size="sm"
                  disabled={sendingTest || !testRecipient.trim()}
                  onClick={() => void handleSendTest()}
                >
                  {sendingTest ? (
                    <Loader2 className="size-3.5 animate-spin mr-1" />
                  ) : (
                    <Send className="size-3.5 mr-1" />
                  )}
                  Tester
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-xs text-muted-foreground">Chargement…</p>
      ) : templates.length === 0 ? (
        <p className="rounded border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
          Aucun modèle enregistré.
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card p-4"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{tpl.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {tpl.category} · {tpl.language.toUpperCase()} · {tpl.subject}
                </p>
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      id: tpl.id,
                      name: tpl.name,
                      category: tpl.category as "outreach" | "reply" | "proposal" | "follow_up",
                      language: tpl.language as "fr" | "en",
                      subject: tpl.subject,
                      textBody: tpl.text_body,
                      htmlBody: tpl.html_body,
                    })
                  }
                  className="h-9 rounded-sm border border-border px-2.5 text-xs hover:border-gold"
                >
                  Éditer
                </button>
                <button
                  type="button"
                  aria-label={`Supprimer le modèle ${tpl.name}`}
                  onClick={async () => {
                    if (!window.confirm(`Supprimer le modèle « ${tpl.name} » ?`)) return;
                    try {
                      await deleteAdminMailTemplate({ data: { id: tpl.id } });
                      await load();
                    } catch (err) {
                      setFeedback(err instanceof Error ? err.message : "Suppression impossible.");
                    }
                  }}
                  className="h-9 rounded-sm border border-border px-2.5 text-xs text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
