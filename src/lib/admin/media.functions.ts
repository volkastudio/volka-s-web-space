// Server-only logic for the Médiathèque admin (/admin/media)
import { createServerFn } from "@tanstack/react-start";
import { logAdminAction, requireAdminAuth } from "@/integrations/supabase/admin-middleware";
import { z } from "zod";
import { getMediaUrl } from "@/lib/case-study-schema";

export interface MediaFileItem {
  name: string;
  id: string;
  size: number;
  contentType: string;
  publicUrl: string;
  /** Display name chosen in the back office. Null = show the file name. The file itself is never renamed. */
  label?: string | null;
}

interface LooseResult<T> {
  data: T | null;
  error: { message: string } | null;
}

// media_labels is created by migration 20261206110000_media_labels.sql and is not in the generated types.
interface LooseLabelsTable {
  select: (columns: string) => PromiseLike<LooseResult<{ path: string; label: string }[]>>;
  upsert: (
    row: { path: string; label: string; updated_at: string },
    options: { onConflict: string },
  ) => PromiseLike<{ error: { message: string } | null }>;
  delete: () => { eq: (column: string, value: string) => PromiseLike<{ error: { message: string } | null }> };
}

function labelsTable(client: unknown): LooseLabelsTable {
  return (client as { from: (table: string) => LooseLabelsTable }).from("media_labels");
}

export const listMediaFiles = createServerFn({ method: "GET" })
  .middleware([requireAdminAuth])
  .handler(async (): Promise<MediaFileItem[]> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const supabaseUrl = (
      process.env["SUPABASE_URL"] ??
      process.env["VITE_SUPABASE_URL"] ??
      ""
    ).replace(/\/$/, "");

    // 1. Recursively list files in Supabase Storage "media" bucket across all directories
    async function listPrefix(prefix = ""): Promise<MediaFileItem[]> {
      try {
        const { data, error } = await supabaseAdmin.storage
          .from("media")
          .list(prefix, { limit: 1000, sortBy: { column: "created_at", order: "desc" } });

        if (error || !data) return [];

        const items: MediaFileItem[] = [];

        for (const item of data) {
          if (item.name === ".emptyFolderPlaceholder") continue;
          const fullPath = prefix ? `${prefix}/${item.name}` : item.name;

          // Check if item is a folder: in Supabase Storage, folder objects lack mime types or id
          const isFolder =
            !item.id ||
            item.metadata === null ||
            item.metadata === undefined ||
            item.metadata?.mimetype === undefined;

          if (isFolder) {
            const sub = await listPrefix(fullPath);
            items.push(...sub);
          } else {
            const size = (item.metadata?.size ?? 0) as number;
            const contentType = (item.metadata?.mimetype ?? "") as string;
            items.push({
              name: fullPath,
              id: item.id || fullPath,
              size,
              contentType: contentType || (/\.(jpe?g|png|webp|gif|svg|avif)$/i.test(fullPath) ? "image/jpeg" : ""),
              publicUrl: `${supabaseUrl}/storage/v1/object/public/media/${fullPath}`,
            });
          }
        }
        return items;
      } catch (err) {
        console.warn(`[listMediaFiles] Failed to list prefix "${prefix}":`, err);
        return [];
      }
    }

    const storageFiles = await listPrefix("");

    // Also check known subdirectories in case the root list didn't yield folder placeholders
    const knownFolders = ["cases", "posts", "uploads", "general", "covers", "products"];
    for (const folder of knownFolders) {
      if (!storageFiles.some((f) => f.name.startsWith(`${folder}/`))) {
        const sub = await listPrefix(folder);
        for (const file of sub) {
          if (!storageFiles.some((f) => f.name === file.name)) {
            storageFiles.push(file);
          }
        }
      }
    }

    // 2. Collect all media paths referenced in database records (case studies, posts, products)
    const seenNames = new Set(storageFiles.map((f) => f.name.toLowerCase()));
    const dbItems: MediaFileItem[] = [];

    try {
      const [casesRes, postsRes, productsRes] = await Promise.all([
        supabaseAdmin.from("case_studies").select("cover_path, gallery").limit(500),
        supabaseAdmin.from("posts").select("cover_path").limit(500),
        supabaseAdmin.from("digital_products").select("cover_image").limit(500),
      ]);

      const addDbPath = (rawPath: string | null | undefined) => {
        if (!rawPath) return;
        const trimmed = rawPath.trim();
        if (!trimmed) return;
        const normalized = trimmed.replace(/^\/+/, "");

        if (!seenNames.has(normalized.toLowerCase()) && !seenNames.has(trimmed.toLowerCase())) {
          seenNames.add(normalized.toLowerCase());
          seenNames.add(trimmed.toLowerCase());
          const publicUrl = getMediaUrl(trimmed);
          dbItems.push({
            name: normalized,
            id: `db-${normalized}`,
            size: 0,
            contentType: /\.(jpe?g|png|webp|gif|svg|avif)$/i.test(trimmed) ? "image/jpeg" : "image/*",
            publicUrl,
          });
        }
      };

      if (casesRes.data) {
        for (const row of casesRes.data) {
          addDbPath(row.cover_path);
          if (row.gallery) {
            const galleryList = Array.isArray(row.gallery)
              ? row.gallery
              : typeof row.gallery === "object" && "images" in (row.gallery as Record<string, unknown>) && Array.isArray((row.gallery as Record<string, unknown>)["images"])
                ? ((row.gallery as Record<string, unknown>)["images"] as unknown[])
                : [];
            for (const item of galleryList) {
              if (typeof item === "string") addDbPath(item);
              else if (item && typeof item === "object") {
                const rec = item as Record<string, unknown>;
                if (typeof rec["url"] === "string") addDbPath(rec["url"]);
                else if (typeof rec["path"] === "string") addDbPath(rec["path"]);
              }
            }
          }
        }
      }

      if (postsRes.data) {
        for (const row of postsRes.data) {
          addDbPath(row.cover_path);
        }
      }

      if (productsRes.data) {
        for (const row of productsRes.data) {
          addDbPath(row.cover_image);
        }
      }
    } catch (dbErr) {
      console.warn("[listMediaFiles] Failed to load media from DB tables:", dbErr);
    }

    // Combine storage files + DB media files
    const allFiles = [...storageFiles, ...dbItems];

    // Display names. Not critical: without the table (migration not applied yet) files show their names.
    const labels = new Map<string, string>();
    try {
      const { data } = await labelsTable(supabaseAdmin).select("path, label");
      for (const row of data ?? []) labels.set(row.path, row.label);
    } catch (labelErr) {
      console.warn("[listMediaFiles] Failed to load media labels:", labelErr);
    }

    return allFiles.map((file) => ({ ...file, label: labels.get(file.name) ?? null }));
  });

