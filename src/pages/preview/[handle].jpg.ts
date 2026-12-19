import type { APIRoute } from "astro";
import sharp from "sharp";
import { getPublicProfile } from "../../db/payments";
import { isPaymentEnabled } from "../../lib/payment";
import { glyphs, units } from "../../assets/preview-type.json";

const backgroundPath = import.meta.env.DEV
  ? "public/payment-preview.jpg"
  : "dist/client/payment-preview.jpg";

function textLine(text: string, centerY: number, isHandle = false) {
  let width = 0;
  const paths = Array.from(text, character => {
    const glyph = glyphs[character as keyof typeof glyphs];
    const x = width;
    width += glyph.advance;
    return glyph.path ? `<path transform="translate(${x} 0)" d="${glyph.path}"/>` : "";
  });
  const scale = Math.min((isHandle ? 122 : 54) / units, 1040 / width);
  const x = (1200 - width * scale) / 2;
  const baseline = centerY + units * scale * 0.34;
  const ink = isHandle ? "#1c1649" : "#484265";
  return `<g transform="translate(${x} ${baseline}) scale(${scale} ${-scale})"
    fill="${ink}" stroke="${ink}" stroke-width="${isHandle ? 78 : 18}" stroke-linejoin="round">
    ${paths.join("")}
  </g>`;
}

export const GET: APIRoute = async ({ params }) => {
  const handle = params.handle ?? "";
  if (!/^[a-z0-9_]{3,30}$/.test(handle)) return new Response(null, { status: 404 });
  const profile = getPublicProfile(handle);
  if (!profile || !isPaymentEnabled(profile)) return new Response(null, { status: 404 });

  const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    ${textLine("Geld an", 193)}
    ${textLine("@" + handle, 311, true)}
    ${textLine("senden", 439)}
  </svg>`;
  const image = await sharp(backgroundPath)
    .composite([{ input: Buffer.from(overlay) }])
    .jpeg({ quality: 91 })
    .toBuffer();
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/jpeg" } });
};
