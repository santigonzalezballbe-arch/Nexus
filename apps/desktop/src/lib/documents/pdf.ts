import type { TDocumentDefinitions } from "pdfmake/interfaces";
import { readSystemFont, systemFontFace } from "$lib/ipc";
import { readFont, toBase64, typefaces, type Typeface } from "$lib/typefaces";

/** The parts of the library that its types leave out. */
interface Fonts {
  addFontContainer(font: object): void;
  addVirtualFileSystem(files: Record<string, { data: string; encoding: "base64" }>): void;
  addFonts(fonts: Record<string, Faces>): void;
}

/** A file, or one of the fonts of a file with several. */
type Face = string | [file: string, name: string];
type Faces = Record<"normal" | "bold" | "italics" | "bolditalics", Face>;
const ROBOTO: Faces = {
  normal: "Roboto-Regular.ttf",
  bold: "Roboto-Medium.ttf",
  italics: "Roboto-Italic.ttf",
  bolditalics: "Roboto-MediumItalic.ttf",
};

async function bundled(fonts: Fonts, { files }: Typeface): Promise<Faces> {
  const data = await Promise.all(files.map(async (f) => [f.file, { data: toBase64(await readFont(f.url)), encoding: "base64" as const }]));
  fonts.addVirtualFileSystem(Object.fromEntries(data));
  const pick = (weight: number, italic: boolean) =>
    (files.find((f) => f.weight === weight && f.italic === italic) ?? files.find((f) => f.weight === weight) ?? files[0]).file;
  return { normal: pick(400, false), bold: pick(700, false), italics: pick(400, true), bolditalics: pick(700, true) };
}

/** A font of this computer. Null if a document made on another one uses a font that is not here. */
async function installed(fonts: Fonts, family: string): Promise<Faces | null> {
  const load = async (bold: boolean, italic: boolean): Promise<Face | null> => {
    const name = await systemFontFace(family, bold, italic);
    if (!name) return null;
    const bytes = new Uint8Array(await readSystemFont(name));
    fonts.addVirtualFileSystem({ [name]: { data: toBase64(bytes), encoding: "base64" } });
    const several = String.fromCharCode(...bytes.subarray(0, 4)) === "ttcf";
    return several ? [name, name] : name;
  };
  const [normal, bold, italics, bolditalics] = await Promise.all([load(false, false), load(true, false), load(false, true), load(true, true)]);
  if (!normal) return null;
  return { normal, bold: bold ?? normal, italics: italics ?? normal, bolditalics: bolditalics ?? normal };
}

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
  const fonts = pdfMake as unknown as Fonts;
  pdfMake.addVirtualFileSystem(vfs);
  for (const font of [times, helvetica, courier]) fonts.addFontContainer(font);
  const used = new Set([...JSON.stringify(definition).matchAll(/"font":"([^"]+)"/g)].map((m) => m[1]));
  for (const name of ["Roboto", "Times", "Helvetica", "Courier"]) used.delete(name);
  for (const name of used) {
    const typeface = typefaces.find((t) => t.name === name);
    fonts.addFonts({ [name]: typeface ? await bundled(fonts, typeface) : ((await installed(fonts, name)) ?? ROBOTO) });
  }
  return new Uint8Array(await pdfMake.createPdf(definition).getBuffer());
}
