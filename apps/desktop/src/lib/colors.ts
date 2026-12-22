export interface Swatch {
  value: string;
  label: string;
}

/** Document colors. They are saved in files, so they do not depend on the theme of the app. */
const hues = [
  { name: "Rojo", light: "#fbd9d5", base: "#c0392b" },
  { name: "Naranja", light: "#fde0cb", base: "#c2571a" },
  { name: "Amarillo", light: "#fdf0b5", base: "#a87900" },
  { name: "Verde", light: "#d2f0dc", base: "#1f8a54" },
  { name: "Turquesa", light: "#cdeef1", base: "#0f7f8c" },
  { name: "Azul", light: "#d9e5fd", base: "#2a5fd0" },
  { name: "Violeta", light: "#e5dcfa", base: "#6d4bc3" },
  { name: "Rosa", light: "#fbd9e6", base: "#b82f6b" },
];

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;

/** `amount` of `b` over `a`, from 0 to 1. */
export function mix(a: string, b: string, amount: number): string {
  const to = channels(b);
  return toHex(channels(a).map((n, i) => n + (to[i] - n) * amount));
}

/** Rows from light to dark, with one column per hue. */
export const palette: Swatch[][] = [
  [{ value: "#ffffff", label: "Blanco" }, ...hues.map((h) => ({ value: h.light, label: `${h.name} claro` }))],
  [{ value: "#e8e9ec", label: "Gris claro" }, ...hues.map((h) => ({ value: mix(h.light, h.base, 0.35), label: `${h.name} suave` }))],
  [{ value: "#b5b8bf", label: "Gris medio" }, ...hues.map((h) => ({ value: mix(h.light, h.base, 0.68), label: `${h.name} medio` }))],
  [{ value: "#6b7280", label: "Gris" }, ...hues.map((h) => ({ value: h.base, label: h.name }))],
  [{ value: "#1b1c1f", label: "Negro" }, ...hues.map((h) => ({ value: mix(h.base, "#000000", 0.42), label: `${h.name} oscuro` }))],
];

/** How bright a color looks, from 0 to 1. */
function brightness(color: string): number {
  const [r, g, b] = channels(color).map((n) => (n / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Black or white, whichever reads better on a color. */
export const inkOn = (background: string) => (brightness(background) > 0.3 ? "#1b1c1f" : "#ffffff");

/** Difference between two colors, from 1 to 21. Small text needs 4.5 to be easy to read. */
export function contrast(a: string, b: string): number {
  const [dark, light] = [brightness(a), brightness(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

/** Reads "#abc", "aabbcc" or "rgb(1, 2, 3)" as "#rrggbb". Null if it is not a color. */
export function parseColor(text: string): string | null {
  const clean = text.trim().toLowerCase();
  const short = /^#?([\da-f])([\da-f])([\da-f])$/.exec(clean);
  if (short) return `#${short.slice(1).map((c) => c + c).join("")}`;
  const long = /^#?([\da-f]{6})$/.exec(clean);
  if (long) return `#${long[1]}`;
  const rgb = /^rgb\((\d+),? *(\d+),? *(\d+)\)$/.exec(clean)?.slice(1).map(Number);
  return rgb?.every((n) => n < 256) ? toHex(rgb) : null;
}

/** Hue from 0 to 360, saturation and value from 0 to 1. */
export type Hsv = [h: number, s: number, v: number];
export function toHsv(hex: string): Hsv {
  const [r, g, b] = channels(hex).map((n) => n / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, max ? d / max : 0, max];
}
export function fromHsv([h, s, v]: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return toHex([f(5), f(3), f(1)]);
}
