// Shared by the browser shader and the offline WebP generator.
export const washTransforms = {
  lavender: { offset: 5.4, angle: 0.62 },
  lagoon: { offset: 37.2, angle: -0.37 },
  apricot: { offset: 18.2, angle: 0.87 },
} as const;

export function createNoiseGrid() {
  let seed = 123456;
  return Float32Array.from({ length: 256 * 256 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 2 ** 32) * 2 - 1;
  });
}
