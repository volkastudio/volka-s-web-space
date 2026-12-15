import * as React from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import {
  Save,
  Plus,
  Trash2,
  Loader2,
  ArrowLeft,
  Eye,
  ExternalLink,
  CheckCircle2,
  X,
  Upload,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { PRODUCT_ICON_LABELS } from "@/components/product/product-icons";
import {
  getAdminProduct,
  getAdminProducts,
  getAdminProductContacts,
  saveProduct,
  deleteProduct,
} from "@/lib/sales/sales.functions";
import {
  resolvePageConfig,
  DEFAULT_SALES_PAGE_CONFIG,
  PAGE_ICONS,
  type SalesPageConfig,
  type ProductPageContent,
  type PageItem,
  type PageIcon,
  type CaptureMode,
} from "@/lib/sales/sales-config";
import { signUpload } from "@/lib/admin/cases.functions";
import { optimizeImageForWeb, putToSignedUrl } from "@/lib/admin/storage-upload";
import { suggestedAmount } from "@/lib/sales/display-currency";

const searchSchema = z.object({
  id: z.string().uuid().optional(),
});

export const Route = createFileRoute("/admin/sales/editor")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Éditeur de page produit — Volka Admin" },
    ],
  }),
  loader: async ({ location }) => {
    const search = location.search as { id?: string };
    if (search.id) {
      let product: any = null;
      try {
        product = await getAdminProduct({ data: { id: search.id } });
      } catch {
        const products = await getAdminProducts();
        product = (products as unknown as ProductFormState[]).find(
          (p: any) => p.id === search.id
        ) ?? null;
      }
      let contacts: ContactRow[] = [];
      try {
        contacts = (await getAdminProductContacts({ data: { productId: search.id } })) as ContactRow[];
      } catch {
        // table not migrated yet: the editor still works
      }
      return { product: product ?? null, contacts };
    }
    return { product: null, contacts: [] as ContactRow[] };
  },
  component: AdminSalesEditorPage,
});

interface ContactRow {
  id: string;
  created_at: string;
  email: string;
  name: string | null;
  region_key: string | null;
  marketing_consent: boolean;
  source_tag: string | null;
}

interface RegionRow {
  region_key: string;
  label_fr: string;
  label_en: string;
  checkout_url: string;
  platform_name: string;
  sort_order: number;
  is_active: boolean;
}

interface ProductFormState {
  id?: string;
  slug: string;
  title: string;
  headline: string;
  cover_image: string;
  description: string;
  features: string[];
  faq: { q: string; a: string }[];
  status: "draft" | "published" | "archived";
  trigger_keyword: string;
  page_config: SalesPageConfig;
  regions: RegionRow[];
}

// One Chariow link covers every country (Chariow picks card, Apple Pay, Google Pay or Mobile Money).
const DEFAULT_REGION: RegionRow = {
  region_key: "monde",
  label_fr: "Monde",
  label_en: "Worldwide",
  checkout_url: "",
  platform_name: "chariow",
  sort_order: 0,
  is_active: true,
};

const EMPTY_PRODUCT: ProductFormState = {
  slug: "",
  title: "",
  headline: "",
  cover_image: "",
  description: "",
  features: [""],
  faq: [{ q: "", a: "" }],
  status: "draft",
  trigger_keyword: "",
  page_config: DEFAULT_SALES_PAGE_CONFIG,
  regions: [DEFAULT_REGION],
};

const CURRENCIES = ["XOF", "EUR", "USD", "XAF", "GBP", "CAD"] as const;

const fieldClass = "bg-soft-paper border-pine/20 text-sm";
const selectClass =
  "w-full h-9 px-3 rounded-md bg-warm-ivory border border-pine/20 text-sm text-forest-black focus:outline-none";

/** Derive public media URL from storage path */
function getMediaPublicUrl(path: string): string {
  const supabaseUrl =
    (typeof import.meta !== "undefined" &&
      (import.meta as any).env?.VITE_SUPABASE_URL) ||
    "";
  return `${supabaseUrl}/storage/v1/object/public/media/${path}`;
}

function detectPlatform(url: string): string {
  const value = url.toLowerCase();
  if (value.includes("chariow")) return "chariow";
  if (value.includes("whop")) return "whop";
  return "autre";
}

function Section({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-warm-ivory border border-pine/10 rounded-xl p-6 space-y-5">
      <div className="flex items-start justify-between gap-3 border-b border-pine/10 pb-3">
        <div>
          <h2 className="font-semibold text-forest-black text-sm uppercase tracking-wider">{title}</h2>
          {hint && <p className="text-[11px] text-forest-black/50 mt-1">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label className="text-xs font-medium text-forest-black/70">{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-forest-black/50">{hint}</p>}
    </div>
  );
}

/** Icon + short label rows (highlights and reassurance lines). */
function IconListEditor({
  items,
  max,
  placeholder,
  onChange,
}: {
  items: PageItem[];
  max: number;
  placeholder: string;
  onChange: (items: PageItem[]) => void;
}) {
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex items-center gap-2">
          <select
            value={item.icon}
            onChange={(e) =>
              onChange(items.map((it, idx) => (idx === i ? { ...it, icon: e.target.value as PageIcon } : it)))
            }
            aria-label="Icône"
            className="h-9 w-40 shrink-0 px-2 rounded-md bg-warm-ivory border border-pine/20 text-xs text-forest-black focus:outline-none"
          >
            {PAGE_ICONS.map((icon) => (
              <option key={icon} value={icon}>
                {PRODUCT_ICON_LABELS[icon]}
              </option>
            ))}
          </select>
          <Input
            value={item.label}
            onChange={(e) =>
              onChange(items.map((it, idx) => (idx === i ? { ...it, label: e.target.value } : it)))
            }
            placeholder={placeholder}
            className={`${fieldClass} flex-1`}
          />
          <button
            type="button"
            onClick={() => onChange(items.filter((_, idx) => idx !== i))}
            aria-label="Retirer"
            className="p-1.5 text-forest-black/30 hover:text-terracotta"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
      {items.length < max && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange([...items, { icon: "check", label: "" }])}
          className="text-xs h-7 border-pine/20"
        >
          <Plus className="size-3 mr-1" /> Ajouter
        </Button>
      )}
    </div>
  );
}

