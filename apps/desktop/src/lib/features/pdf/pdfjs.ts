// The build for browsers without the newest features, such as the web views of some systems.
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = worker;

/** Fonts, letter tables and image readers that some files need. They come with the app and load when a file asks for them. */
const urls = import.meta.glob<string>(
  ["/node_modules/pdfjs-dist/{cmaps,standard_fonts}/*.{bcmap,pfb,ttf}", "/node_modules/pdfjs-dist/wasm/{openjpeg,jbig2,qcms_bg}.wasm"],
  { query: "?url", import: "default", eager: true },
);
const addresses = new Map(Object.entries(urls).map(([path, url]) => [path.split("/").at(-1)!, url]));
class DataFactory {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const url = addresses.get(filename);
    if (!url) throw new Error(`Falta ${filename}`);
    return new Uint8Array(await (await fetch(url)).arrayBuffer());
  }
}

export type PdfDocument = pdfjs.PDFDocumentProxy;
export type PdfPage = pdfjs.PDFPageProxy;
export { AnnotationMode, TextLayer } from "pdfjs-dist/legacy/build/pdf.mjs";

/** Thrown when a file needs a password, or the one given is wrong. */
export class NeedsPassword extends Error {
  constructor(readonly wrong: boolean) {
    super(wrong ? "La contraseña no es correcta." : "Este PDF tiene contraseña.");
  }
}

export async function openPdf(bytes: Uint8Array, password?: string): Promise<PdfDocument> {
  try {
    // The worker takes the data it gets, so it gets a copy.
    return await pdfjs.getDocument({ data: bytes.slice(), password, BinaryDataFactory: DataFactory, useWorkerFetch: false, cMapPacked: true }).promise;
  } catch (e) {
    const { name, code } = e as { name?: string; code?: number };
    if (name === "PasswordException") throw new NeedsPassword(code === pdfjs.PasswordResponses.INCORRECT_PASSWORD);
    if (name === "InvalidPDFException") throw new Error("Este archivo está dañado o no es un PDF.");
    throw e;
  }
}
