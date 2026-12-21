import { createItem, writeDocument } from "$lib/ipc";
import type { Gallery } from "$lib/shell/gallery";
import SheetThumb, { build } from "./SheetThumb.svelte";
import { templates } from "./templates";

export const gallery: Gallery = {
  templates,
  thumb: SheetThumb,
  async create(at, name, id) {
    const content = id === "blank" ? "" : (await build(id)).content;
    const item = await createItem(at, "sheet", name);
    if (content) await writeDocument(item.id, content, null);
    return item;
  },
};