function AdminSalesEditorPage() {
  const { product: initialProduct, contacts } = Route.useLoaderData() as {
    product: any;
    contacts: ContactRow[];
  };
  const navigate = useNavigate();

  const [form, setForm] = React.useState<ProductFormState>(() => {
    if (initialProduct) {
      const rawRegions = (initialProduct.product_regions ?? initialProduct.regions ?? []) as any[];
      return {
        id: initialProduct.id,
        slug: initialProduct.slug ?? "",
        title: initialProduct.title ?? "",
        headline: initialProduct.headline ?? "",
        cover_image: initialProduct.cover_image ?? "",
        description: initialProduct.description ?? "",
        features: (initialProduct.features as string[])?.length ? initialProduct.features : [""],
        faq: (initialProduct.faq as { q: string; a: string }[])?.length
          ? initialProduct.faq
          : [{ q: "", a: "" }],
        status: initialProduct.status ?? "draft",
        trigger_keyword: initialProduct.trigger_keyword ?? "",
        page_config: resolvePageConfig(initialProduct.page_config),
        regions: rawRegions.length
          ? [...rawRegions]
              .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
              .map((r: any) => ({
                region_key: r.region_key ?? "",
                label_fr: r.label_fr ?? "",
                label_en: r.label_en ?? r.label_fr ?? "",
                checkout_url: r.checkout_url ?? "",
                platform_name: r.platform_name ?? "chariow",
                sort_order: r.sort_order ?? 0,
                is_active: r.is_active ?? true,
              }))
          : [DEFAULT_REGION],
      };
    }
    return EMPTY_PRODUCT;
  });

  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  // Image upload state (cover + second picture)
  const [uploading, setUploading] = React.useState<"cover" | "scene" | "previews" | null>(null);
  const [imageError, setImageError] = React.useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = React.useState(false);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const freeFileInputRef = React.useRef<HTMLInputElement>(null);
  const coverInputRef = React.useRef<HTMLInputElement>(null);
  const sceneInputRef = React.useRef<HTMLInputElement>(null);
  const previewInputRef = React.useRef<HTMLInputElement>(null);

  const update = <K extends keyof ProductFormState>(key: K, value: ProductFormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const config = form.page_config;
  const page = config.page;

  const updateConfig = (patch: Partial<Omit<SalesPageConfig, "capture" | "page">>) =>
    setForm((f) => ({ ...f, page_config: { ...f.page_config, ...patch } }));
  const updatePage = (patch: Partial<ProductPageContent>) =>
    setForm((f) => ({
      ...f,
      page_config: { ...f.page_config, page: { ...f.page_config.page, ...patch } },
    }));
  const updateCapture = (patch: Partial<SalesPageConfig["capture"]>) =>
    setForm((f) => ({
      ...f,
      page_config: { ...f.page_config, capture: { ...f.page_config.capture, ...patch } },
    }));
  const updateFree = (patch: Partial<SalesPageConfig["free"]>) =>
    setForm((f) => ({
      ...f,
      page_config: { ...f.page_config, free: { ...f.page_config.free, ...patch } },
    }));

  // Switching a page to "free" also fixes the texts that only make sense for a paid product, but only
  // where they still hold the default wording (anything already customised is left alone).
  const toggleFree = (enabled: boolean) =>
    setForm((f) => {
      const c = f.page_config;
      if (!enabled) return { ...f, page_config: { ...c, free: { ...c.free, enabled: false } } };
      const trustIsDefault =
        c.page.trust.length === 2 &&
        c.page.trust[0]?.label === "Paiement sécurisé" &&
        c.page.trust[1]?.label === "Accès immédiat";
      return {
        ...f,
        page_config: {
          ...c,
          cta_label: c.cta_label === "Acheter maintenant" ? "Recevoir gratuitement" : c.cta_label,
          free: { ...c.free, enabled: true },
          page: {
            ...c.page,
            badge: c.page.badge === "Produit digital" ? "Document gratuit" : c.page.badge,
            price: null,
            compare_price: null,
            payment_note: "",
            trust: trustIsDefault
              ? [
                  { icon: "download", label: "Téléchargement immédiat" },
                  { icon: "check", label: "Gratuit, sans paiement" },
                ]
              : c.page.trust,
          },
          capture: {
            ...c.capture,
            title:
              c.capture.title === "Où devons-nous vous écrire ?"
                ? "Où envoyons-nous le document ?"
                : c.capture.title,
            button_label:
              c.capture.button_label === "Continuer" ? "Recevoir le document" : c.capture.button_label,
            ask_name: true,
            consent_label:
              c.capture.consent_label ||
              "Oui, je veux recevoir les conseils et nouveautés de Volka Studio par email.",
          },
        },
      };
    });

  const uploadFreeFile = async (file: File) => {
    setFileError(null);
    setUploadingFile(true);
    try {
      const { signedUrl, path } = await signUpload({
        data: { filename: file.name, contentType: file.type },
      });
      const res = await putToSignedUrl(signedUrl, file, file.type || "application/octet-stream");
      if (!res.ok) throw new Error(`Envoi refusé (${res.status}). Collez plutôt un lien.`);
      updateFree({ file_url: getMediaPublicUrl(path) });
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "Erreur lors de l'envoi du fichier.");
    } finally {
      setUploadingFile(false);
    }
  };

  // ── Payment link (single Chariow link) ──
  const primaryRegion = form.regions[0] ?? DEFAULT_REGION;
  const extraRegions = Math.max(0, form.regions.length - 1);
  const setCheckoutUrl = (value: string) =>
    update("regions", [
      { ...primaryRegion, checkout_url: value, platform_name: detectPlatform(value), is_active: true },
      ...form.regions.slice(1),
    ]);
  const looksLikeWidgetCode = /<\s*(div|script)/i.test(primaryRegion.checkout_url);

  // ── Contacts export ──
  const exportContactsCsv = () => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = contacts.map((c) =>
      [
        c.created_at,
        c.email,
        c.name ?? "",
        c.region_key ?? "",
        c.marketing_consent ? "oui" : "non",
        c.source_tag ?? "",
      ].map(esc).join(",")
    );
    const csv = [["date", "email", "prenom", "region", "consentement_marketing", "source"].join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `contacts-${form.slug || "page"}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Features (checklist of the "Contenu" tab)
  const addFeature = () => update("features", [...form.features, ""]);
  const removeFeature = (i: number) =>
    update("features", form.features.filter((_, idx) => idx !== i));
  const editFeature = (i: number, v: string) =>
    update("features", form.features.map((f, idx) => (idx === i ? v : f)));

  // FAQ
  const addFaq = () => update("faq", [...form.faq, { q: "", a: "" }]);
  const removeFaq = (i: number) => update("faq", form.faq.filter((_, idx) => idx !== i));
  const editFaq = (i: number, field: "q" | "a", v: string) =>
    update("faq", form.faq.map((f, idx) => (idx === i ? { ...f, [field]: v } : f)));

  // ── Image upload ──
  const uploadImage = async (original: File, target: "cover" | "scene" | "previews") => {
    // Product card 1200 px, scene 1920 px, previews 1600 px (long side), as WebP.
    const file = await optimizeImageForWeb(
      original,
      target === "cover" ? 1200 : target === "scene" ? 1920 : 1600,
    );
    setImageError(null);
    setUploading(target);
    try {
      const { signedUrl, path } = await signUpload({
        data: { filename: file.name, contentType: file.type },
      });
      const res = await putToSignedUrl(signedUrl, file, file.type || "application/octet-stream");
      if (!res.ok) throw new Error(`Upload failed (${res.status})`);
      const publicUrl = getMediaPublicUrl(path);
      if (target === "cover") update("cover_image", publicUrl);
      else if (target === "scene") updatePage({ scene_image: publicUrl });
      else
        setForm((f) => ({
          ...f,
          page_config: {
            ...f.page_config,
            page: {
              ...f.page_config.page,
              previews: [...f.page_config.page.previews, publicUrl].slice(0, 4),
            },
          },
        }));
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Erreur lors de l'upload.");
    } finally {
      setUploading(null);
    }
  };

  // Called as a function (not used as <Component />) so the file input keeps its identity between renders.
  const renderImagePicker = ({
    target,
    value,
    onClear,
    inputRef,
    height,
  }: {
    target: "cover" | "scene" | "previews";
    value: string;
    onClear: () => void;
    inputRef: React.RefObject<HTMLInputElement | null>;
    height: string;
  }) => (
    <div>
      {value ? (
        <div className={`relative group rounded-lg overflow-hidden border border-pine/20 bg-soft-paper ${height}`}>
          <img src={value} alt="" className="w-full h-full object-contain" />
          <div className="absolute inset-0 bg-forest-black/0 group-hover:bg-forest-black/40 transition-all flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="px-3 py-1.5 bg-warm-ivory text-xs font-medium text-forest-black rounded-md shadow"
            >
              Changer
            </button>
            <button
              type="button"
              onClick={onClear}
              className="px-3 py-1.5 bg-terracotta text-white text-xs font-medium rounded-md shadow"
            >
              Supprimer
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files[0];
            if (file) void uploadImage(file, target);
          }}
          onClick={() => inputRef.current?.click()}
          className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed border-pine/25 rounded-lg bg-soft-paper/60 hover:border-pine/50 hover:bg-soft-paper cursor-pointer transition-all ${height}`}
        >
          {uploading === target ? (
            <Loader2 className="size-6 animate-spin text-pine/60" />
          ) : (
            <>
              <Upload className="size-5 text-pine/50" />
              <span className="text-xs text-forest-black/50 text-center px-4">
                Glissez une image ou cliquez pour parcourir
                <br />
                <span className="text-[11px] text-forest-black/35">WebP, PNG, JPG — max 5 MB</span>
              </span>
            </>
          )}
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void uploadImage(file, target);
          e.target.value = "";
        }}
      />
    </div>
  );

  const handleSave = async () => {
    setError(null);

    const regions = form.regions
      .filter((r) => r.checkout_url.trim())
      .map((r, i) => ({ ...r, sort_order: i }));

    if (config.free.enabled) {
      if (form.status === "published" && !config.free.file_url.trim()) {
        setError("Ajoutez le fichier ou son lien avant de publier ce produit gratuit.");
        return;
      }
    } else if (form.status === "published" && regions.length === 0) {
      setError("Ajoutez le lien de paiement Chariow avant de publier la page.");
      return;
    }
    if (looksLikeWidgetCode) {
      setError("Collez le lien de paiement (https://…), pas le code du widget.");
      return;
    }

    setSaving(true);
    try {
      await saveProduct({
        data: {
          id: form.id,
          slug: form.slug,
          title: form.title,
          headline: form.headline,
          cover_image: form.cover_image || undefined,
          description: form.description,
          features: form.features.map((f) => f.trim()).filter(Boolean),
          faq: form.faq.filter((f) => f.q || f.a),
          status: form.status,
          trigger_keyword: form.trigger_keyword || undefined,
          page_config: form.page_config,
          regions,
        },
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de la sauvegarde.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!form.id) return;
    if (!window.confirm(`Supprimer définitivement « ${form.title} » ? Cette action est irréversible.`)) return;
    setDeleting(true);
    try {
      await deleteProduct({ data: { id: form.id } });
      navigate({ to: "/admin/sales" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de la suppression.");
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <a
            href="/admin/sales/"
            aria-label="Retour"
            className="p-2 rounded-md hover:bg-pine/10 text-forest-black/60 hover:text-forest-black transition-colors"
          >
            <ArrowLeft className="size-5" />
          </a>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-light text-forest-black">
              {form.id ? "Modifier la page produit" : "Nouvelle page produit"}
            </h1>
            {form.slug && (
              <p className="text-xs text-forest-black/50 font-mono">/tools/{form.slug}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {form.slug && form.status === "published" && (
            <a
              href={`/tools/${form.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 text-xs text-forest-black/60 hover:text-terracotta px-2.5 py-1.5 rounded border border-pine/20 bg-soft-paper/60 active:scale-95"
            >
              <Eye className="size-3.5" /> Voir la page
            </a>
          )}

          <select
            value={form.status}
            onChange={(e) => update("status", e.target.value as "draft" | "published" | "archived")}
            aria-label="Statut"
            className="h-9 px-3 rounded-md bg-warm-ivory border border-pine/20 text-xs text-forest-black focus:outline-none"
          >
            <option value="draft">Brouillon</option>
            <option value="published">Publié</option>
            <option value="archived">Archivé</option>
          </select>

          <Button
            onClick={handleSave}
            disabled={saving}
            className={`text-xs px-4 min-h-[38px] active:scale-95 ${saved ? "bg-mint text-forest-black" : "bg-pine hover:bg-pine/90 text-paper"}`}
          >
            {saving ? (
              <Loader2 className="size-3.5 animate-spin mr-1" />
            ) : saved ? (
              <CheckCircle2 className="size-3.5 mr-1" />
            ) : (
              <Save className="size-3.5 mr-1" />
            )}
            {saving ? "Enregistrement..." : saved ? "Enregistré !" : "Enregistrer"}
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-md bg-terracotta/10 border border-terracotta/30 text-sm text-terracotta">
          {error}
        </div>
      )}
      {form.status !== "published" && (
        <p className="text-[11px] text-forest-black/50 -mt-3">
          La page n'est visible qu'une fois le statut sur « Publié ».
        </p>
      )}

      {/* ── 1. Produit ── */}
      <Section title="Produit" hint="Le titre et la phrase sous le titre, en haut de la page.">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Titre *">
            <Input
              value={form.title}
              onChange={(e) => update("title", e.target.value)}
              placeholder="ex: Agent IA WhatsApp"
              className={fieldClass}
            />
          </Field>
          <Field label="Adresse de la page *">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-forest-black/50 font-mono">/tools/</span>
              <Input
                value={form.slug}
                onChange={(e) =>
                  update("slug", e.target.value.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""))
                }
                placeholder="agent-ia-whatsapp"
                className={`${fieldClass} font-mono`}
              />
            </div>
          </Field>
        </div>

        <Field
          label="Sous-titre *"
          hint="Une phrase : ce que le produit permet d'obtenir. Sert aussi d'aperçu quand le lien est partagé."
        >
          <Input
            value={form.headline}
            onChange={(e) => update("headline", e.target.value)}
            placeholder="ex: Répondez à vos clients sur WhatsApp 24h/24, sans y passer vos journées."
            className={fieldClass}
          />
        </Field>

        <Field
          label="Style du haut de page"
          hint="Carte : fond vert et carte blanche avec le produit en 3D (utilise « Image du produit »). Photo : grande photo pleine largeur avec un bandeau sombre (utilise « Image de scène »). Gardez le même style sur tous les produits, ou testez les deux."
        >
          <select
            value={page.hero_style}
            onChange={(e) => updatePage({ hero_style: e.target.value === "photo" ? "photo" : "card" })}
            aria-label="Style du haut de page"
            className={selectClass}
          >
            <option value="card">Carte : fond vert, produit 3D sur carte blanche</option>
            <option value="photo">Photo : scène pleine largeur et bandeau sombre</option>
          </select>
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field
            label="Image du produit (style Carte)"
            hint="Le document en 3D, vu de loin, sur fond blanc pur (#FFFFFF). Choisissez le format paysage 3:2 dans votre générateur (ne l'écrivez pas seulement dans le texte). Le produit doit occuper moins de la moitié de la largeur, avec beaucoup de blanc autour : la carte le recadre toujours entièrement. Pas de détourage nécessaire."
          >
            {renderImagePicker({
              target: "cover",
              value: form.cover_image,
              onClear: () => update("cover_image", ""),
              inputRef: coverInputRef,
              height: "h-44",
            })}
            <Input
              value={form.cover_image}
              onChange={(e) => update("cover_image", e.target.value)}
              placeholder="ou collez une URL https://..."
              className="bg-soft-paper border-pine/15 text-xs font-mono"
            />
            <details className="rounded-md border border-pine/15 bg-soft-paper/60 p-3 text-[11px] leading-relaxed text-forest-black/70">
              <summary className="cursor-pointer font-medium text-forest-black/80">
                Modèle à générer : produit 3D sur fond blanc
              </summary>
              <p className="mt-2 select-all rounded bg-warm-ivory p-2 font-mono">
                Wide shot, camera far away. A single [OBJECT] with the title « [TITLE] » on its cover in an
                elegant cream serif, deep forest green cover with one small gold detail, shown in a slight
                three-quarter angle, the whole object fully visible and never cropped. The object is small in the
                frame: it fills only about 40% of the image width, centered, with a large empty white margin on all
                four sides. No shadow of any kind, no reflection, nothing under or behind it. Pure white #FFFFFF seamless background, no
                gradient, no floor line, no props. Clean studio lighting, photorealistic. Landscape 3:2 format. No
                people, no hands, no extra text.
              </p>
              <p className="mt-2">
                Remplacez [OBJECT] : « hardcover guide book », « tablet showing a dashboard », « smartphone showing a
                chat »… Gardez toujours la même formulation et le même réglage de format (3:2) pour que tous vos produits se ressemblent. Si le résultat est trop serré (gros plan), ajoutez : « pull the camera back, the object fills only 35% of the frame ».
                Pour les aperçus de l'intérieur, utilisez de vraies captures de vos pages.
              </p>
            </details>
          </Field>
          <Field
            label="Image de scène (style Photo)"
            hint="Le produit posé dans une scène large, format paysage 16:9 (réglez-le dans votre générateur), environ 2400 × 1350 px. La page recadre l'image : sur téléphone on voit surtout le centre, sur ordinateur le texte passe à gauche. Le sujet doit donc rester petit, vers 60 % de la largeur, avec beaucoup d'espace vide autour. Sans image de scène, l'image du produit est utilisée."
          >
            {renderImagePicker({
              target: "scene",
              value: page.scene_image,
              onClear: () => updatePage({ scene_image: "" }),
              inputRef: sceneInputRef,
              height: "h-44",
            })}
            <Input
              value={page.scene_image}
              onChange={(e) => updatePage({ scene_image: e.target.value })}
              placeholder="ou collez une URL https://..."
              className="bg-soft-paper border-pine/15 text-xs font-mono"
            />
            <details className="rounded-md border border-pine/15 bg-soft-paper/60 p-3 text-[11px] leading-relaxed text-forest-black/70">
              <summary className="cursor-pointer font-medium text-forest-black/80">
                Modèle à générer : scène pleine largeur
              </summary>
              <p className="mt-2 select-all rounded bg-warm-ivory p-2 font-mono">
                Wide establishing photograph, camera far back. A single [OBJECT] with the title « [TITLE] » on its
                cover, resting upright on a warm wooden desk next to a smartphone showing a chat and a small green
                plant, deep forest green wall behind, soft window light from the upper right. The whole object is
                visible and small in the frame: it fills only about 20% of the image width and sits at 60% across and
                slightly below the vertical center. Large calm empty areas on the left, above and below it. Shallow
                depth of field, premium editorial style, photorealistic. Landscape 16:9 format. No people, no extra
                text, no logos.
              </p>
              <p className="mt-2">
                Même [OBJECT] et même titre que l'image du produit, pour que les deux styles montrent le même objet. Les générateurs d'images zooment souvent : si le produit est trop grand, régénérez avec « the object fills only 15% of the frame ».
              </p>
            </details>
          </Field>
          <Field
            label="Mot-clé déclencheur (mémo interne)"
            hint="Le mot que les abonnés commentent pour recevoir le lien, si vous en utilisez un."
          >
            <Input
              value={form.trigger_keyword}
              onChange={(e) => update("trigger_keyword", e.target.value)}
              placeholder="ex: AGENT"
              className={`${fieldClass} font-mono`}
            />
          </Field>
        </div>
        {imageError && <p className="text-[11px] text-terracotta">{imageError}</p>}
      </Section>

      {/* ── 2. Paiement ── */}
      <Section
        title="Paiement (Chariow)"
        hint="Un seul lien suffit : Chariow propose carte, Apple Pay, Google Pay et Mobile Money selon le pays du visiteur."
      >
        <Field
          label="Lien de paiement *"
          hint="Dans Chariow : copiez le lien du produit, qui se termine par /checkout. N'utilisez pas le code « widget »."
        >
          <div className="flex items-center gap-1.5">
            <Input
              value={primaryRegion.checkout_url}
              onChange={(e) => setCheckoutUrl(e.target.value)}
              placeholder="https://votre-boutique.mychariow.com/votre-produit/checkout"
              className={`${fieldClass} font-mono text-xs flex-1`}
            />
            {primaryRegion.checkout_url && !looksLikeWidgetCode && (
              <a
                href={primaryRegion.checkout_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Tester le lien"
                title="Tester le lien"
                className="p-2 text-forest-black/40 hover:text-terracotta"
              >
                <ExternalLink className="size-4" />
              </a>
            )}
          </div>
          {looksLikeWidgetCode && (
            <p className="text-[11px] text-terracotta">
              Ceci ressemble au code du widget. Collez plutôt le lien du produit (https://…/checkout).
            </p>
          )}
        </Field>

        {extraRegions > 0 && (
          <div className="flex items-start gap-3 rounded-md border border-ochre/40 bg-ochre/10 p-3 text-xs text-forest-black/80">
            <AlertTriangle className="size-4 shrink-0 text-ochre mt-0.5" />
            <div className="space-y-2">
              <p>
                Cette page avait {extraRegions + 1} liens par région. La nouvelle page n'utilise que le premier
                ci-dessus ; les {extraRegions} autre{extraRegions > 1 ? "s" : ""} ne sont plus proposé
                {extraRegions > 1 ? "s" : ""} aux visiteurs.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => update("regions", [primaryRegion])}
                className="text-xs h-7 border-pine/30"
              >
                Supprimer les autres liens
              </Button>
            </div>
          </div>
        )}
      </Section>

      {/* ── 3. Prix et arguments de vente ── */}
      <Section
        title="Prix et arguments"
        hint="Ce que le visiteur voit à côté du bouton d'achat. Le prix doit être le même que dans Chariow."
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Prix">
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={page.price ?? ""}
              onChange={(e) => updatePage({ price: e.target.value === "" ? null : Number(e.target.value) })}
              placeholder="29990"
              className={fieldClass}
            />
          </Field>
          <Field label="Ancien prix (barré)" hint="Facultatif. Doit être plus élevé que le prix.">
            <Input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={page.compare_price ?? ""}
              onChange={(e) =>
                updatePage({ compare_price: e.target.value === "" ? null : Number(e.target.value) })
              }
              placeholder="49990"
              className={fieldClass}
            />
          </Field>
          <Field label="Devise" hint="Le prix est affiché dans cette devise. XOF/XAF s'écrivent FCFA.">
            <select
              value={page.currency}
              onChange={(e) => updatePage({ currency: e.target.value })}
              className={selectClass}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="space-y-3 rounded-md border border-pine/15 bg-soft-paper/60 p-4">
          <div>
            <p className="text-xs font-medium text-forest-black/80">Prix pour l'Europe et l'Amérique du Nord (facultatif)</p>
            <p className="mt-1 text-[11px] leading-relaxed text-forest-black/55">
              Les visiteurs d'Europe voient des euros, ceux des États-Unis et du Canada des dollars. Écrivez ici le
              montant exact que Chariow affiche à l'achat dans cette devise : la page l'affiche tel quel, sans « ≈ ».
              Laissez vide pour une conversion automatique approximative (écrite avec « ≈ »). Le chiffre en gris est
              la suggestion calculée.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Field label="Prix en EUR (€)">
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={page.price_eur ?? ""}
                onChange={(e) =>
                  updatePage({ price_eur: e.target.value === "" ? null : Number(e.target.value) })
                }
                placeholder={String(suggestedAmount(page.price, page.currency, "EUR") ?? "")}
                className={fieldClass}
              />
            </Field>
            <Field label="Ancien prix EUR">
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={page.compare_price_eur ?? ""}
                onChange={(e) =>
                  updatePage({ compare_price_eur: e.target.value === "" ? null : Number(e.target.value) })
                }
                placeholder={String(suggestedAmount(page.compare_price, page.currency, "EUR") ?? "")}
                className={fieldClass}
              />
            </Field>
            <Field label="Prix en USD ($)">
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={page.price_usd ?? ""}
                onChange={(e) =>
                  updatePage({ price_usd: e.target.value === "" ? null : Number(e.target.value) })
                }
                placeholder={String(suggestedAmount(page.price, page.currency, "USD") ?? "")}
                className={fieldClass}
              />
            </Field>
            <Field label="Ancien prix USD">
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={page.compare_price_usd ?? ""}
                onChange={(e) =>
                  updatePage({ compare_price_usd: e.target.value === "" ? null : Number(e.target.value) })
                }
                placeholder={String(suggestedAmount(page.compare_price, page.currency, "USD") ?? "")}
                className={fieldClass}
              />
            </Field>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Étiquette au-dessus du titre">
            <Input
              value={page.badge}
              onChange={(e) => updatePage({ badge: e.target.value })}
              placeholder="Produit digital"
              className={fieldClass}
            />
          </Field>
          <Field label="Carte sur l'image" hint="ex: Guide PDF · 38 pages. Vide = pas de carte.">
            <Input
              value={page.format_badge}
              onChange={(e) => updatePage({ format_badge: e.target.value })}
              placeholder="Guide PDF · 38 pages"
              className={fieldClass}
            />
          </Field>
          <Field
            label="Nombre de téléchargements"
            hint="Écrivez le chiffre exact (127) ou un palier (+40). Affiché sous forme « +40 téléchargements ». N'indiquez que des chiffres réels. Vide = masqué."
            className="sm:col-span-2"
          >
            <Input
              value={page.downloads}
              onChange={(e) => updatePage({ downloads: e.target.value })}
              placeholder="+40"
              maxLength={24}
              className={`${fieldClass} sm:max-w-xs`}
            />
          </Field>
        </div>

        <Field
          label="Points forts (3 maximum)"
          hint="Une icône et quelques mots chacun, juste avant le bouton d'achat. Courts : 5 mots environ."
        >
          <IconListEditor
            items={page.highlights}
            max={3}
            placeholder="ex: Réponses automatiques 24h/24"
            onChange={(highlights) => updatePage({ highlights })}
          />
        </Field>

        <Field label="Lignes de réassurance (3 max affichées)" hint="Dans la bande sous le haut de page : paiement sécurisé, accès immédiat…">
          <IconListEditor
            items={page.trust}
            max={3}
            placeholder="ex: Paiement sécurisé"
            onChange={(trust) => updatePage({ trust })}
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Texte du bouton d'achat">
            <Input
              value={config.cta_label}
              onChange={(e) => updateConfig({ cta_label: e.target.value })}
              placeholder="Acheter maintenant"
              className={fieldClass}
            />
          </Field>
          <Field label="Lien sous le bouton" hint="Fait défiler jusqu'au contenu. S'affiche seulement s'il y a un contenu.">
            <Input
              value={page.secondary_label}
              onChange={(e) => updatePage({ secondary_label: e.target.value })}
              placeholder="Voir le contenu"
              className={fieldClass}
            />
          </Field>
          <Field label="Petite ligne sur les moyens de paiement" className="sm:col-span-2">
            <Input
              value={page.payment_note}
              onChange={(e) => updatePage({ payment_note: e.target.value })}
              placeholder="Mobile Money, carte bancaire, Apple Pay et Google Pay selon votre pays."
              className={fieldClass}
            />
          </Field>
          <Field
            label="Garantie (facultatif)"
            hint="N'écrivez une garantie que si vous la proposez vraiment dans Chariow."
            className="sm:col-span-2"
          >
            <Input
              value={page.guarantee}
              onChange={(e) => updatePage({ guarantee: e.target.value })}
              placeholder="ex: Satisfait ou remboursé sous 7 jours"
              className={fieldClass}
            />
          </Field>
        </div>
      </Section>

      {/* ── 4. Contenu (onglets) ── */}
      <Section
        title="Contenu de la page"
        hint="La section sous l'en-tête, avec ses onglets Contenu / Avantages / Détails. Un onglet vide n'apparaît pas."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Titre de la section">
            <Input
              value={page.contents_title}
              onChange={(e) => updatePage({ contents_title: e.target.value })}
              placeholder="Ce que contient ce produit"
              className={fieldClass}
            />
          </Field>
          <Field
            label="Aperçus de l'intérieur (4 max)"
            hint="Pages du guide ou écrans de l'outil, en portrait 3:4. Affichés sous l'en-tête, en éventail quand il y en a trois. Utilisez de vraies captures."
            className="sm:col-span-2"
          >
            <div className="flex flex-wrap gap-3">
              {page.previews.map((src, i) => (
                <div key={src} className="relative">
                  <img
                    src={src}
                    alt=""
                    className="h-28 w-[5.25rem] rounded border border-pine/20 bg-soft-paper object-cover"
                  />
                  <button
                    type="button"
                    aria-label="Retirer l'aperçu"
                    onClick={() => updatePage({ previews: page.previews.filter((_, idx) => idx !== i) })}
                    className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-terracotta text-white shadow"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
              {page.previews.length < 4 && (
                <button
                  type="button"
                  onClick={() => previewInputRef.current?.click()}
                  className="flex h-28 w-[5.25rem] flex-col items-center justify-center gap-1 rounded border-2 border-dashed border-pine/25 bg-soft-paper/60 text-[11px] text-forest-black/50 hover:border-pine/50"
                >
                  {uploading === "previews" ? (
                    <Loader2 className="size-5 animate-spin" />
                  ) : (
                    <>
                      <Upload className="size-4" />
                      Ajouter
                    </>
                  )}
                </button>
              )}
            </div>
            <input
              ref={previewInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={async (e) => {
                const files = Array.from(e.target.files ?? []).slice(0, 4 - page.previews.length);
                e.target.value = "";
                for (const file of files) await uploadImage(file, "previews");
              }}
            />
          </Field>
        </div>

        <Field label="Texte d'introduction (onglet Contenu)" hint="Facultatif. Contexte, public visé, format livré.">
          <Textarea
            rows={3}
            value={form.description}
            onChange={(e) => update("description", e.target.value)}
            placeholder="Ce guide s'adresse aux commerçants qui reçoivent beaucoup de messages WhatsApp…"
            className={fieldClass}
          />
        </Field>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium text-forest-black/70">Liste à cocher (onglet Contenu)</Label>
            <Button type="button" variant="outline" size="sm" onClick={addFeature} className="text-xs h-7 border-pine/20">
              <Plus className="size-3 mr-1" /> Ajouter
            </Button>
          </div>
          {form.features.map((f, i) => (
            <div key={i} className="flex items-center gap-2">
              <CheckCircle2 className="size-4 text-mint shrink-0" />
              <Input
                value={f}
                onChange={(e) => editFeature(i, e.target.value)}
                placeholder={`Élément ${i + 1}...`}
                className={`${fieldClass} flex-1`}
              />
              {form.features.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeFeature(i)}
                  aria-label="Retirer"
                  className="p-1 text-forest-black/30 hover:text-terracotta"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium text-forest-black/70">Avantages (onglet Avantages)</Label>
            {page.benefits.length < 8 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => updatePage({ benefits: [...page.benefits, { title: "", text: "" }] })}
                className="text-xs h-7 border-pine/20"
              >
                <Plus className="size-3 mr-1" /> Ajouter
              </Button>
            )}
          </div>
          {page.benefits.map((b, i) => (
            <div key={i} className="relative space-y-2 rounded-lg border border-pine/10 bg-soft-paper/60 p-3 pr-9">
              <button
                type="button"
                onClick={() => updatePage({ benefits: page.benefits.filter((_, idx) => idx !== i) })}
                aria-label="Retirer"
                className="absolute right-2 top-2 p-1 text-forest-black/30 hover:text-terracotta"
              >
                <X className="size-4" />
              </button>
              <Input
                value={b.title}
                onChange={(e) =>
                  updatePage({ benefits: page.benefits.map((x, idx) => (idx === i ? { ...x, title: e.target.value } : x)) })
                }
                placeholder="Titre de l'avantage"
                className="bg-warm-ivory border-pine/20 text-sm"
              />
              <Textarea
                rows={2}
                value={b.text}
                onChange={(e) =>
                  updatePage({ benefits: page.benefits.map((x, idx) => (idx === i ? { ...x, text: e.target.value } : x)) })
                }
                placeholder="Une ou deux phrases"
                className="bg-warm-ivory border-pine/20 text-sm"
              />
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium text-forest-black/70">Détails (onglet Détails)</Label>
            {page.details.length < 10 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => updatePage({ details: [...page.details, { label: "", value: "" }] })}
                className="text-xs h-7 border-pine/20"
              >
                <Plus className="size-3 mr-1" /> Ajouter
              </Button>
            )}
          </div>
          {page.details.map((d, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                value={d.label}
                onChange={(e) =>
                  updatePage({ details: page.details.map((x, idx) => (idx === i ? { ...x, label: e.target.value } : x)) })
                }
                placeholder="Format"
                className={`${fieldClass} w-40 shrink-0`}
              />
              <Input
                value={d.value}
                onChange={(e) =>
                  updatePage({ details: page.details.map((x, idx) => (idx === i ? { ...x, value: e.target.value } : x)) })
                }
                placeholder="PDF, 38 pages"
                className={`${fieldClass} flex-1`}
              />
              <button
                type="button"
                onClick={() => updatePage({ details: page.details.filter((_, idx) => idx !== i) })}
                aria-label="Retirer"
                className="p-1.5 text-forest-black/30 hover:text-terracotta"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Label className="text-xs font-medium text-forest-black/70">Témoignages clients (3 max)</Label>
              <p className="text-[11px] text-forest-black/50">
                Seulement de vraies citations, avec l'accord du client. Aucun témoignage = section masquée.
              </p>
            </div>
            {page.testimonials.length < 3 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => updatePage({ testimonials: [...page.testimonials, { quote: "", author: "" }] })}
                className="text-xs h-7 border-pine/20 shrink-0"
              >
                <Plus className="size-3 mr-1" /> Ajouter
              </Button>
            )}
          </div>
          {page.testimonials.map((t, i) => (
            <div key={i} className="relative space-y-2 rounded-lg border border-pine/10 bg-soft-paper/60 p-3 pr-9">
              <button
                type="button"
                onClick={() => updatePage({ testimonials: page.testimonials.filter((_, idx) => idx !== i) })}
                aria-label="Retirer"
                className="absolute right-2 top-2 p-1 text-forest-black/30 hover:text-terracotta"
              >
                <X className="size-4" />
              </button>
              <Textarea
                rows={2}
                value={t.quote}
                onChange={(e) =>
                  updatePage({
                    testimonials: page.testimonials.map((x, idx) => (idx === i ? { ...x, quote: e.target.value } : x)),
                  })
                }
                placeholder="La citation du client"
                className="bg-warm-ivory border-pine/20 text-sm"
              />
              <Input
                value={t.author}
                onChange={(e) =>
                  updatePage({
                    testimonials: page.testimonials.map((x, idx) => (idx === i ? { ...x, author: e.target.value } : x)),
                  })
                }
                placeholder="Prénom N., métier"
                className="bg-warm-ivory border-pine/20 text-sm"
              />
            </div>
          ))}
        </div>
      </Section>

      {/* ── 5. FAQ ── */}
      <Section
        title="Questions fréquentes"
        hint="Affichées sous le contenu. Utile pour lever les doutes avant l'achat (livraison, accès, paiement)."
        action={
          <Button type="button" variant="outline" size="sm" onClick={addFaq} className="text-xs h-7 border-pine/20">
            <Plus className="size-3 mr-1" /> Ajouter
          </Button>
        }
      >
        <div className="space-y-4">
          {form.faq.map((item, i) => (
            <div key={i} className="p-4 bg-soft-paper/60 border border-pine/10 rounded-lg space-y-2.5 relative">
              <button
                type="button"
                onClick={() => removeFaq(i)}
                aria-label="Retirer"
                className="absolute top-3 right-3 p-1 text-forest-black/30 hover:text-terracotta"
              >
                <X className="size-3.5" />
              </button>
              <div className="space-y-1">
                <Label className="text-[11px] text-forest-black/60">Question</Label>
                <Input
                  value={item.q}
                  onChange={(e) => editFaq(i, "q", e.target.value)}
                  placeholder="ex: Comment je reçois le produit après paiement ?"
                  className="bg-warm-ivory border-pine/20 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-forest-black/60">Réponse</Label>
                <Textarea
                  rows={2}
                  value={item.a}
                  onChange={(e) => editFaq(i, "a", e.target.value)}
                  placeholder="Réponse concise..."
                  className="bg-warm-ivory border-pine/20 text-sm"
                />
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* ── Produit gratuit ── */}
      <Section
        title="Produit gratuit"
        hint="Pour offrir un document en échange d'un email : le visiteur remplit le formulaire, puis télécharge le fichier et le reçoit aussi par email."
      >
        <label className="flex items-center gap-2 text-sm text-forest-black cursor-pointer">
          <input
            type="checkbox"
            checked={config.free.enabled}
            onChange={(e) => toggleFree(e.target.checked)}
            className="rounded border-pine/30"
          />
          Ce produit est gratuit (aucun paiement)
        </label>

        {config.free.enabled && (
          <div className="space-y-4">
            <Field
              label="Fichier à offrir"
              hint="Envoyez le fichier (PDF, etc.) ou collez un lien Google Drive, Dropbox ou autre (partage public). Le lien n'apparaît jamais sur la page : il n'est donné qu'après l'email."
            >
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  value={config.free.file_url}
                  onChange={(e) => updateFree({ file_url: e.target.value })}
                  placeholder="https://…"
                  className={fieldClass}
                />
                <input
                  ref={freeFileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void uploadFreeFile(file);
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadingFile}
                  onClick={() => freeFileInputRef.current?.click()}
                  className="h-9 border-pine/20 shrink-0"
                >
                  {uploadingFile ? (
                    <Loader2 className="size-3.5 animate-spin mr-1.5" />
                  ) : (
                    <Upload className="size-3.5 mr-1.5" />
                  )}
                  Envoyer un fichier
                </Button>
              </div>
              {fileError && <p className="text-[11px] text-terracotta">{fileError}</p>}
              {config.free.file_url && (
                <a
                  href={config.free.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] text-pine underline"
                >
                  Tester le lien
                </a>
              )}
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Texte du bouton de téléchargement">
                <Input
                  value={config.free.file_label}
                  onChange={(e) => updateFree({ file_label: e.target.value })}
                  className={fieldClass}
                />
              </Field>
              <Field label="Objet de l'email" hint="Vide = « Votre document : titre ».">
                <Input
                  value={config.free.email_subject}
                  onChange={(e) => updateFree({ email_subject: e.target.value })}
                  className={fieldClass}
                />
              </Field>
              <Field
                label="Message de l'email (facultatif)"
                hint="Affiché au-dessus du bouton. Vide = une phrase simple."
                className="sm:col-span-2"
              >
                <Textarea
                  rows={3}
                  value={config.free.email_message}
                  onChange={(e) => updateFree({ email_message: e.target.value })}
                  className="bg-soft-paper border-pine/20 text-sm"
                />
              </Field>
              <Field label="Titre de la confirmation">
                <Input
                  value={config.free.success_title}
                  onChange={(e) => updateFree({ success_title: e.target.value })}
                  className={fieldClass}
                />
              </Field>
              <Field label="Texte de la confirmation">
                <Input
                  value={config.free.success_message}
                  onChange={(e) => updateFree({ success_message: e.target.value })}
                  className={fieldClass}
                />
              </Field>
            </div>
            <p className="text-[11px] text-forest-black/50">
              Les textes du formulaire (titre, bouton, case « recevoir vos emails ») se règlent dans la
              section « Étape email » ci-dessous. Le formulaire est toujours affiché sur un produit
              gratuit.
            </p>
          </div>
        )}
      </Section>

      {/* ── 6. Étape email ── */}
      <Section
        title="Étape email avant le paiement"
        hint="Facultatif. Chariow récupère déjà l'email de l'acheteur : cette étape ne sert qu'à garder le contact de ceux qui n'achètent pas."
      >
        <Field label="Mode">
          <select
            value={config.capture.mode}
            onChange={(e) => updateCapture({ mode: e.target.value as CaptureMode })}
            className={selectClass}
          >
            <option value="off">Désactivée : direct vers le paiement (recommandé pour vendre)</option>
            <option value="optional">Facultative : le visiteur peut passer</option>
            <option value="required">Obligatoire : pas de paiement sans email</option>
          </select>
          {config.capture.mode === "required" && (
            <p className="text-[11px] text-terracotta">
              Chaque champ obligatoire fait perdre des acheteurs. Préférez « Facultative ».
            </p>
          )}
        </Field>

        {config.capture.mode !== "off" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Titre de l'étape">
              <Input
                value={config.capture.title}
                onChange={(e) => updateCapture({ title: e.target.value })}
                className={fieldClass}
              />
            </Field>
            <Field label="Sous-titre (facultatif)">
              <Input
                value={config.capture.subtitle}
                onChange={(e) => updateCapture({ subtitle: e.target.value })}
                placeholder="ex: Pour recevoir vos fichiers et nos conseils"
                className={fieldClass}
              />
            </Field>
            <Field label="Texte du champ email">
              <Input
                value={config.capture.email_label}
                onChange={(e) => updateCapture({ email_label: e.target.value })}
                className={fieldClass}
              />
            </Field>
            <Field label="Texte du bouton">
              <Input
                value={config.capture.button_label}
                onChange={(e) => updateCapture({ button_label: e.target.value })}
                className={fieldClass}
              />
            </Field>
            {config.capture.mode === "optional" && (
              <Field label="Texte du lien « passer »">
                <Input
                  value={config.capture.skip_label}
                  onChange={(e) => updateCapture({ skip_label: e.target.value })}
                  className={fieldClass}
                />
              </Field>
            )}
            <label className="flex items-center gap-2 text-xs text-forest-black/70 cursor-pointer sm:self-end sm:pb-2">
              <input
                type="checkbox"
                checked={config.capture.ask_name}
                onChange={(e) => updateCapture({ ask_name: e.target.checked })}
                className="rounded border-pine/30"
              />
              Demander aussi le prénom
            </label>
            <Field
              label="Case « recevoir vos emails » (décochée par défaut ; vide = pas de case)"
              hint="Sans case cochée, l'email est enregistré sans consentement marketing : aucun email de suivi ne doit lui être envoyé."
              className="sm:col-span-2"
            >
              <Input
                value={config.capture.consent_label}
                onChange={(e) => updateCapture({ consent_label: e.target.value })}
                placeholder="ex: Oui, je veux recevoir les conseils et nouveautés de Volka Studio par email"
                className={fieldClass}
              />
            </Field>
          </div>
        )}
      </Section>

      {/* ── Contacts collectés ── */}
      {(form.id && (config.capture.mode !== "off" || config.free.enabled)) || contacts.length > 0 ? (
        <Section
          title={`Contacts collectés (${contacts.length})`}
          hint="Visiteurs intéressés qui ont laissé leur email. Ce ne sont pas des acheteurs."
          action={
            contacts.length > 0 ? (
              <Button type="button" variant="outline" size="sm" onClick={exportContactsCsv} className="text-xs h-7 border-pine/20">
                Exporter CSV
              </Button>
            ) : undefined
          }
        >
          {contacts.length === 0 ? (
            <p className="text-xs text-forest-black/50">Aucun contact pour le moment.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-forest-black/50">
                    <th className="py-1.5 pr-3 font-medium">Date</th>
                    <th className="py-1.5 pr-3 font-medium">Email</th>
                    <th className="py-1.5 pr-3 font-medium">Prénom</th>
                    <th className="py-1.5 font-medium">Emails OK</th>
                  </tr>
                </thead>
                <tbody>
                  {contacts.slice(0, 100).map((c) => (
                    <tr key={c.id} className="border-t border-pine/10">
                      <td className="py-1.5 pr-3 whitespace-nowrap">
                        {new Date(c.created_at).toLocaleDateString("fr-FR")}
                      </td>
                      <td className="py-1.5 pr-3 font-mono">{c.email}</td>
                      <td className="py-1.5 pr-3">{c.name ?? "—"}</td>
                      <td className="py-1.5">{c.marketing_consent ? "Oui" : "Non"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {contacts.length > 100 && (
                <p className="text-[11px] text-forest-black/50 pt-2">
                  100 derniers affichés ; l'export CSV contient tous les contacts (500 max).
                </p>
              )}
            </div>
          )}
        </Section>
      ) : null}

      {/* ── Suivi publicitaire (info) ── */}
      <Section
        title="Suivi Meta (Facebook)"
        hint="Réglé une fois pour tout le site, pas page par page."
      >
        <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-forest-black/70">
          <li>
            Sur le site : renseignez l'identifiant du Pixel dans « Suivi & Intégrations » (menu de gauche). Le site
            envoie alors PageView, ViewContent et InitiateCheckout, uniquement après accord du visiteur.
          </li>
          <li>
            Pour l'événement <strong>Purchase</strong> : dans Chariow, Paramètres → Avancés, collez le même identifiant
            de Pixel. Le jeton « Conversions API » se règle dans Paramètres → Marketing.
          </li>
        </ul>
      </Section>

      {/* ── Danger Zone ── */}
      {form.id && (
        <section className="bg-terracotta/5 border border-terracotta/25 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-terracotta">
            <AlertTriangle className="size-4 shrink-0" />
            <h2 className="font-semibold text-sm uppercase tracking-wider">Zone de danger</h2>
          </div>
          <p className="text-xs text-forest-black/60">
            La suppression est définitive et irréversible. Les acheteurs liés à cette page ne seront pas supprimés.
          </p>
          <Button
            variant="outline"
            onClick={handleDelete}
            disabled={deleting}
            className="text-xs border-terracotta/40 text-terracotta hover:bg-terracotta hover:text-white transition-colors"
          >
            {deleting ? (
              <Loader2 className="size-3.5 animate-spin mr-1" />
            ) : (
              <Trash2 className="size-3.5 mr-1" />
            )}
            {deleting ? "Suppression..." : "Supprimer cette page"}
          </Button>
        </section>
      )}

      {/* Save bottom bar */}
      <div className="sticky bottom-0 bg-warm-ivory/95 backdrop-blur-md border-t border-pine/15 p-4 flex justify-end gap-3 -mx-6 rounded-b-none print:hidden">
        <a
          href="/admin/sales/"
          className="inline-flex items-center text-sm text-forest-black/60 hover:text-forest-black px-4 py-2"
        >
          Annuler
        </a>
        <Button
          onClick={handleSave}
          disabled={saving}
          className={`${saved ? "bg-mint text-forest-black" : "bg-pine hover:bg-pine/90 text-paper"}`}
        >
          {saving ? <Loader2 className="size-4 animate-spin mr-1.5" /> : <Save className="size-4 mr-1.5" />}
          {saving ? "Enregistrement..." : saved ? "Enregistré ✓" : "Enregistrer la page"}
        </Button>
      </div>
    </div>
  );
}

