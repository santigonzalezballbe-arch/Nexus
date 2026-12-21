/** Marks each element of the preview with its position in the page, to find it in the source. */
export const ID = "data-nexus-id";

export const parse = (source: string) => new DOMParser().parseFromString(source, "text/html");

export function serialize(page: Document): string {
  const doctype = page.doctype ? `<!DOCTYPE ${page.doctype.name}>\n` : "";
  return `${doctype}${page.documentElement.outerHTML}\n`;
}

export const elementsOf = (page: Document) => [...page.querySelectorAll<HTMLElement>("*")];

const EDITOR_STYLE = `
[${ID}]{cursor:default!important}
[data-nexus-selected]{outline:2px solid #2a62d8!important;outline-offset:2px}
[${ID}]:not([data-nexus-selected],html,body):hover{outline:1px dashed #2a62d8;outline-offset:2px}
[contenteditable]{cursor:text!important;outline:2px solid #bd4a17!important;outline-offset:2px}`;

/**
 * Copy of the page for the preview. It never runs code: the scripts are removed, and a policy
 * blocks the ones written in attributes.
 */
export function preview(page: Document, base: string): Document {
  const copy = page.cloneNode(true) as Document;
  elementsOf(copy).forEach((e, i) => e.setAttribute(ID, String(i)));
  copy.querySelectorAll("script, noscript, base, iframe, object, embed, meta[http-equiv]").forEach((e) => e.remove());
  const policy = copy.createElement("meta");
  policy.httpEquiv = "Content-Security-Policy";
  policy.content = "script-src 'none'; form-action 'none'";
  const start = copy.createElement("base");
  start.href = base;
  const style = copy.createElement("style");
  style.textContent = EDITOR_STYLE;
  copy.head.prepend(policy, start);
  copy.head.append(style);
  return copy;
}

/** Images, styles and fonts from the Internet, which the preview does not load. */
export const usesInternet = (page: Document) =>
  elementsOf(page).some((e) => {
    const address = e.localName === "link" ? e.getAttribute("href") : e.getAttribute("src");
    return /^(https?:)?\/\//.test(address ?? "") && ["img", "link", "source", "video", "audio"].includes(e.localName);
  });

const INLINE = "a, abbr, b, br, cite, code, em, i, img, kbd, mark, q, s, small, span, strong, sub, sup, time, u, wbr";

/** The element whose text is edited when double-clicking `e`, if it only has text and marks inside. */
export function textBlock(e: Element): HTMLElement | null {
  let block = e;
  while (block.matches(INLINE) && block.parentElement && !block.matches(".boton") && onlyText(block.parentElement)) {
    block = block.parentElement;
  }
  return onlyText(block) && !block.matches("img, br, body, html") ? (block as HTMLElement) : null;
}
const onlyText = (e: Element) => e.textContent?.trim() !== "" && [...e.querySelectorAll("*")].every((c) => c.matches(INLINE));

/** Inner HTML of an edited element, without what the editor added. */
export function cleanHtml(e: HTMLElement): string {
  const copy = e.cloneNode(true) as HTMLElement;
  for (const child of copy.querySelectorAll("*")) {
    child.removeAttribute(ID);
    child.removeAttribute("data-nexus-selected");
  }
  // Browsers leave a line break at the end of what they edit.
  return copy.innerHTML.replace(/<br>$/, "");
}

/** Part of the page that holds `e`: a child of <main>, or of <body> outside it. */
export function sectionOf(e: Element): Element {
  let section = e;
  while (section.parentElement && !section.parentElement.matches("main, body")) section = section.parentElement;
  return section;
}

const names: Record<string, string> = {
  a: "Enlace", article: "Artículo", aside: "Lateral", blockquote: "Cita", button: "Botón", div: "Bloque",
  footer: "Pie", form: "Formulario", h1: "Título 1", h2: "Título 2", h3: "Título 3", h4: "Título 4",
  header: "Cabecera", img: "Imagen", li: "Elemento", main: "Contenido", nav: "Menú", ol: "Lista numerada",
  p: "Párrafo", section: "Sección", span: "Texto", table: "Tabla", ul: "Lista", video: "Vídeo",
};
export const nameOf = (e: Element) => names[e.localName] ?? `<${e.localName}>`;

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

export const blocks: { label: string; html: string }[] = [
  { label: "Texto", html: "<section>\n<h2>Título</h2>\n<p>Escribe aquí tu texto.</p>\n</section>" },
  {
    label: "Portada",
    html: '<section class="portada">\n<h1>Un titular claro</h1>\n<p>Una frase que explique qué ofreces.</p>\n<a class="boton" href="#">Empezar</a>\n</section>',
  },
  {
    label: "Tarjetas",
    html: `<section>\n<h2>Qué ofrezco</h2>\n<div class="tarjetas">\n${["Primera", "Segunda", "Tercera"]
      .map((n) => `<div class="tarjeta">\n<h3>${n}</h3>\n<p>Explica esta idea en un par de frases.</p>\n</div>`)
      .join("\n")}\n</div>\n</section>`,
  },
  {
    label: "Dos columnas",
    html: '<section>\n<div class="columnas">\n<div>\n<h2>Título</h2>\n<p>Texto de la primera columna.</p>\n</div>\n<div>\n<h2>Título</h2>\n<p>Texto de la segunda columna.</p>\n</div>\n</div>\n</section>',
  },
  { label: "Lista", html: "<section>\n<h2>Título</h2>\n<ul>\n<li>Primer punto</li>\n<li>Segundo punto</li>\n</ul>\n</section>" },
  { label: "Cita", html: "<section>\n<blockquote>Una frase de alguien que te recomienda.</blockquote>\n<p>Nombre, empresa</p>\n</section>" },
  { label: "Botón", html: '<section>\n<a class="boton" href="#">Texto del botón</a>\n</section>' },
];

/** A page with the head, header and footer of another one. */
export function newPage(from: Document, title: string): string {
  const page = from.cloneNode(true) as Document;
  page.title = title;
  page.querySelector("meta[name=description]")?.remove();
  const content = `\n<section>\n<h1>${escape(title)}</h1>\n<p>Escribe aquí tu texto.</p>\n</section>\n`;
  const main = page.querySelector("main");
  if (main) main.innerHTML = content;
  else page.body.innerHTML = content;
  return serialize(page);
}

/** "rgb(1, 2, 3)" as "#010203". Null when it is transparent. */
export function toHex(color: string): string | null {
  const parts = color.match(/[\d.]+/g)?.map(Number) ?? [];
  if (parts.length < 3 || parts[3] === 0) return null;
  return `#${parts.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;
}
