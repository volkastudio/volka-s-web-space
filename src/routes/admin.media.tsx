import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Upload,
  Copy,
  Trash2,
  Check,
  ImageIcon,
  FileVideo,
  Loader2,
  AlertTriangle,
  ExternalLink,
  Search,
  Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { signUpload } from "@/lib/admin/cases.functions";
import { optimizeImageForWeb, putToSignedUrl } from "@/lib/admin/storage-upload";
import {
  listMediaFiles,
  deleteMediaFile,
  renameMediaFile,
  type MediaFileItem,
} from "@/lib/admin/media.functions";

export const Route = createFileRoute("/admin/media")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Médiathèque — Volka Admin" },
    ],
  }),
  loader: () => listMediaFiles(),
  component: AdminMediaPage,
});

function formatBytes(bytes: number) {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function AdminMediaPage() {
  const initialFiles = Route.useLoaderData() as MediaFileItem[];
  const [files, setFiles] = React.useState<MediaFileItem[]>(initialFiles);
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<string | null>(null);
  const [dragOver, setDragOver] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Renaming only changes the name shown here. The file keeps its path, so its URL never changes
  // and nothing that uses it (cases, posts, product pages) can break.
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [savingRename, setSavingRename] = React.useState(false);
  const [renameError, setRenameError] = React.useState<string | null>(null);

  const startRename = (file: MediaFileItem) => {
    setEditingId(file.id);
    setDraft(file.label ?? file.name.split("/").pop() ?? file.name);
    setRenameError(null);
  };

  const saveRename = async (file: MediaFileItem) => {
    setSavingRename(true);
    setRenameError(null);
    try {
      const res = await renameMediaFile({ data: { path: file.name, label: draft } });
      setFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, label: res.label } : f)));
      setEditingId(null);
    } catch (err) {
      setRenameError(err instanceof Error ? err.message : "Renommage impossible.");
    } finally {
      setSavingRename(false);
    }
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    setUploading(true);
    const newFiles: MediaFileItem[] = [];
    try {
      for (const original of Array.from(fileList)) {
        // PNG and JPEG become WebP, 1920 px at most on the long side (other types are sent as they are).
        const file = await optimizeImageForWeb(original, 1920);
        const { signedUrl, path } = await signUpload({
          data: { filename: file.name, contentType: file.type },
        });
        const res = await putToSignedUrl(signedUrl, file, file.type || "application/octet-stream");
        if (!res.ok) throw new Error(`Échec upload ${file.name} (${res.status})`);

        // Derive public URL from Vite env (client-side only)
        const supabaseUrl = import.meta.env["VITE_SUPABASE_URL"] ?? "";
        newFiles.push({
          name: path,
          id: path,
          size: file.size,
          contentType: file.type,
          publicUrl: `${supabaseUrl}/storage/v1/object/public/media/${path}`,
        });
      }
      setFiles((prev) => [...newFiles, ...prev]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Erreur lors de l'upload.");
    } finally {
      setUploading(false);
    }
  };

  const copyUrl = (id: string, url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleDelete = async (file: MediaFileItem) => {
    if (!window.confirm(`Supprimer « ${file.name} » de la médiathèque ?`)) return;
    setDeleting(file.id);
    try {
      await deleteMediaFile({ data: { path: file.name } });
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erreur lors de la suppression.");
    } finally {
      setDeleting(null);
    }
  };

  const isImage = (ct: string, name = "") =>
    ct.startsWith("image/") ||
    /\.(jpe?g|png|webp|gif|svg|avif)($|\?)/i.test(name) ||
    name.startsWith("http");
  const isVideo = (ct: string, name = "") =>
    ct.startsWith("video/") ||
    /\.(mp4|webm|mov|m4v)($|\?)/i.test(name);

  const filteredFiles = files.filter((f) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return f.name.toLowerCase().includes(q) || (f.label ?? "").toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6 p-4 sm:p-6 md:p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-light text-forest-black">Médiathèque</h1>
          <p className="text-xs sm:text-sm text-forest-black/70 mt-0.5">
            Fichiers stockés dans le bucket Supabase{" "}
            <code className="text-xs bg-pine/10 px-1 rounded">media</code>. Vous pouvez les renommer : seul le
            nom affiché ici change, le lien du fichier reste le même, donc rien ne casse.
          </p>
        </div>
        <Button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="bg-pine hover:bg-pine/90 text-paper text-xs shrink-0 w-full sm:w-auto justify-center min-h-[38px] active:scale-95"
        >
          {uploading ? (
            <Loader2 className="size-3.5 animate-spin mr-1.5" />
          ) : (
            <Upload className="size-3.5 mr-1.5" />
          )}
          {uploading ? "Upload en cours..." : "Importer des fichiers"}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {/* Drag-drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`flex items-center justify-center gap-3 h-20 border-2 border-dashed rounded-xl cursor-pointer transition-all ${
          dragOver
            ? "border-pine bg-pine/10 text-forest-black"
            : "border-pine/25 bg-soft-paper/60 hover:border-pine/50 hover:bg-soft-paper text-forest-black/50"
        }`}
      >
        <Upload className="size-5" />
        <span className="text-xs sm:text-sm text-center px-2">
          Glissez des images ou vidéos ici, ou cliquez pour parcourir
        </span>
      </div>

      {uploadError && (
        <div className="flex items-center gap-2 p-3 rounded-md bg-terracotta/10 border border-terracotta/30 text-sm text-terracotta">
          <AlertTriangle className="size-4 shrink-0" />
          {uploadError}
        </div>
      )}

      {/* Search and Stats strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-soft-paper/50 p-2.5 rounded-lg border border-pine/10">
        <div className="relative w-full sm:w-72">
          <Search className="size-3.5 text-forest-black/40 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrer par nom..."
            aria-label="Filtrer les fichiers"
            className="h-11 w-full rounded border border-pine/20 bg-warm-ivory pl-8 pr-3 text-xs focus:border-pine focus:outline-none sm:h-9"
          />
        </div>
        <div className="text-xs text-forest-black/60 font-mono">
          {filteredFiles.length} / {files.length} fichier{files.length !== 1 ? "s" : ""} —{" "}
          {formatBytes(files.reduce((sum, f) => sum + (f.size || 0), 0))} total
        </div>
      </div>

      {/* Grid */}
      {filteredFiles.length === 0 ? (
        <div className="py-20 text-center text-forest-black/40 text-sm">
          {files.length === 0
            ? "Aucun fichier dans la médiathèque. Importez votre premier média ci-dessus."
            : "Aucun fichier ne correspond à votre recherche."}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
          {filteredFiles.map((file) => (
            <div
              key={file.id}
              className="group relative rounded-lg overflow-hidden border border-pine/10 bg-warm-ivory shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between"
            >
              {/* Thumbnail */}
              <div className="aspect-square bg-soft-paper/80 flex items-center justify-center overflow-hidden relative">
                {isImage(file.contentType, file.name) ? (
                  <img
                    src={file.publicUrl}
                    alt={file.name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                ) : isVideo(file.contentType, file.name) ? (
                  <FileVideo className="size-10 text-pine/40" />
                ) : (
                  <ImageIcon className="size-10 text-pine/40" />
                )}

                {/* Desktop hover overlay (hidden on mobile) */}
                <div className="hidden sm:flex absolute inset-0 bg-forest-black/0 group-hover:bg-forest-black/50 transition-all items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      copyUrl(file.id, file.publicUrl);
                    }}
                    className="p-2 bg-warm-ivory rounded-md shadow text-forest-black hover:bg-ochre hover:text-white transition-colors"
                    title="Copier l'URL"
                  >
                    {copiedId === file.id ? (
                      <Check className="size-3.5" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                  </button>
                  <a
                    href={file.publicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="p-2 bg-warm-ivory rounded-md shadow text-forest-black hover:bg-pine hover:text-paper transition-colors"
                    title="Ouvrir"
                  >
                    <ExternalLink className="size-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      startRename(file);
                    }}
                    className="p-2 bg-warm-ivory rounded-md shadow text-forest-black hover:bg-pine hover:text-paper transition-colors"
                    title="Renommer"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(file);
                    }}
                    disabled={deleting === file.id}
                    className="p-2 bg-warm-ivory rounded-md shadow text-forest-black hover:bg-terracotta hover:text-white transition-colors"
                    title="Supprimer"
                  >
                    {deleting === file.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* File info + Mobile Action Bar */}
              <div className="p-2 border-t border-pine/10 bg-warm-ivory space-y-1.5">
                {editingId === file.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveRename(file);
                    }}
                    className="space-y-1.5"
                  >
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      maxLength={120}
                      // eslint-disable-next-line jsx-a11y/no-autofocus
                      autoFocus
                      aria-label="Nouveau nom"
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      className="h-10 w-full rounded border border-pine/30 bg-paper px-2 text-base focus:border-pine focus:outline-none sm:h-8 sm:text-xs"
                    />
                    <div className="flex gap-1.5">
                      <button
                        type="submit"
                        disabled={savingRename}
                        className="inline-flex min-h-10 flex-1 items-center justify-center rounded bg-pine px-2 text-[11px] font-medium text-paper disabled:opacity-60 sm:min-h-8"
                      >
                        {savingRename ? <Loader2 className="size-3 animate-spin" /> : "Enregistrer"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        disabled={savingRename}
                        className="inline-flex min-h-10 items-center justify-center rounded bg-soft-paper/80 px-2.5 text-[11px] font-medium text-forest-black sm:min-h-8"
                      >
                        Annuler
                      </button>
                    </div>
                    <p className="text-[10px] leading-snug text-forest-black/50">
                      Le lien du fichier ne change pas. Vide = nom d'origine.
                    </p>
                    {renameError && <p className="text-[10px] text-terracotta">{renameError}</p>}
                  </form>
                ) : (
                  <div>
                    <p
                      className={`truncate leading-tight text-forest-black/80 ${
                        file.label ? "text-xs font-medium" : "font-mono text-[11px]"
                      }`}
                      title={file.label ? `${file.label} (${file.name})` : file.name}
                    >
                      {file.label ?? file.name}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-forest-black/40">
                      {file.label ? `${file.name.split("/").pop()} · ` : ""}
                      {formatBytes(file.size)}
                    </p>
                  </div>
                )}

                {/* Mobile action buttons (always visible on phones) */}
                <div className="grid grid-cols-4 gap-1 border-t border-pine/10 pt-1.5 sm:hidden">
                  <button
                    type="button"
                    onClick={() => copyUrl(file.id, file.publicUrl)}
                    className="inline-flex min-h-10 items-center justify-center rounded bg-soft-paper/80 text-forest-black active:scale-95"
                    title="Copier l'URL"
                    aria-label={copiedId === file.id ? "URL copiée" : "Copier l'URL"}
                  >
                    {copiedId === file.id ? (
                      <Check className="size-3.5 text-pine" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => startRename(file)}
                    className="inline-flex min-h-10 items-center justify-center rounded bg-soft-paper/80 text-forest-black active:scale-95"
                    title="Renommer"
                    aria-label="Renommer"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <a
                    href={file.publicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center justify-center rounded bg-soft-paper/80 text-forest-black active:scale-95"
                    title="Ouvrir"
                    aria-label="Ouvrir"
                  >
                    <ExternalLink className="size-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDelete(file)}
                    disabled={deleting === file.id}
                    className="inline-flex min-h-10 items-center justify-center rounded bg-destructive/10 text-destructive active:scale-95"
                    title="Supprimer"
                    aria-label="Supprimer"
                  >
                    {deleting === file.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
