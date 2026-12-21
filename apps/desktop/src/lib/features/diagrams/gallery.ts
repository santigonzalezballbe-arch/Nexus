import { createItem, writeDocument } from "$lib/ipc";
import type { Gallery } from "$lib/shell/gallery";
import { serialize } from "./diagram";
import DiagramThumb from "./DiagramThumb.svelte";
import { templates } from "./templates";

export const gallery: Gallery = {
  templates,
  thumb: DiagramThumb,
  async create(at, name, id) {
    const item = await createItem(at, "diagram", name);
    if (id !== "blank") await writeDocument(item.id, serialize(templates.find((t) => t.id === id)!.diagram()), null);
    return item;
  },
};
