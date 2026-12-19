const saturation = 0.9043;
const lightness = 0.5902;

// Match contrast-color()'s black/white choice in older browsers.
export function buttonInk(hue: number) {
  const amplitude = saturation * Math.min(lightness, 1 - lightness);
  function linearChannel(offset: number) {
    const phase = (offset + hue / 30) % 12;
    const channel = lightness - amplitude * Math.max(-1, Math.min(phase - 3, 9 - phase, 1));
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }
  const luminance = 0.2126 * linearChannel(0) + 0.7152 * linearChannel(8) + 0.0722 * linearChannel(4);
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? "black" : "white";
}
