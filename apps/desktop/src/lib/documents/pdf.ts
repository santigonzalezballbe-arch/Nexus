import type { TDocumentDefinitions } from "pdfmake/interfaces";

/** Renders a PDF without any print dialog. pdfmake is big, so it loads on first use. */
export async function renderPdf(definition: TDocumentDefinitions): Promise<Uint8Array> {
  const [{ default: pdfMake }, { default: vfs }, { default: times }, { default: helvetica }, { default: courier }] =
    await Promise.all([
      import("pdfmake/build/pdfmake"),
      import("pdfmake/build/vfs_fonts"),
      import("pdfmake/build/standard-fonts/Times"),
      import("pdfmake/build/standard-fonts/Helvetica"),
      import("pdfmake/build/standard-fonts/Courier"),
    ]);
  pdfMake.addVirtualFileSystem(vfs);
  for (const font of [times, helvetica, courier]) (pdfMake as unknown as { addFontContainer(font: object): void }).addFontContainer(font);
  return new Uint8Array(await pdfMake.createPdf(definition).getBuffer());
}
