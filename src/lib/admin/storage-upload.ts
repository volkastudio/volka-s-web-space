/**
 * Sends a file to a Supabase signed upload URL (see `signUpload`).
 *
 * File names carry a timestamp, so a file never changes after it is uploaded: browsers and the CDN
 * may keep it for a year. Without this header Supabase serves media with `no-cache`, and every
 * repeat visit downloads every image again (costly on metered mobile data).
 */
export const MEDIA_CACHE_CONTROL = "max-age=31536000, immutable";

/**
 * Shrinks a PNG or JPEG in the browser before it is uploaded: longest side capped at `maxEdge`,
 * re-encoded as WebP (quality 0.8). Phones on metered data then download a few hundred KB instead
 * of several MB. Anything else (GIF, SVG, WebP, PDF...) and any failure returns the file unchanged,
 * so an upload is never blocked by this step.
 */
export async function optimizeImageForWeb(file: File, maxEdge = 1600): Promise<File> {
  if (typeof document === "undefined" || typeof createImageBitmap !== "function") return file;
  if (!/^image\/(png|jpe?g)$/i.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close?.();
      return file;
    }
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.8),
    );
    // Keep the original when the browser cannot write WebP, or when nothing was gained.
    if (!blob || blob.type !== "image/webp" || (scale === 1 && blob.size >= file.size)) return file;
    const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${baseName}.webp`, { type: "image/webp" });
  } catch {
    return file;
  }
}

export async function putToSignedUrl(
  signedUrl: string,
  file: Blob,
  contentType: string,
): Promise<Response> {
  const send = (withCacheHeader: boolean) =>
    fetch(signedUrl, {
      method: "PUT",
      body: file,
      headers: {
        "Content-Type": contentType,
        ...(withCacheHeader ? { "Cache-Control": MEDIA_CACHE_CONTROL } : {}),
      },
    });

  try {
    const res = await send(true);
    if (res.ok) return res;
  } catch {
    // A network or CORS refusal of the extra header: try once more without it.
  }
  return send(false);
}
