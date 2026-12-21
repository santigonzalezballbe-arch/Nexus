import { createItem, writeDocument, type Location } from "$lib/ipc";
import type { Gallery } from "$lib/shell/gallery";
import { appFonts } from "$lib/typefaces";
import { toHtmlFile } from "./convert";
import { serialize } from "./schema";
import { usedFonts } from "./styles";
import { templates } from "./templates";

export const gallery: Gallery = {
  templates,
  width: 760,
  ratio: 1.3,
  preview(id) {
    const { html, setup, label } = templates.find((t) => t.id === id)!;
    return toHtmlFile(label, html, setup, appFonts(usedFonts(html, setup)));
  },
  async create(at: Location, name: string, id: string) {
    const { html, setup } = templates.find((t) => t.id === id)!;
    const item = await createItem(at, "document", name);
    if (!html) return item;
    const [{ generateJSON }, { extensions }] = await Promise.all([import("@tiptap/core"), import("./schema")]);
    await writeDocument(item.id, serialize(generateJSON(html, extensions), setup), null);
    return item;
  },
};
