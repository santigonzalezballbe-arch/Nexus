import { createItem, writeDocument } from "$lib/ipc";
import type { Gallery } from "$lib/shell/gallery";
import { serialize } from "./deck";
import SlidesThumb from "./SlidesThumb.svelte";
import { templates } from "./templates";

export const gallery: Gallery = {
  templates,
  thumb: SlidesThumb,
  async create(at, name, id) {
    const item = await createItem(at, "slides", name);
    if (id !== "blank") await writeDocument(item.id, serialize(templates.find((t) => t.id === id)!.deck()), null);
    return item;
  },
};
