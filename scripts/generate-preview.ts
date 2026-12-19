import sharp from "sharp";
import { readFile, writeFile } from "node:fs/promises";
import { create } from "fontkitten";

const css = await readFile("src/shared.css", "utf8");
const primary = css.match(/--color-primary:\s*(#[\da-f]+)/i)?.[1];
if (!primary) throw Error("Missing primary color");

await sharp("public/backgrounds/wash-mask.webp")
  .resize(1200, 630)
  .flatten({ background: primary })
  .composite([
    { input: "public/grain.png", tile: true },
    { input: { create: { width: 1200, height: 630, channels: 4, background: "rgba(255,255,255,0.55)" } } },
  ])
  .jpeg({ quality: 95 })
  .toFile("public/payment-preview.jpg");

// Export the exact Inter outlines so previews work without OS fonts in Docker.
const font = create(await readFile("public/fonts/inter.woff2"));
if (font.isCollection) throw Error("Expected a single Inter font");
const characters = "Geld an senden@abcdefghijklmnopqrstuvwxyz0123456789_";
const glyphs = Object.fromEntries([...new Set(characters)].map(character => {
  const glyph = font.glyphForCodePoint(character.charCodeAt(0));
  return [character, { path: glyph.path.toSVG(), advance: glyph.advanceWidth }];
}));
await writeFile("src/assets/preview-type.json", JSON.stringify({ units: font.unitsPerEm, glyphs }));
