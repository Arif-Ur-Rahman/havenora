/**
 * Prepares the property photos for the website.
 *
 * Reads the original downloads in assets-raw/photos/ (git-ignored, because the
 * photographer's file names contain the street address) and writes cleaned
 * copies to src/assets/photos/:
 *
 * - renamed by area and number (living-01.jpg, ...)
 * - details that would reveal the address, such as a house number, painted out
 * - all embedded metadata removed (EXIF, GPS, XMP, IPTC), colours in sRGB
 * - at most 2400 px on the longest side
 *
 * Usage: pnpm photos
 */
import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const SOURCE_DIR = "assets-raw/photos";
const OUTPUT_DIR = "src/assets/photos";
const MAX_SIZE = 2400;
const JPEG_QUALITY = 88;

/**
 * Each original file name starts with the photographer's number, for example
 * "01_<address>.jpg". Each entry maps that number to the photo's new name,
 * in gallery order.
 *
 * `cover` lists rectangles, in pixels of the original image, to paint over
 * with the colour just below them.
 */
const PHOTOS = [
  {
    original: "01",
    name: "outside-01",
    // House number on the letterbox
    cover: [{ left: 1822, top: 920, width: 32, height: 34 }],
  },
  { original: "02", name: "outside-02" },
  { original: "12", name: "outside-03" },
  { original: "13", name: "outside-04" },
  { original: "28", name: "outside-05" },
  { original: "27", name: "outside-06" },

  { original: "09", name: "living-01" },
  { original: "10", name: "living-02" },
  { original: "11", name: "living-03" },
  { original: "21", name: "living-04" },
  { original: "22", name: "living-05" },
  { original: "16", name: "living-06" },

  { original: "26", name: "kitchen-01" },
  { original: "25", name: "kitchen-02" },
  { original: "08", name: "kitchen-03" },
  { original: "07", name: "kitchen-04" },

  { original: "05", name: "bedroom-01" },
  { original: "06", name: "bedroom-02" },
  { original: "04", name: "bedroom-03" },
  { original: "18", name: "bedroom-04" },
  { original: "17", name: "bedroom-05" },
  { original: "19", name: "bedroom-06" },
  { original: "20", name: "bedroom-07" },

  { original: "03", name: "bathroom-01" },
  { original: "14", name: "bathroom-02" },
  { original: "10202026", name: "bathroom-03" },
  { original: "15", name: "bathroom-04" },

  { original: "23", name: "workspace-01" },
  { original: "24", name: "workspace-02" },
];

/** A solid patch in the colour of the strip just below `area`. */
async function coverPatch(image, area) {
  const sample = {
    left: area.left,
    top: area.top + area.height + 4,
    width: area.width,
    height: 12,
  };
  // stats() reads the whole input, so cut the sample out first.
  const strip = await sharp(image).extract(sample).png().toBuffer();
  const { channels } = await sharp(strip).stats();
  const [r, g, b] = channels.map((channel) => Math.round(channel.mean));
  return {
    input: {
      create: {
        width: area.width,
        height: area.height,
        channels: 3,
        background: { r, g, b },
      },
    },
    left: area.left,
    top: area.top,
  };
}

async function processPhoto(file, { name, cover = [] }) {
  // Work on an upright, lossless copy at full size so the cover rectangles
  // line up with the original image.
  const upright = await sharp(file).rotate().png().toBuffer();
  const patches = await Promise.all(
    cover.map((area) => coverPatch(upright, area)),
  );
  const cleaned = await sharp(upright).composite(patches).png().toBuffer();

  // sharp drops all metadata and converts to sRGB unless told otherwise.
  const output = path.join(OUTPUT_DIR, `${name}.jpg`);
  const info = await sharp(cleaned)
    .resize({
      width: MAX_SIZE,
      height: MAX_SIZE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
    .toFile(output);

  return { output, ...info };
}

async function main() {
  const files = (await readdir(SOURCE_DIR))
    .filter((file) => /\.jpe?g$/i.test(file))
    .sort();

  const byNumber = new Map(files.map((file) => [file.split("_")[0], file]));
  const known = new Set(PHOTOS.map((photo) => photo.original));
  const unknown = [...byNumber.keys()].filter((number) => !known.has(number));
  const missing = [...known].filter((number) => !byNumber.has(number));
  if (unknown.length || missing.length) {
    // Print numbers only: the full original names contain the address.
    if (unknown.length) {
      console.error(`No new name for photo number(s): ${unknown.join(", ")}`);
    }
    if (missing.length) {
      console.error(`No original found for number(s): ${missing.join(", ")}`);
    }
    console.error("Update PHOTOS in scripts/process-photos.mjs.");
    process.exitCode = 1;
    return;
  }

  await mkdir(OUTPUT_DIR, { recursive: true });
  for (const photo of PHOTOS) {
    const file = path.join(SOURCE_DIR, byNumber.get(photo.original));
    const { output, width, height, size } = await processPhoto(file, photo);
    const kb = Math.round(size / 1024);
    console.log(`${output}  ${width}x${height}  ${kb} KB`);
  }

  const expected = new Set(PHOTOS.map((photo) => `${photo.name}.jpg`));
  const stale = (await readdir(OUTPUT_DIR)).filter(
    (file) => !expected.has(file),
  );
  if (stale.length) {
    console.warn(`Not produced by this script: ${stale.join(", ")}`);
  }
}

await main();