/**
 * Changes the name shown for a file. An empty name goes back to the file name. The file keeps its
 * path and URL, so nothing that uses it can break.
 */
export const renameMediaFile = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((data: { path: string; label: string }) =>
    z.object({ path: z.string().min(1).max(500), label: z.string().max(200) }).parse(data),
  )
  .handler(async ({ data, context }): Promise<{ label: string | null }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const label = data.label.trim().slice(0, 120);
    const table = labelsTable(supabaseAdmin);

    if (!label) {
      const { error } = await table.delete().eq("path", data.path);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await table.upsert(
        { path: data.path, label, updated_at: new Date().toISOString() },
        { onConflict: "path" },
      );
      if (error) {
        throw new Error(
          /media_labels|relation|schema cache/i.test(error.message)
            ? "Le renommage n'est pas encore activé : appliquez la migration 20261206110000_media_labels.sql."
            : error.message,
        );
      }
    }

    await logAdminAction({
      actorId: context.userId,
      action: "media.rename",
      entity: "storage.objects",
      entityId: data.path,
    });
    return { label: label || null };
  });

export const deleteMediaFile = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((data: { path: string }) =>
    z.object({ path: z.string().min(1) }).parse(data)
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.storage.from("media").remove([data.path]);
    if (error) throw new Error(error.message);
    // Drop its display name too (not critical if the table does not exist yet).
    try {
      await labelsTable(supabaseAdmin).delete().eq("path", data.path);
    } catch {
      /* ignore */
    }
    await logAdminAction({
      actorId: context.userId,
      action: "media.delete",
      entity: "storage.objects",
      entityId: data.path,
    });
    return { success: true as const };
  });
