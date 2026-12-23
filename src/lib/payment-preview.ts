import type { APIRoute } from "astro";
import sharp from "sharp";
import { previewPalette } from "./theme";
import { getPaymentRequest, getPublicProfile } from "../db/payments";
import { formatEuros, getRecipientName, isPaymentEnabled } from "./payment";
import { glyphs, units } from "../assets/preview-type.json";

const assets = import.meta.env.DEV ? "public" : "dist/client";
type Palette = ReturnType<typeof previewPalette>;

const maxWidth = 1040;
const preferredSize = 80;
const space = glyphs[" "].advance;

function textRun(text: string, isBold = false) {
  let width = 0;
  const paths = Array.from(text.normalize("NFC").replace(/[\u00a0\u202f]/g, " "), (character) => {
    const glyph = glyphs[character as keyof typeof glyphs] ?? glyphs["?"];
    const x = width;
    width += glyph.advance;
    return glyph.path ? `<path transform="translate(${x} 0)" d="${glyph.path}"/>` : "";
  });
  return { width, paths: paths.join(""), isBold };
}

type Run = ReturnType<typeof textRun>;

function lineWidth(runs: Run[]) {
  return runs.reduce((width, run) => width + run.width, 0) + (runs.length - 1) * space;
}

function renderLine(runs: Run[], centerY: number, size: number, palette: Palette) {
  const scale = size / units;
  const x = (1200 - lineWidth(runs) * scale) / 2;
  const baseline = centerY + units * scale * 0.34;
  let offset = 0;
  const content = runs.map((run) => {
    const start = offset;
    offset += run.width + space;
    const ink = run.isBold ? palette.emphasis : palette.muted;
    return `<g transform="translate(${start} 0)" fill="${ink}" stroke="${ink}" stroke-width="${run.isBold ? 48 : 0}">${run.paths}</g>`;
  });
  return `<g transform="translate(${x} ${baseline}) scale(${scale} ${-scale})"
    stroke-linejoin="round">${content.join("")}</g>`;
}

function paymentText(name: string, palette: Palette, amountInCents?: number) {
  const intro = amountInCents
    ? [textRun("Sende"), textRun(formatEuros(amountInCents), true)]
    : [textRun("Zahlung an")];
  const words = name
    .trim()
    .split(/\s+/)
    .map((word) => textRun(word, true));
  const recipient = amountInCents ? [textRun("an"), ...words] : [...words, textRun("senden")];
  const sentence = [...intro, ...recipient];
  const firstGroup = amountInCents ? recipient.slice(0, 2) : recipient.slice(0, 1);
  const widestGroup = Math.max(
    lineWidth(intro),
    lineWidth(firstGroup),
    ...words.map((word) => word.width),
  );
  const size = Math.min(preferredSize, (maxWidth * units) / widestGroup);
  const fits = (runs: Run[]) => lineWidth(runs) * size <= maxWidth * units;
  if (fits(sentence)) return renderLine(sentence, 315, size, palette);

  // Keep the amount together and start the recipient on a fresh line.
  const lines = [intro];
  let line = firstGroup;
  for (const run of recipient.slice(firstGroup.length)) {
    if (line.length && !fits([...line, run])) {
      lines.push(line);
      line = [];
    }
    line.push(run);
  }
  lines.push(line);
  const fontSize = Math.min(size, 510 / (lines.length * 1.24));
  return lines
    .map((runs, index) => {
      const centerY = 315 + (index - (lines.length - 1) / 2) * fontSize * 1.24;
      return renderLine(runs, centerY, fontSize, palette);
    })
    .join("");
}

export const GET: APIRoute = async ({ params }) => {
  const key = params.handle ?? "";
  // Quick links use a distinct image path for each amount in cents.
  const quickLink = /^([a-z0-9_]{3,30})(?:-([1-9]\d{0,10}))?$/.exec(key);
  const paymentRequest = /^r-[A-Za-z0-9_-]{24}$/.test(key)
    ? getPaymentRequest(key.slice(2))
    : undefined;
  const profile = quickLink ? getPublicProfile(quickLink[1]) : paymentRequest?.profile;
  const amountInCents = quickLink?.[2] ? Number(quickLink[2]) : paymentRequest?.amountInCents;
  if (!profile || !isPaymentEnabled(profile) || paymentRequest?.status === "revoked")
    return new Response(null, { status: 404 });

  const palette = previewPalette(profile.themeHue);
  const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    ${paymentText(getRecipientName(profile), palette, amountInCents)}
  </svg>`;
  const image = await sharp(`${assets}/backgrounds/wash-mask.webp`)
    .resize(1200, 630)
    .flatten({ background: palette.primary })
    .composite([
      { input: `${assets}/grain.png`, tile: true },
      {
        input: {
          create: { width: 1200, height: 630, channels: 4, background: "rgba(255,255,255,0.55)" },
        },
      },
      { input: Buffer.from(overlay) },
    ])
    .jpeg({ quality: 91 })
    .toBuffer();
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/jpeg" } });
};
