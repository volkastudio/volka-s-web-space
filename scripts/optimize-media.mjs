/**
 * One-time backfill: shrinks the oversized PNG/JPG files already in the "media" bucket.
 *
 * For every PNG/JPG over 250 KB it creates a WebP copy (longest side 1600 px, quality 80, one-year
 * cache), then rewrites the references to the old file in case_studies, posts and digital_products.
 * The ORIGINAL FILE IS NOT DELETED: check the site first, then remove the old files from the
 * back office (Médiathèque) if you want the space back.
 *
 * Usage (from the project root; sharp is already a dev dependency):
 *   node --env-file=.env.local scripts/optimize-media.mjs            # dry run: lists what it would do
 *   node --env-file=.env.local scripts/optimize-media.mjs --apply    # does it
 *
 * Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment (same names as the server).
 * Take a database backup before --apply: it edits rows.
 */
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const APPLY = process.argv.includes("--apply");
const MIN_BYTES = 250 * 1024;
const MAX_EDGE = 1600;
const BUCKET = "media";
const CACHE = "31536000"; // seconds, stored as max-age by the storage client

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

/** Every file in the bucket, with its size. */
async function listAll(prefix = "") {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(BUCKET).list(prefix, { limit: 1000, offset });
    if (error) throw error;
    if (!data || data.length === 0) break;
    for (const item of data) {
      if (item.name === ".emptyFolderPlaceholder") continue;
      const full = prefix ? `${prefix}/${item.name}` : item.name;
      if (!item.id) files.push(...(await listAll(full)));
      else files.push({ path: full, size: item.metadata?.size ?? 0 });
    }
    if (data.length < 1000) break;
  }
  return files;
}

const TABLES = ["case_studies", "posts", "digital_products"];

/** Replaces `from` by `to` in every string / JSON column of the rows that mention it. */
async function rewriteReferences(from, to) {
  let changedRows = 0;
  for (const table of TABLES) {
    const { data: rows, error } = await supabase.from(table).select("*").limit(2000);
    if (error) {
      console.warn(`  ! ${table}: ${error.message}`);
      continue;
    }
    for (const row of rows ?? []) {
      const patch = {};
      for (const [column, value] of Object.entries(row)) {
        if (value == null || column === "id") continue;
        if (typeof value === "string" && value.includes(from)) {
          patch[column] = value.split(from).join(to);
        } else if (typeof value === "object" && JSON.stringify(value).includes(from)) {
          patch[column] = JSON.parse(JSON.stringify(value).split(from).join(to));
        }
      }
      if (Object.keys(patch).length === 0) continue;
      changedRows += 1;
      if (APPLY) {
        const { error: updateError } = await supabase.from(table).update(patch).eq("id", row.id);
        if (updateError) console.warn(`  ! ${table} ${row.id}: ${updateError.message}`);
      }
    }
  }
  return changedRows;
}

const files = (await listAll()).filter((f) => /\.(png|jpe?g)$/i.test(f.path) && f.size > MIN_BYTES);
console.log(`${files.length} file(s) over ${MIN_BYTES / 1024} KB. ${APPLY ? "APPLYING" : "Dry run (add --apply)"}.`);

let saved = 0;
for (const file of files) {
  const target = file.path.replace(/\.[^.]+$/, "") + ".webp";
  console.log(`- ${file.path} (${Math.round(file.size / 1024)} KB) -> ${target}`);
  if (!APPLY) continue;

  const { data: blob, error: downloadError } = await supabase.storage.from(BUCKET).download(file.path);
  if (downloadError || !blob) {
    console.warn(`  ! download failed: ${downloadError?.message}`);
    continue;
  }
  const input = Buffer.from(await blob.arrayBuffer());
  const output = await sharp(input)
    .rotate()
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  if (output.length >= input.length) {
    console.log("  = no gain, skipped");
    continue;
  }

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(target, output, {
    contentType: "image/webp",
    cacheControl: CACHE,
    upsert: false,
  });
  if (uploadError && !/already exists|Duplicate/i.test(uploadError.message)) {
    console.warn(`  ! upload failed: ${uploadError.message}`);
    continue;
  }
  const rows = await rewriteReferences(file.path, target);
  saved += input.length - output.length;
  console.log(`  ok: ${Math.round(output.length / 1024)} KB, ${rows} row(s) updated`);
}

if (APPLY) console.log(`Done. About ${Math.round(saved / 1024)} KB less to download per visit of those images.`);
