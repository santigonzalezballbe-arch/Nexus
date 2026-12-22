import { toDataUrl } from "$lib/documents/images";
import { openItem } from "$lib/open";
import { pdfCreate } from "./api";
import { join } from "./write";

/** Shows the system picker for PDF files and images. */
export function pickFiles(accept: string, multiple = true): Promise<File[]> {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement("input"), { type: "file", accept, multiple });
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.oncancel = () => resolve([]);
    input.click();
  });
}

/** Joins PDF files and photos in the order of their names. */
export async function joinFiles(files: File[]): Promise<Uint8Array> {
  const sorted = files.toSorted((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
  return join(
    await Promise.all(
      sorted.map(async (file) => {
        if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return { type: "application/pdf", bytes: new Uint8Array(await file.arrayBuffer()) };
        const { src } = await toDataUrl(file);
        return { type: src.slice(5, src.indexOf(";")), bytes: Uint8Array.from(atob(src.slice(src.indexOf(",") + 1)), (c) => c.charCodeAt(0)) };
      }),
    ),
  );
}

export async function createFromFiles(files: File[]) {
  if (!files.length) return;
  const name = files.length === 1 ? files[0].name.replace(/\.[^.]+$/, "") : "Documento unido";
  await openItem(await pdfCreate(name, await joinFiles(files)));
}
