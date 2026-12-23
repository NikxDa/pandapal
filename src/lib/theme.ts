const saturation = 0.9043;
const lightness = 0.5902;

function hueChannels(hue: number, chroma = saturation, level = lightness) {
  const amplitude = chroma * Math.min(level, 1 - level);
  return [0, 8, 4].map((offset) => {
    const phase = (offset + hue / 30) % 12;
    return level - amplitude * Math.max(-1, Math.min(phase - 3, 9 - phase, 1));
  });
}

export function previewPalette(hue: number) {
  function hex(channels: number[]) {
    return (
      "#" +
      channels
        .map((channel) =>
          Math.round(channel * 255)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  }
  return {
    primary: hex(hueChannels(hue)),
    emphasis: hex(hueChannels(hue, 0.54, 0.18)),
    muted: hex(hueChannels(hue, 0.21, 0.33)),
  };
}

// Match contrast-color()'s black/white choice in older browsers.
export function buttonInk(hue: number) {
  const [red, green, blue] = hueChannels(hue).map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? "black" : "white";
}
