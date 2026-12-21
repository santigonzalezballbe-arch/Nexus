import { createItem } from "$lib/ipc";
import type { Gallery } from "$lib/shell/gallery";
import { appFonts, readFont } from "$lib/typefaces";
import blankCss from "../../../../src-tauri/templates/site/estilos.css?raw";
import blankHtml from "../../../../src-tauri/templates/site/index.html?raw";
import { createSite, type SiteFile } from "./api";
import { art, artAddress, artFile, artIn } from "./art";
import { letters, lettersFiles, stylesheet } from "./design";
import { pageHtml, templates } from "./templates";

const find = (id: string) => templates.find((t) => t.id === id);

/** Fonts of a template, which go in the folder of the site: it must not need this app or the Internet. */
export async function fontFiles(faces: ReturnType<typeof lettersFiles>): Promise<SiteFile[]> {
  const files = faces.flatMap((t) => t.files);
  return Promise.all(files.map(async ({ url, file }) => ({ path: `fuentes/${file}`, content: Array.from(await readFont(url)) })));
}

export const gallery: Gallery = {
  templates: [{ id: "blank", label: "En blanco", group: templates[0].group, name: "Mi web" }, ...templates],
  width: 1200,
  ratio: 0.8,
  preview(id) {
    const template = find(id);
    const [html, css] = template
      ? [pageHtml(template, template.pages[0], template.name), stylesheet(template.look)]
      : [blankHtml.replaceAll("{{title}}", "Mi web"), blankCss];
    const faces = template ? appFonts(lettersFiles(letters.find((l) => l.label === template.look.letters)!)) : "";
    let page = html.replace('<link rel="stylesheet" href="estilos.css">', () => `<style>${css}${faces}</style>`);
    for (const scene of artIn(page)) page = page.replaceAll(artFile(scene), artAddress(scene));
    return page;
  },
  async create(at, name, id) {
    const template = find(id);
    if (!template) return createItem(at, "site", name);
    const pages = template.pages.map((p) => ({ path: p.file, html: pageHtml(template, p, name.trim()) }));
    const text = (path: string, content: string): SiteFile => ({ path, content: Array.from(new TextEncoder().encode(content)) });
    return createSite(at, name, [
      ...pages.map((p) => text(p.path, p.html)),
      text("estilos.css", stylesheet(template.look)),
      ...artIn(pages.map((p) => p.html).join()).map((scene) => text(artFile(scene), art(scene))),
      ...(await fontFiles(lettersFiles(letters.find((l) => l.label === template.look.letters)!))),
    ]);
  },
};
