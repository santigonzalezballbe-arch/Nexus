import { createItem, LIBRARY, pickFile, readFile, writeDocument } from "$lib/ipc";
import { openItem } from "$lib/open";

/** Lets the user pick a file and opens a Writer copy of it. The original is not changed. */
export async function importDocument() {
  const source = await pickFile();
  if (!source) return;
  if (source.native) return openItem(source);
  const [{ Editor }, { extensions, serialize }, { toHtml }] = await Promise.all([
    import("@tiptap/core"),
    import("./schema"),
    import("./convert"),
  ]);
  const html = await toHtml(source.name, await readFile(source.id));
  const editor = new Editor({ extensions, content: html });
  const content = serialize(editor.getJSON());
  editor.destroy();
  const item = await createItem(LIBRARY, "document", source.name.replace(/\.[^.]+$/, ""));
  await writeDocument(item.id, content, null);
  await openItem(item);
}
