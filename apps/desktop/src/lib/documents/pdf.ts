import type { TDocumentDefinitions } from "pdfmake/interfaces";

/** Renders a PDF without any print dialog. pdfmake is big, so it loads on first use. */
export async function renderPdf(definition: TDocumentDefinitions): Promise<Uint8Array> {
  const [{ default: pdfMake }, { default: vfs }] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
  ]);
  pdfMake.addVirtualFileSystem(vfs);
  return new Uint8Array(await pdfMake.createPdf(definition).getBuffer());
}
