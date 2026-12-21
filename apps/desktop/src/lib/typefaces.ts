/** Free fonts that come with the app, so they look the same on every computer and in PDF files and websites. */
export interface Typeface {
  name: string;
  /** Value for the `font-family` property. */
  css: string;
  /** What it is good for, to group them. */
  group: "Limpias" | "Clásicas" | "Titulares" | "Manuscritas" | "Máquina de escribir";
  /** Files with a weight of 400 and 700, upright and italic. Some fonts do not have all of them. */
  files: { file: string; url: string; weight: number; italic: boolean }[];
}

// WOFF and not WOFF2, which the PDF library cannot cut to the letters that are used.
const urls = import.meta.glob<string>(
  "/node_modules/@fontsource/*/files/*-latin-{400,700}-{normal,italic}.woff",
  { query: "?url", import: "default", eager: true },
);

const typeface = (group: Typeface["group"], name: string, fallback = "sans-serif"): Typeface => {
  const id = name.toLowerCase().replaceAll(" ", "-");
  const files = Object.entries(urls).flatMap(([path, url]) => {
    const [, file, family, weight, style] = /\/((.+)-latin-(\d+)-(\w+)\.woff)$/.exec(path.replace(/.*\/files/, "")) ?? [];
    return family === id ? [{ file, url, weight: Number(weight), italic: style === "italic" }] : [];
  });
  return { name, group, css: `"${name}", ${fallback}`, files };
};

export const typefaces: Typeface[] = [
  ...["Montserrat", "Poppins", "Open Sans", "Lato", "Raleway", "Nunito", "Quicksand", "DM Sans"].map((n) => typeface("Limpias", n)),
  ...["Lora", "Merriweather", "Playfair Display", "EB Garamond", "Cormorant Garamond", "Bitter", "Roboto Slab"].map((n) =>
    typeface("Clásicas", n, "serif"),
  ),
  ...["Oswald", "Bebas Neue", "Archivo Black"].map((n) => typeface("Titulares", n)),
  ...["Caveat", "Dancing Script", "Pacifico"].map((n) => typeface("Manuscritas", n, "cursive")),
  ...["Source Code Pro", "Special Elite"].map((n) => typeface("Máquina de escribir", n, "monospace")),
];

/** Rules that load some fonts. `address` says where each file is. */
export const fontFaces = (fonts: Typeface[], address: (file: string, url: string) => string) =>
  fonts
    .flatMap(({ name, files }) =>
      files.map(
        ({ file, url, weight, italic }) =>
          `@font-face { font-family: "${name}"; font-weight: ${weight}; font-style: ${italic ? "italic" : "normal"}; font-display: swap; src: url("${address(file, url)}") format("woff") }`,
      ),
    )
    .join("\n");

/** Rules for the app itself and for its previews, which have no address of their own. */
export const appFonts = (fonts = typefaces) => fontFaces(fonts, (_, url) => new URL(url, location.origin).href);

export async function readFont(url: string): Promise<Uint8Array> {
  return new Uint8Array(await (await fetch(url)).arrayBuffer());
}
export const toBase64 = (bytes: Uint8Array) => btoa(bytes.reduce((text, byte) => text + String.fromCharCode(byte), ""));
