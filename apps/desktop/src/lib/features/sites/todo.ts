import blank from "../../../../src-tauri/templates/site/index.html?raw";
import { elementsOf, inSite, parse } from "./page";
import { blocks } from "./sections";
import { templates } from "./templates";

/** Something that a page needs before it is published. */
export interface Task {
  label: string;
  /** Where to fix it. Without one, it is in the data of the page. */
  element: HTMLElement | null;
}

const NOTE = /^(escribe|explica|cuenta|di|pega|añade|describe|resume|pon|responde|recomienda|desarróllala|presenta|preséntate|empieza|termina|nombre|qué|texto|título|puesto|un logro|una frase|un resumen|una línea|un titular|haz doble clic|lo |calle)\b|aquí|ejemplo\.com|600 000 000|una línea con/i;
const words = (e: Element) => e.textContent?.trim().replace(/\s+/g, " ") ?? "";
const leaves = (page: Document) => elementsOf(page).filter((e) => !e.children.length && e.closest("body") && words(e));

/** The sentences that the templates and sections use to say what to write. Only the exact ones count. */
let samples: Set<string> | null = null;
function sampleTexts(): Set<string> {
  if (samples) return samples;
  const all = [blank, ...blocks.map((b) => b.html), ...templates.flatMap((t) => t.pages.map((p) => p.html))].join("\n");
  const texts = leaves(parse(all)).map(words);
  // Titles that are good as they are, such as "Qué ofrezco".
  const fine = new Set(["Empieza hoy"].concat(blocks.flatMap((b) => [...parse(b.html).querySelectorAll("h2")].map(words)).filter((t) => /^qu/i.test(t))));
  return (samples = new Set(texts.filter((t) => NOTE.test(t) && !fine.has(t) && !/\?$/.test(t))));
}
const descriptions = new Set(templates.flatMap((t) => t.pages.map((p) => p.description)));

export const hasSampleImage = (e: Element) => (e.getAttribute("src") ?? "").includes("imagenes/ejemplo-");

/** What is left to do in the page `from`, one of the `files` of the site. */
export function tasks(page: Document, from: string, files: string[]): Task[] {
  const found: Task[] = [];
  const texts = sampleTexts();
  for (const element of elementsOf(page)) {
    if (element.localName === "img") {
      if (hasSampleImage(element)) found.push({ label: `Pon tu foto en «${element.getAttribute("alt") || "imagen"}»`, element });
      else if (!element.getAttribute("alt")?.trim()) found.push({ label: "Describe una imagen", element });
    } else if (element.localName === "a") {
      const href = element.getAttribute("href")?.trim() ?? "";
      const text = words(element);
      if (/ejemplo\.com|600000000/.test(href)) found.push({ label: `Pon tus datos en «${text}»`, element });
      else if (href === "" || href === "#") found.push({ label: `Elige a dónde lleva «${text}»`, element });
      else if (/^#./.test(href) && !page.getElementById(decodeURIComponent(href.slice(1)))) {
        found.push({ label: `«${text}» lleva a una parte que no existe`, element });
      } else if (/^[^#?]+\.html?([#?]|$)/.test(href) && !/^[a-z]+:|^\/\//i.test(href)) {
        const path = inSite(href, from);
        if (path && !files.includes(path)) found.push({ label: `«${text}» lleva a una página que no existe`, element });
      }
    } else if (!element.children.length && texts.has(words(element)) && element.closest("body")) {
      const text = words(element);
      found.push({ label: `Cambia «${text.length > 42 ? `${text.slice(0, 40).trim()}…` : text}»`, element });
    }
  }
  const description = page.querySelector<HTMLMetaElement>("meta[name=description]")?.content.trim();
  if (!description || descriptions.has(description)) found.push({ label: "Describe la página para los buscadores", element: null });
  return found;
}
