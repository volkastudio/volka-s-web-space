import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ShoppingBag,
  Plus,
  Copy,
  ExternalLink,
  Search,
  CheckCircle2,
  TrendingUp,
  MousePointer,
  Link as LinkIcon,
  Sparkles,
  Check,
  Users,
  Pencil,
  Mail,
  Trash2,
  Upload,
  FileDown,
  BarChart3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getAdminProducts,
  duplicateProduct,
  saveProduct,
  deleteProduct,
  createDemoProductPage,
  importProductsCsv,
} from "@/lib/sales/sales.functions";
import { buildCsvTemplate, parseCsv } from "@/lib/sales/product-csv";

export const Route = createFileRoute("/admin/sales/")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Outils & Produits — Volka Admin" },
    ],
  }),
  loader: async () => {
    return await getAdminProducts();
  },
  component: AdminSalesIndexPage,
});

interface ProductItem {
  id: string;
  slug: string;
  title: string;
  headline: string;
  status: "draft" | "published" | "archived";
  trigger_keyword: string | null;
  views_count: number;
  cta_clicks_count: number;
  outbound_clicks_count: number;
  product_regions?: { id: string; region_key: string; label_fr: string; is_active: boolean }[];
}

function AdminSalesIndexPage() {
  const initialProducts = Route.useLoaderData() as unknown as ProductItem[];
  const [products, setProducts] = React.useState<ProductItem[]>(initialProducts);
  const [copiedLink, setCopiedLink] = React.useState<string | null>(null);
  const [sourceTag, setSourceTag] = React.useState<string>("ig-bio");
  const [duplicating, setDuplicating] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<string | null>(null);
  const [creatingDemo, setCreatingDemo] = React.useState(false);
  const [demoMessage, setDemoMessage] = React.useState<string | null>(null);
  const [importing, setImporting] = React.useState(false);
  const [importResults, setImportResults] = React.useState<
    { line: number; slug: string; action: "created" | "updated" | "error"; message: string }[] | null
  >(null);
  const [importError, setImportError] = React.useState<string | null>(null);
  const csvInputRef = React.useRef<HTMLInputElement>(null);

  const downloadTemplate = () => {
    const blob = new Blob([`﻿${buildCsvTemplate()}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modele-produits.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFile = async (file: File) => {
    setImportError(null);
    setImportResults(null);
    setImporting(true);
    try {
      const rows = parseCsv(await file.text());
      if (rows.length === 0) throw new Error("Le fichier est vide ou la première ligne (les noms de colonnes) manque.");
      if (!Object.prototype.hasOwnProperty.call(rows[0], "slug")) {
        throw new Error("Colonne « slug » introuvable. Téléchargez le modèle pour voir les colonnes attendues.");
      }
      if (rows.length > 100) throw new Error("100 produits maximum par fichier.");
      const results = await importProductsCsv({ data: { rows } });
      setImportResults(results);
      const refreshed = await getAdminProducts();
      setProducts(refreshed as unknown as ProductItem[]);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "L'import a échoué.");
    } finally {
      setImporting(false);
    }
  };

  const handleCreateDemo = async () => {
    setCreatingDemo(true);
    setDemoMessage(null);
    try {
      const res = await createDemoProductPage();
      const refreshed = await getAdminProducts();
      setProducts(refreshed as unknown as ProductItem[]);
      setDemoMessage(`Page d'exemple prête : /tools/${res.slug}. Elle est publiée mais non référencée ; supprimez-la quand vous avez fini.`);
    } catch (err) {
      console.error(err);
      setDemoMessage(err instanceof Error ? err.message : "La page d'exemple n'a pas pu être créée.");
    } finally {
      setCreatingDemo(false);
    }
  };

  const handleDuplicate = async (id: string) => {
    setDuplicating(id);
    try {
      const cloned = await duplicateProduct({ data: { id } });
      const refreshed = await getAdminProducts();
      setProducts(refreshed as unknown as ProductItem[]);
    } catch (err) {
      console.error(err);
    } finally {
      setDuplicating(null);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`Supprimer définitivement « ${title} » ? Cette action est irréversible.`)) return;
    setDeleting(id);
    try {
      await deleteProduct({ data: { id } });
      setProducts((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      console.error(err);
      alert("Erreur lors de la suppression.");
    } finally {
      setDeleting(null);
    }
  };

  const copyTaggedLink = (slug: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://volkastudio.com";
    const tag = sourceTag.trim() ? `?src=${encodeURIComponent(sourceTag.trim())}` : "";
    const fullUrl = `${origin}/tools/${slug}${tag}`;

    navigator.clipboard.writeText(fullUrl);
    setCopiedLink(slug);
    setTimeout(() => setCopiedLink(null), 3000);
  };

  return (
    <div className="space-y-6 sm:space-y-8 p-4 sm:p-6 md:p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-light text-forest-black">
            Outils — Pages & Acheteurs
          </h1>
          <p className="text-xs sm:text-sm text-forest-black/70 mt-0.5">
            Gérez vos pages d'outils `/tools/$slug`, liens trackés et redirections de paiement.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/admin/sales/analytics"
            className="inline-flex min-h-[36px] items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border border-pine/20 hover:bg-pine/10 text-forest-black/70 transition-colors active:scale-95"
          >
            <BarChart3 className="size-3.5" /> Statistiques
          </Link>
          <Link
            to="/admin/sales/buyers"
            className="inline-flex min-h-[36px] items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border border-pine/20 hover:bg-pine/10 text-forest-black/70 transition-colors active:scale-95"
          >
            <Users className="size-3.5" /> Acheteurs
          </Link>
          <Link
            to="/admin/sales/sequences"
            className="inline-flex min-h-[36px] items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border border-pine/20 hover:bg-pine/10 text-forest-black/70 transition-colors active:scale-95"
          >
            <Mail className="size-3.5" /> Séquences
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCreateDemo}
            disabled={creatingDemo}
            className="min-h-[36px] text-xs border-pine/20 text-forest-black/70 active:scale-95"
          >
            <Sparkles className="size-3.5 mr-1.5" />
            {creatingDemo ? "Création..." : "Page d'exemple"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={downloadTemplate}
            className="min-h-[36px] text-xs border-pine/20 text-forest-black/70 active:scale-95"
          >
            <FileDown className="size-3.5 mr-1.5" /> Modèle CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => csvInputRef.current?.click()}
            disabled={importing}
            className="min-h-[36px] text-xs border-pine/20 text-forest-black/70 active:scale-95"
          >
            <Upload className="size-3.5 mr-1.5" />
            {importing ? "Import..." : "Importer un CSV"}
          </Button>
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleCsvFile(file);
              e.target.value = "";
            }}
          />
          <Link
            to="/admin/sales/editor"
            className="inline-flex min-h-[36px] items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-pine hover:bg-pine/90 text-paper transition-colors active:scale-95 shadow-xs"
          >
            <Plus className="size-3.5" /> Nouvelle page
          </Link>
        </div>
      </div>

      {demoMessage && (
        <div role="status" className="rounded-md border border-pine/20 bg-soft-paper/70 p-3 text-xs text-forest-black/80">
          {demoMessage}{" "}
          <a href="/tools/demo-agent-ia-whatsapp" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-terracotta">
            Ouvrir
          </a>
        </div>
      )}

      {importError && (
        <div role="alert" className="rounded-md border border-terracotta/40 bg-terracotta/10 p-3 text-xs text-forest-black/80">
          {importError}
        </div>
      )}
      {importResults && (
        <div role="status" className="rounded-md border border-pine/20 bg-soft-paper/70 p-3 text-xs text-forest-black/80 space-y-2">
          <p className="font-semibold">
            Import terminé : {importResults.filter((r) => r.action === "created").length} créée(s),{" "}
            {importResults.filter((r) => r.action === "updated").length} mise(s) à jour,{" "}
            {importResults.filter((r) => r.action === "error").length} erreur(s).
          </p>
          <ul className="space-y-1">
            {importResults.map((r) => (
              <li key={`${r.line}-${r.slug}`} className={r.action === "error" ? "text-terracotta" : ""}>
                Ligne {r.line} · <span className="font-mono">{r.slug || "?"}</span> ·{" "}
                {r.action === "created" ? "créée" : r.action === "updated" ? "mise à jour" : "erreur"}
                {r.message && r.message !== "ok" ? ` — ${r.message}` : ""}
              </li>
            ))}
          </ul>
          <p className="text-forest-black/60">
            Les images (couverture, scène, aperçus) se collent en URL dans le fichier, ou s'ajoutent ensuite dans l'éditeur de chaque page.
          </p>
        </div>
      )}

      {/* Source tag input helper */}
      <div className="flex flex-wrap items-center gap-2 bg-soft-paper/60 p-2.5 rounded-lg border border-pine/10 text-xs w-full sm:w-fit">
        <LinkIcon className="size-3.5 text-terracotta shrink-0" />
        <span className="text-forest-black/60">Tag source pour les liens :</span>
        <Input
          type="text"
          value={sourceTag}
          onChange={(e) => setSourceTag(e.target.value)}
          placeholder="ex: reel-mars"
          className="h-7 w-28 bg-warm-ivory text-xs px-2"
        />
      </div>

      {/* Mobile Card View (< md) */}
      <div className="block md:hidden space-y-3">
        {products.length === 0 ? (
          <div className="rounded-lg border border-pine/10 bg-warm-ivory p-8 text-center text-forest-black/50 text-sm">
            Aucune page d'outil créée pour le moment.
          </div>
        ) : (
          products.map((p) => {
            const isCopied = copiedLink === p.slug;

            return (
              <div
                key={p.id}
                className="rounded-lg border border-pine/10 bg-warm-ivory p-4 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-forest-black text-sm block truncate">
                      {p.title}
                    </span>
                    <span className="text-forest-black/60 font-mono text-[11px] block truncate">
                      /tools/{p.slug}
                    </span>
                  </div>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider shrink-0 ${
                      p.status === "published"
                        ? "bg-mint/15 border-mint/40 text-mint"
                        : p.status === "draft"
                          ? "bg-pine/10 border-pine/30 text-forest-black/70"
                          : "bg-forest-black/10 text-forest-black/40"
                    }`}
                  >
                    {p.status === "published"
                      ? "Publié"
                      : p.status === "draft"
                        ? "Brouillon"
                        : "Archivé"}
                  </span>
                </div>

                {p.trigger_keyword && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-[11px] text-forest-black/60">Mot-clé IG :</span>
                    <span className="inline-block px-2 py-0.5 rounded bg-ochre/15 text-forest-black font-mono font-medium text-[11px]">
                      {p.trigger_keyword}
                    </span>
                  </div>
                )}

                {/* Performance stats strip */}
                <div className="grid grid-cols-3 gap-2 border-y border-pine/10 py-2 text-center text-xs">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-forest-black/50 block">
                      Vues
                    </span>
                    <span className="font-mono font-semibold text-forest-black">
                      {p.views_count}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-forest-black/50 block">
                      Clics CTA
                    </span>
                    <span className="font-mono font-semibold text-forest-black">
                      {p.cta_clicks_count}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-forest-black/50 block">
                      Sortants
                    </span>
                    <span className="font-mono font-semibold text-mint">
                      {p.outbound_clicks_count}
                    </span>
                  </div>
                </div>

                {/* Actions row */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyTaggedLink(p.slug)}
                    className="h-8 text-xs border-pine/20 hover:bg-pine/10 active:scale-95"
                  >
                    {isCopied ? (
                      <>
                        <Check className="mr-1 size-3 text-mint" />
                        Copié !
                      </>
                    ) : (
                      <>
                        <Copy className="mr-1 size-3" />
                        Lien tagué
                      </>
                    )}
                  </Button>

                  <div className="flex items-center gap-1">
                    <Link
                      to="/admin/sales/editor"
                      search={{ id: p.id }}
                      className="inline-flex min-h-[32px] items-center gap-1 px-2.5 py-1 text-xs rounded bg-soft-paper/70 hover:bg-soft-paper text-forest-black transition-colors active:scale-95"
                    >
                      <Pencil className="size-3" /> Éditer
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDuplicate(p.id)}
                      disabled={duplicating === p.id}
                      className="h-8 text-xs hover:text-terracotta active:scale-95 px-2"
                    >
                      Dupliquer
                    </Button>
                    <a
                      href={`/tools/${p.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center p-1.5 text-xs text-forest-black/60 hover:text-forest-black rounded active:scale-95"
                      title="Voir la page"
                    >
                      <ExternalLink className="size-3.5" />
                    </a>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(p.id, p.title)}
                      disabled={deleting === p.id}
                      className="h-8 text-xs hover:text-red-600 hover:bg-red-50 px-1.5"
                      title="Supprimer cette page"
                    >
                      <Trash2 className="size-3.5 text-red-500" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block bg-warm-ivory rounded-lg border border-pine/10 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-soft-paper/80 border-b border-pine/10 text-forest-black/70 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Produit & Titre</th>
                <th className="py-3 px-4">Mot-clé Déclencheur</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-4">Vues</th>
                <th className="py-3 px-4">Clics CTA</th>
                <th className="py-3 px-4">Sortants</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pine/5">
              {products.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-forest-black/50 text-sm">
                    Aucune page de vente créée pour le moment.
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const isCopied = copiedLink === p.slug;

                  return (
                    <tr key={p.id} className="hover:bg-soft-paper/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-forest-black text-sm">
                          {p.title}
                        </div>
                        <div className="text-forest-black/60 font-mono text-[11px]">
                          /tools/{p.slug}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {p.trigger_keyword ? (
                          <span className="inline-block px-2 py-0.5 rounded bg-ochre/15 text-forest-black font-mono font-medium text-[11px]">
                            {p.trigger_keyword}
                          </span>
                        ) : (
                          <span className="text-forest-black/40">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${
                            p.status === "published"
                              ? "bg-mint/15 border-mint/40 text-mint"
                              : p.status === "draft"
                                ? "bg-pine/10 border-pine/30 text-forest-black/70"
                                : "bg-forest-black/10 text-forest-black/40"
                          }`}
                        >
                          {p.status === "published"
                            ? "Publié"
                            : p.status === "draft"
                              ? "Brouillon"
                              : "Archivé"}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 font-mono">{p.views_count}</td>
                      <td className="py-3.5 px-4 font-mono">{p.cta_clicks_count}</td>
                      <td className="py-3.5 px-4 font-mono text-mint font-semibold">
                        {p.outbound_clicks_count}
                      </td>

                      <td className="py-3.5 px-4 text-right space-x-1.5">
                        {/* Copy Tagged Link */}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copyTaggedLink(p.slug)}
                          className="h-7 text-xs border-pine/20 hover:bg-pine/10"
                        >
                          {isCopied ? (
                            <>
                              <Check className="mr-1 size-3 text-mint" />
                              Copié !
                            </>
                          ) : (
                            <>
                              <Copy className="mr-1 size-3" />
                              Lien tagué
                            </>
                          )}
                        </Button>

                        {/* Edit */}
                        <Link
                          to="/admin/sales/editor"
                          search={{ id: p.id }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded hover:text-terracotta hover:bg-terracotta/5 transition-colors"
                        >
                          <Pencil className="size-3" /> Éditer
                        </Link>

                        {/* Duplicate */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDuplicate(p.id)}
                          disabled={duplicating === p.id}
                          className="h-7 text-xs hover:text-terracotta"
                        >
                          Dupliquer
                        </Button>

                        {/* Open Page */}
                        <a
                          href={`/tools/${p.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center text-xs p-1 hover:text-terracotta"
                        >
                          <ExternalLink className="size-3.5" />
                        </a>

                        {/* Delete */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(p.id, p.title)}
                          disabled={deleting === p.id}
                          className="h-7 text-xs hover:text-red-600 hover:bg-red-50 px-1.5"
                          title="Supprimer cette page"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
