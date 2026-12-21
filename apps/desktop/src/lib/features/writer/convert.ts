import { fontFaces, readFont, toBase64, type Typeface } from "$lib/typefaces";
import type { PageSetup } from "./schema";
import { documentCss } from "./styles";

/** Converts other formats to HTML that the editor can read. Word files need no network. */
export async function toHtml(name: string, data: ArrayBuffer): Promise<string> {
  const extension = name.split(".").pop()?.toLowerCase();
  if (extension === "docx") {
    const { default: mammoth } = await import("mammoth");
    return (await mammoth.convertToHtml({ arrayBuffer: data })).value;
  }
  const text = new TextDecoder().decode(data);
  if (extension === "html" || extension === "htm") return text;
  if (extension === "txt" || extension === "md") {
    const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    return text
      .split(/\r?\n/)
      .map((line) => `<p>${escape(line)}</p>`)
      .join("");
  }
  throw new Error("Writer puede importar archivos .docx, .html, .txt y .md.");
}

/** A web page with everything it needs inside. `faces` are the rules for its fonts. */
export function toHtmlFile(title: string, body: string, setup: PageSetup, faces = ""): string {
  const escaped = title.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escaped}</title>
<style>${faces && `\n${faces}`}${documentCss(setup)}
</style>
</head>
<body>
${withToc(body)}
</body>
</html>
`;
}

/** Fills the tables of contents, which the editor draws on its own, with links to the headings. */
export function withToc(html: string): string {
  if (!html.includes("data-toc")) return html;
  const { body } = new DOMParser().parseFromString(html, "text/html");
  const links = [...body.querySelectorAll("h1, h2, h3")].filter((h) => h.textContent?.trim() && !h.closest("[data-callout]")).map((heading, i) => {
    heading.id ||= `titulo-${i + 1}`;
    const link = document.createElement("a");
    link.href = `#${heading.id}`;
    link.dataset.level = heading.localName[1];
    link.textContent = heading.textContent;
    return link;
  });
  for (const toc of body.querySelectorAll("[data-toc]")) toc.replaceChildren(...links.map((l) => l.cloneNode(true)));
  return body.innerHTML;
}

/** Bytes of a font as an address that needs no file. */
export async function embedFonts(fonts: Typeface[]): Promise<string> {
  const data = new Map<string, string>();
  for (const { files } of fonts) for (const { file, url } of files) data.set(file, `data:font/woff;base64,${toBase64(await readFont(url))}`);
  return fontFaces(fonts, (file) => data.get(file)!);
}
