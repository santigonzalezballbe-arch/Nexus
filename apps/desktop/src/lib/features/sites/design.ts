import { contrast, inkOn, parseColor } from "$lib/colors";
import { fontFaces, typefaces, type Typeface } from "$lib/typefaces";
import { STYLESHEET } from "./stylesheet";

export interface Palette {
  label: string;
  background: string;
  soft: string;
  text: string;
  muted: string;
  line: string;
  main: string;
}
const palette = (label: string, main: string, background = "#ffffff", soft = "#f4f5f7", text = "#1b1c1f", muted = "#5f6167", line = "#e2e4e8"): Palette => ({
  label, background, soft, text, muted, line, main,
});
export const palettes: Palette[] = [
  palette("Turquesa", "#0b7480"),
  palette("Azul", "#1d4ed8", "#ffffff", "#f1f5fe", "#101828", "#55607a", "#dfe5f3"),
  palette("Bosque", "#1f6b45", "#fdfdf9", "#eff4ec", "#1c2a22", "#566259", "#dde5da"),
  palette("Terracota", "#b4532a", "#fffbf7", "#f9efe6", "#2d1f19", "#75625a", "#ecdccf"),
  palette("Vino", "#7d2540", "#fffcfb", "#f8eff0", "#2a171c", "#6e5a5f", "#ecdcdf"),
  palette("Arena", "#80613a", "#fbf8f2", "#f2ebdf", "#2b261e", "#6b6354", "#e5dccb"),
  palette("Sol", "#f2b705", "#ffffff", "#fff8e1", "#1f1c14", "#645f50", "#efe6c8"),
  palette("Rosa", "#c2347a", "#fffcfd", "#fdf0f6", "#2b1822", "#735b67", "#f2dce7"),
  palette("Lavanda", "#6d4bc3", "#fdfcff", "#f3effc", "#1f1a2e", "#625c74", "#e4ddf3"),
  palette("Tinta", "#1b1c1f", "#ffffff", "#f3f3f2", "#1b1c1f", "#5f6167", "#e0e0de"),
  palette("Noche", "#8fb1ff", "#101216", "#1a1e25", "#f3f4f6", "#a9afbb", "#2c313b"),
  palette("Lima", "#c6f24e", "#0e0f12", "#1a1c20", "#f5f6f2", "#a9ada3", "#2d3032"),
];

export interface Letters {
  label: string;
  titles: Typeface | null;
  text: Typeface | null;
}
const face = (name: string) => typefaces.find((t) => t.name === name)!;
export const letters: Letters[] = [
  { label: "Del sistema", titles: null, text: null },
  ...[
    ["Moderna", "Montserrat", "Open Sans"],
    ["Amable", "Poppins", "Poppins"],
    ["Elegante", "Playfair Display", "Lato"],
    ["Literaria", "Lora", "Lora"],
    ["Limpia", "DM Sans", "DM Sans"],
    ["Fina", "Raleway", "Raleway"],
    ["Con fuerza", "Oswald", "Open Sans"],
    ["Cartel", "Bebas Neue", "DM Sans"],
    ["Clásica", "Cormorant Garamond", "EB Garamond"],
    ["Sólida", "Roboto Slab", "Lato"],
    ["A mano", "Caveat", "Nunito"],
  ].map(([label, titles, text]) => ({ label, titles: face(titles), text: face(text) })),
];

export const corners = [
  { label: "Rectas", value: "0px" },
  { label: "Suaves", value: "14px" },
  { label: "Redondas", value: "28px" },
];

const ROOT = /:root\s*\{[^}]*\}/;
const property = (name: string) => new RegExp(`(--${name}\\s*:\\s*)([^;}]+)`);

/** A value of the site, or null if its style sheet does not have it. */
export const read = (css: string, name: string): string | null => property(name).exec(ROOT.exec(css)?.[0] ?? "")?.[2].trim() ?? null;

function write(css: string, values: Record<string, string>): string {
  return css.replace(ROOT, (root) => {
    for (const [name, value] of Object.entries(values)) {
      root = property(name).test(root) ? root.replace(property(name), (_, start: string) => start + value) : root.replace(/\s*\}$/, `\n  --${name}: ${value};\n}`);
    }
    return root;
  });
}
/** Sites made with other programs can have styles that these changes would not reach. */
export const isAdjustable = (css: string) => read(css, "principal") !== null;

/** The main color, unless words in it would be hard to read on the page. */
const link = (color: string, background: string) => (contrast(color, background) >= 4 ? "var(--principal)" : "var(--texto)");

export const setPalette = (css: string, p: Palette) =>
  write(css, {
    fondo: p.background,
    suave: p.soft,
    texto: p.text,
    secundario: p.muted,
    borde: p.line,
    principal: p.main,
    "sobre-principal": inkOn(p.main),
    enlace: link(p.main, p.background),
  });
export const setMain = (css: string, color: string) =>
  write(css, { principal: color, "sobre-principal": inkOn(color), enlace: link(color, parseColor(read(css, "fondo") ?? "") ?? "#ffffff") });
export const setCorners = (css: string, value: string) => write(css, { radio: value });

const SYSTEM = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const FACES = /\/\* Letras \*\/[\s\S]*?\/\* Fin de las letras \*\/\n*/;
/** Only the upright ones: browsers slant them when a text is in italics. */
const upright = (t: Typeface): Typeface => ({ ...t, files: t.files.filter((f) => !f.italic) });

export function setLetters(css: string, { titles, text }: Letters): string {
  const used = lettersFiles({ titles, text });
  const faces = used.length ? `/* Letras */\n${fontFaces(used, (file) => `fuentes/${file}`)}\n/* Fin de las letras */\n\n` : "";
  return faces + write(css.replace(FACES, ""), { fuente: text?.css ?? SYSTEM, titulares: titles?.css ?? "var(--fuente)" });
}
/** Fonts that a site needs in its folder. */
export const lettersFiles = ({ titles, text }: Pick<Letters, "titles" | "text">) =>
  [...new Set([titles, text])].filter((t) => t !== null).map(upright);

export const isLetters = (css: string, { titles, text }: Letters) =>
  (read(css, "fuente") ?? SYSTEM) === (text?.css ?? SYSTEM) && (read(css, "titulares") ?? "var(--fuente)") === (titles?.css ?? "var(--fuente)");

/** A new style sheet with a look. */
export function stylesheet(look: { palette: string; letters: string; corners?: string }): string {
  let css = setPalette(STYLESHEET, palettes.find((p) => p.label === look.palette)!);
  css = setLetters(css, letters.find((l) => l.label === look.letters)!);
  return look.corners ? setCorners(css, look.corners) : css;
}
