import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { createNoiseGrid, washTransforms } from "../src/lib/wash.ts";

const isShaderMask = process.argv.includes("--mask");
const width = isShaderMask ? 1440 : 1920;
const height = isShaderMask ? 960 : 1280;
const outputDirectory = resolve(
  process.argv.slice(2).find((arg) => arg !== "--mask") ?? "public/backgrounds",
);

const themes = [
  { name: "lavender", pigment: [143, 139, 239], paper: [252, 250, 255] },
  { name: "lagoon", pigment: [69, 180, 197], paper: [248, 255, 253] },
  { name: "apricot", pigment: [248, 149, 102], paper: [255, 253, 245] },
] as const;

// Reuse a seeded 256 × 256 noise grid so rendering order doesn't affect the result.
const grid = createNoiseGrid();
if (isShaderMask) {
  // Match the shader's normalized R8 noise texture.
  grid.forEach((value, index) => {
    grid[index] = Math.round((value + 1) * 127.5) / 127.5 - 1;
  });
}

function smooth(value: number) {
  return value * value * (3 - 2 * value);
}

function mix(start: number, end: number, weight: number) {
  return start + (end - start) * weight;
}

function noise(x: number, y: number) {
  const column = Math.floor(x);
  const row = Math.floor(y);
  const horizontal = smooth(x - column);
  const vertical = smooth(y - row);
  if (isShaderMask) {
    const left = column & 255;
    const right = (column + 1) & 255;
    const top = (row & 255) * 256;
    const bottom = ((row + 1) & 255) * 256;
    return mix(
      mix(grid[top + left], grid[top + right], horizontal),
      mix(grid[bottom + left], grid[bottom + right], horizontal),
      vertical,
    );
  }
  const index = (column + row * 256) & 65535;
  const top = mix(grid[index], grid[(index + 1) & 65535], horizontal);
  const bottom = mix(grid[(index + 256) & 65535], grid[(index + 257) & 65535], horizontal);
  return mix(top, bottom, vertical);
}

function cloud(x: number, y: number, layers: number, decay: number) {
  let amplitude = 1;
  let total = 0;
  for (let layer = 0; layer < layers; layer++) {
    total += amplitude * noise(x, y);
    // Rotate and scale successive layers to avoid visible grid alignment.
    const previousX = x;
    x = 1.61 * x + 1.24 * y + 50;
    y = 1.61 * y - 1.24 * previousX + 80;
    amplitude *= decay;
  }
  return total;
}

function pigmentWeight(x: number, y: number) {
  const warpX = cloud(x * 1.7, y * 1.75, 5, 0.45);
  const warpY = cloud(x * 1.6 + 20, y * 1.9 + 5, 6, 0.45);
  const warpedX = x + 0.15 * warpX;
  const warpedY = y + 0.16 * warpY;
  const base = cloud(warpedX * 2.15, warpedY * 2.2, 4, 0.37);

  // Stretch the fine detail along the bends of the larger wash.
  const bend = cloud(warpedX * 2.8 + 10, warpedY * 3.1, 5, 0.45);
  const flow = warpedY + 0.074 * bend + 0.022 * cloud(5 * warpedX, 6 * warpedY, 6, 0.48);
  const plume =
    noise(warpedX * 2.4, flow * 8) +
    0.53 * noise(warpedX * 4, flow * 16) +
    0.27 * noise(warpedX * 6, flow * 38);
  const flecks =
    0.13 * noise(warpedX * 10, flow * 78) +
    0.07 * noise(warpedX * 22, flow * 170) +
    0.04 * noise(warpedX * 34, flow * 350);
  const tone = 0.39 + 0.42 * base + 0.155 * plume + 0.08 * warpX + flecks * 0.62;
  return 0.5 + 0.5 * Math.tanh((tone - 0.5) * 2.25);
}

await mkdir(outputDirectory, { recursive: true });
for (const { name, pigment, paper } of themes) {
  if (isShaderMask && name !== "lavender") continue;
  const { offset, angle } = washTransforms[name];
  const pixels = Buffer.alloc(width * height * (isShaderMask ? 4 : 3), 255);
  const center = isShaderMask ? 0.5 : 0;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  for (let row = 0; row < height; row++) {
    const y = (row + center) / height - 0.5;
    for (let column = 0; column < width; column++) {
      const x = ((column + center) / width - 0.5) * (width / height);
      const weight = pigmentWeight(cosine * x + sine * y + offset, cosine * y - sine * x + offset);
      if (isShaderMask) {
        pixels[(row * width + column) * 4 + 3] = Math.round(255 * (1 - weight));
        continue;
      }
      const pixel = (row * width + column) * 3;
      for (let channel = 0; channel < 3; channel++) {
        pixels[pixel + channel] = Math.round(mix(paper[channel], pigment[channel], weight));
      }
    }
  }
  if (isShaderMask) {
    await sharp(pixels, { raw: { width, height, channels: 4 } })
      .blur(1.5)
      .webp({ alphaQuality: 85 })
      .toFile(join(outputDirectory, "wash-mask.webp"));
    continue;
  }
  const output = join(outputDirectory, name + ".webp");
  await sharp(pixels, { raw: { width, height, channels: 3 } })
    .blur(2.2)
    .webp({ quality: 89 })
    .toFile(output);
  console.log(output);
}
