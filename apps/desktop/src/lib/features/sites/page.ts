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
  // Everything can be edited, also the answers that open with a click.
  copy.querySelectorAll("details").forEach((e) => (e.open = true));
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

const HERE = "https://site.invalid/";
/** Path inside the site of an address written in the page `from`. Null if it goes somewhere else. */
export function inSite(address: string, from: string): string | null {
  if (!URL.canParse(address, HERE + from)) return null;
  const url = new URL(address, HERE + from);
  return url.href.startsWith(HERE) ? decodeURIComponent(url.pathname.slice(1)) : null;
}
const stylesheets = (page: Document) => [...page.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet][href]")];
/** The link to the style sheet `name`, which is relative to the page. */
export const stylesheetOf = (page: Document, name: string) => stylesheets(page).find((l) => l.getAttribute("href") === name) ?? null;
/** The style sheet of the site that this page uses, as it is written in it. */
export const mainStyles = (page: Document, from: string) =>
  stylesheets(page).map((l) => l.getAttribute("href")!).find((href) => inSite(href, from)) ?? null;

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

/** The ready-made pieces have better names than their tags. */
const pieces: Record<string, string> = {
  boton: "Botón", tarjeta: "Tarjeta", precio: "Precio", plato: "Plato", opinion: "Opinión", icono: "Icono", etiqueta: "Etiqueta",
  marca: "Nombre del sitio", barra: "Cabecera", tarjetas: "Tarjetas", columnas: "Columnas", galeria: "Galería", equipo: "Equipo",
  cifras: "Cifras", precios: "Precios", carta: "Carta", pasos: "Pasos", agenda: "Agenda", botones: "Botones", contacto: "Contacto",
};
const names: Record<string, string> = {
  a: "Enlace", article: "Artículo", aside: "Lateral", blockquote: "Cita", button: "Botón", div: "Bloque",
  footer: "Pie", form: "Formulario", h1: "Título 1", h2: "Título 2", h3: "Título 3", h4: "Título 4",
  header: "Cabecera", img: "Imagen", li: "Elemento", main: "Contenido", nav: "Menú", ol: "Lista numerada",
  p: "Párrafo", section: "Sección", span: "Texto", table: "Tabla", ul: "Lista", video: "Vídeo",
  details: "Pregunta", summary: "Pregunta", figure: "Foto", figcaption: "Pie de foto", strong: "Negrita", tr: "Fila", td: "Celda",
};
export const nameOf = (e: Element) => pieces[e.classList[0]] ?? names[e.localName] ?? `<${e.localName}>`;

/** What people add more of: one more card, one more dish. */
export const repeated = (e: Element) => e.closest<HTMLElement>(".tarjeta, .precio, .plato, .opinion, details, figure, li, tr, .equipo > div, .cifras > div");

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

/** A page with the head, header and footer of another one. */
export function newPage(from: Document, title: string, html = ""): string {
  const page = from.cloneNode(true) as Document;
  const site = page.querySelector(".marca")?.textContent?.trim();
  page.title = site ? `${title} - ${site}` : title;
  page.querySelector("meta[name=description]")?.remove();
  const start = `<section${html ? ' class="portada"' : ""}>\n<h1>${escape(title)}</h1>\n<p>Escribe aquí tu texto.</p>\n</section>`;
  const content = `\n${[start, html].filter(Boolean).join("\n")}\n`;
  const main = page.querySelector("main");
  if (main) main.innerHTML = content;
  else page.body.innerHTML = content;
  return serialize(page);
}

/** Adds a link to the menu of a page, before the button if it ends with one. */
export function addToMenu(page: Document, title: string, href: string): boolean {
  const menu = page.querySelector("header nav");
  if (!menu || [...menu.querySelectorAll("a")].some((a) => a.getAttribute("href") === href)) return false;
  const link = page.createElement("a");
  link.setAttribute("href", href);
  link.textContent = title;
  const button = menu.querySelector(":scope > .boton");
  if (button) button.before(link, "\n");
  else menu.append(link, "\n");
  return true;
}

/** Name for an address: "Sobre mí" becomes "sobre-mi". */
const slug = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Parts of the page that a link can go to, with the title that they show. */
export const parts = (page: Document) =>
  [...page.querySelectorAll<HTMLElement>("main > *, body > footer, body > header")].flatMap((e) => {
    const label = e.querySelector("h1, h2, h3")?.textContent?.trim() || (e.id && nameOf(e));
    return label ? [{ element: e, label }] : [];
  });
/** The id of a part, which it gets if it has none. */
export function idOf(page: Document, { element, label }: { element: HTMLElement; label: string }): string {
  const base = slug(label).slice(0, 40) || "parte";
  for (let n = 1; !element.id; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (!page.getElementById(id)) element.id = id;
  }
  return element.id;
}

/** "rgb(1, 2, 3)" as "#010203". Null when it is transparent. */
export function toHex(color: string): string | null {
  const parts = color.match(/[\d.]+/g)?.map(Number) ?? [];
  if (parts.length < 3 || parts[3] === 0) return null;
  return `#${parts.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;
}
