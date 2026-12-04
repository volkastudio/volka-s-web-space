// Converts the pillar photographs in public/pillars from PNG to WebP (max 1600 px wide),
// moves the PNG originals out of public/ so they are not shipped, and switches
// src/data/pillar-images.ts to use ".webp".
//
// Run from the project root:  node scripts/optimize-pillar-images.mjs
import { mkdir, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const dir = "public/pillars";
const archive = "design-source/pillars";
const dataFile = "src/data/pillar-images.ts";
const MAX_WIDTH = 1600;

const files = (await readdir(dir)).filter((file) => file.endsWith(".png"));
if (files.length === 0) {
  console.log("No PNG left in public/pillars. Nothing to do.");
  process.exit(0);
}

await mkdir(archive, { recursive: true });

let before = 0;
let after = 0;
for (const file of files) {
  const input = path.join(dir, file);
  const output = path.join(dir, file.replace(/\.png$/, ".webp"));
  before += (await stat(input)).size;
  await sharp(input)
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(output);
  after += (await stat(output)).size;
  await rename(input, path.join(archive, file));
  console.log(`${file} -> ${path.basename(output)}`);
}

const source = await readFile(dataFile, "utf8");
await writeFile(dataFile, source.replace('const EXT = "png"', 'const EXT = "webp"'));

const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1);
console.log(`\n${files.length} images: ${mb(before)} MB -> ${mb(after)} MB`);
console.log(`Originals moved to ${archive}/ (outside public/).`);
