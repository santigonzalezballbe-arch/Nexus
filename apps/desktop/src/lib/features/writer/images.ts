import type { JSONContent } from "@tiptap/core";
import { printable } from "$lib/documents/images";

export type Picture = NonNullable<Awaited<ReturnType<typeof printable>>>;

/** Reads the images of a document. Damaged ones are left out, because they would spoil the whole export. */
export async function loadImages(doc: JSONContent): Promise<Map<string, Picture>> {
  const sources = new Set<string>();
  const visit = (node: JSONContent) => {
    if (node.type === "image" && node.attrs?.src?.startsWith("data:image/")) sources.add(node.attrs.src);
    node.content?.forEach(visit);
  };
  visit(doc);
  const images = new Map<string, Picture>();
  for (const src of sources) {
    const picture = await printable(src);
    if (picture) images.set(src, picture);
  }
  return images;
}
