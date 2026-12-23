import { readFile, writeFile } from "node:fs/promises";
import { create } from "fontkitten";

// Export the exact Inter outlines so previews work without OS fonts in Docker.
const font = create(await readFile("public/fonts/inter.woff2"));
if (font.isCollection) throw Error("Expected a single Inter font");
const glyphs = Object.fromEntries(
  font.characterSet
    .filter((code) => code >= 32)
    .map((code) => {
      const glyph = font.glyphForCodePoint(code);
      return [
        String.fromCodePoint(code),
        { path: glyph.path.toSVG(), advance: glyph.advanceWidth },
      ];
    }),
);
await writeFile("src/assets/preview-type.json", JSON.stringify({ units: font.unitsPerEm, glyphs }));
