export const backgrounds = ["lavender", "lagoon", "apricot"] as const;
export type Background = (typeof backgrounds)[number];
export const defaultBackground = backgrounds[0];
