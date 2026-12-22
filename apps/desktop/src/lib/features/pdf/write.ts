import {
  degrees, PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFString, StandardFonts,
  type PDFFont, type PDFImage, type PDFPage,
} from "@cantoo/pdf-lib";
import { apply, boundsOf, LINE, newId, toFile, type Mark, type Page, type PdfState, type Point, type Turn } from "./model";

/** Where a note keeps how to change it again. Other programs ignore it, and show the note as any other. */
const KEY = PDFName.of("NexusMark");

const n = (value: number) => Math.round(value * 1000) / 1000;
const rgb = (hex: string) => [1, 3, 5].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255));

/** Fonts and images, that go in the file once. */
class Resources {
  #font: PDFFont | undefined;
  #images = new Map<string, PDFImage>();
  constructor(readonly doc: PDFDocument) {}
  async font() {
    return (this.#font ??= await this.doc.embedFont(StandardFonts.Helvetica));
  }
  async image(src: string) {
    let image = this.#images.get(src);
    if (!image) {
      image = src.startsWith("data:image/png") ? await this.doc.embedPng(src) : await this.doc.embedJpg(src);
      this.#images.set(src, image);
    }
    return image;
  }
}

/** The instructions that draw a mark, measured like on the screen. */
async function draw(mark: Mark, resources: Resources): Promise<{ content: string; resources: Record<string, object> }> {
  if (mark.type === "image") {
    const image = await resources.image(mark.src);
    return { content: `q ${n(mark.w)} 0 0 ${n(-mark.h)} ${n(mark.x)} ${n(mark.y + mark.h)} cm /Im Do Q`, resources: { XObject: { Im: image.ref } } };
  }
  const color = rgb(mark.color).join(" ");
  if (mark.type === "text") {
    const font = await resources.font();
    const lines = mark.text.split("\n").map((text, i) => {
      const y = mark.y + (i * LINE + LINE / 2 + 0.36) * mark.size;
      return `1 0 0 -1 ${n(mark.x)} ${n(y)} Tm ${font.encodeText(text)} Tj`;
    });
    return { content: `BT ${color} rg /F ${n(mark.size)} Tf ${lines.join(" ")} ET`, resources: { Font: { F: font.ref } } };
  }
  if (mark.type === "ink") {
    const [first, ...rest] = mark.points;
    const p = ([x, y]: Point) => `${n(x)} ${n(y)}`;
    let at = first;
    let path = `${p(first)} m`;
    for (const [i, c] of rest.entries()) {
      if (i === rest.length - 1) {
        path += ` ${p(c)} l`;
        break;
      }
      // The same curve as on the screen. PDF files only have the kind with two control points.
      const to: Point = [(c[0] + rest[i + 1][0]) / 2, (c[1] + rest[i + 1][1]) / 2];
      const a: Point = [at[0] + ((c[0] - at[0]) * 2) / 3, at[1] + ((c[1] - at[1]) * 2) / 3];
      const b: Point = [to[0] + ((c[0] - to[0]) * 2) / 3, to[1] + ((c[1] - to[1]) * 2) / 3];
      path += ` ${p(a)} ${p(b)} ${p(to)} c`;
      at = to;
    }
    if (!rest.length) path += ` ${p([first[0] + 0.01, first[1]])} l`;
    return { content: `q ${color} RG ${n(mark.width)} w 1 J 1 j ${path} S Q`, resources: {} };
  }
  if (mark.type === "highlight") {
    const rects = mark.rects.map((r) => `${n(r.x)} ${n(r.y)} ${n(r.w)} ${n(r.h)} re`).join(" ");
    // Like a real highlighter, it leaves the letters dark.
    return { content: `/GS gs ${color} rg ${rects} f`, resources: { ExtGState: { GS: { Type: "ExtGState", BM: "Multiply" } } } };
  }
  const lines = mark.rects.map((r) => {
    const y = r.y + r.h * (mark.type === "underline" ? 0.95 : 0.55);
    return `${n(r.x)} ${n(y)} m ${n(r.x + r.w)} ${n(y)} l`;
  });
  const width = Math.max(0.7, mark.rects[0].h * 0.07);
  return { content: `${color} RG ${n(width)} w ${lines.join(" ")} S`, resources: {} };
}

const SUBTYPES = { highlight: "Highlight", underline: "Underline", strike: "StrikeOut", ink: "Ink", text: "FreeText", image: "Stamp" };

/** Adds a mark as a note of the PDF, the kind that every reader shows. */
async function addMark(target: PDFPage, page: Page, mark: Mark, resources: Resources) {
  const { context } = resources.doc;
  const matrix = toFile(page, mark.turn);
  const box = boundsOf(mark);
  // Letters such as «g» go a little below their line.
  const [x0, y0, x1, y1] = [box.x - 1, box.y - 1, box.x + box.w + 1, box.y + box.h + 1];
  const corners = [apply(matrix, [x0, y0]), apply(matrix, [x1, y1])];
  const rect = [Math.min(...corners.map((c) => c[0])), Math.min(...corners.map((c) => c[1])), Math.max(...corners.map((c) => c[0])), Math.max(...corners.map((c) => c[1]))].map(n);
  const drawing = await draw(mark, resources);
  const form = context.stream(drawing.content, { Type: "XObject", Subtype: "Form", BBox: [n(x0), n(y0), n(x1), n(y1)], Matrix: matrix, Resources: drawing.resources as Record<string, never> });
  const quads = "rects" in mark ? mark.rects.flatMap((r) => ([[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]] as Point[]).flatMap((p) => apply(matrix, p).map(n))) : null;
  const note = context.obj({
    Type: "Annot",
    Subtype: SUBTYPES[mark.type],
    Rect: rect,
    F: 4,
    P: target.ref,
    AP: { N: context.register(form) },
    ...("color" in mark && { C: rgb(mark.color) }),
    ...(quads && { QuadPoints: quads }),
    ...(mark.type === "ink" && { InkList: [mark.points.flatMap((p) => apply(matrix, p).map(n))], BS: { W: mark.width } }),
  });
  if (mark.type === "text") {
    note.set(PDFName.of("Contents"), PDFHexString.fromText(mark.text));
    note.set(PDFName.of("DA"), PDFString.of(`${rgb(mark.color).join(" ")} rg /Helv ${n(mark.size)} Tf`));
  }
  note.set(KEY, PDFHexString.fromText(JSON.stringify(mark)));
  target.node.addAnnot(context.register(note));
}

const open = (bytes: Uint8Array) => PDFDocument.load(bytes, { updateMetadata: false });

/** Takes out of a file the notes that Nexus added, to be able to change them. */
export async function takeMarks(bytes: Uint8Array): Promise<{ bytes: Uint8Array; marks: Map<number, Mark[]> }> {
  const marks = new Map<number, Mark[]>();
  const name = new TextEncoder().encode("/NexusMark");
  // Reading the whole file again takes time, and most files do not have any.
  const first = name[0];
  let found = false;
  for (let i = bytes.indexOf(first); i >= 0 && !found; i = bytes.indexOf(first, i + 1)) found = name.every((b, k) => bytes[i + k] === b);
  if (!found) return { bytes, marks };
  const doc = await open(bytes);
  for (const [index, page] of doc.getPages().entries()) {
    const notes = page.node.Annots();
    if (!notes) continue;
    for (let i = notes.size() - 1; i >= 0; i--) {
      const note = notes.lookup(i);
      const text = note instanceof PDFDict && note.lookup(KEY);
      if (!(text instanceof PDFHexString)) continue;
      try {
        const mark = { ...(JSON.parse(text.decodeText()) as Mark), id: newId() };
        marks.set(index, [mark, ...(marks.get(index) ?? [])]);
      } catch {
        continue;
      }
      const ref = notes.get(i);
      notes.remove(i);
      if (ref instanceof PDFRef) doc.context.delete(ref);
    }
  }
  return { bytes: await doc.save({ useObjectStreams: false, updateFieldAppearances: false }), marks };
}

/** Whether a digital signature protects the file, which stops being valid if it changes. */
export function hasSignature(bytes: Uint8Array): boolean {
  const text = new TextDecoder("latin1").decode(bytes);
  return /\/ByteRange\s*\[/.test(text);
}

/** Makes the file with the pages and marks of the state, or only with some of its pages. */
export async function write({ pages, marks }: PdfState, sources: Uint8Array[], only?: Set<string>): Promise<Uint8Array> {
  const wanted = only ? pages.filter((p) => only.has(p.id)) : pages;
  const docs = new Map<number, PDFDocument>();
  for (const i of new Set(wanted.map((p) => p.source))) if (i >= 0) docs.set(i, await open(sources[i]));
  const main = docs.get(0);
  // While no page is gone, the same file goes on, with its index and forms. If one is, a new file
  // takes only what is left, so that the pages that were deleted are not still inside.
  const kept = new Set(wanted.filter((p) => p.source === 0).map((p) => p.index));
  const same = !!main && kept.size === main.getPageCount();
  const doc = same ? main : await PDFDocument.create({ updateMetadata: false });
  const own = same ? doc.getPages() : [];
  if (!same && main) {
    const title = main.getTitle();
    if (title) doc.setTitle(title);
  }

  const targets: PDFPage[] = [];
  const used = new Set<PDFPage>();
  // Pages of one file are copied together, so that what they share goes only once.
  const copies = new Map<string, PDFPage>();
  for (const [source, from] of docs) {
    const list = wanted.filter((p) => {
      if (p.source !== source) return false;
      if (!same || source !== 0) return true;
      if (used.has(own[p.index])) return true;
      used.add(own[p.index]);
      copies.set(p.id, own[p.index]);
      return false;
    });
    const copied = list.length ? await doc.copyPages(from, list.map((p) => p.index)) : [];
    for (const [i, p] of list.entries()) copies.set(p.id, copied[i]);
  }
  const inOrder = same && wanted.length === own.length && wanted.every((p, i) => copies.get(p.id) === own[i]);
  if (same && !inOrder) for (let i = own.length - 1; i >= 0; i--) doc.removePage(i);
  for (const page of wanted) {
    const target = copies.get(page.id);
    if (!target) targets.push(doc.addPage([page.w, page.h]));
    else targets.push(inOrder ? target : doc.addPage(target));
  }

  const resources = new Resources(doc);
  for (const [i, page] of wanted.entries()) {
    const turn = ((page.base + page.added) % 360) as Turn;
    if (page.added || page.source < 0) targets[i].setRotation(degrees(turn));
    for (const mark of marks[page.id] ?? []) await addMark(targets[i], page, mark, resources);
  }
  // Without object streams, the marks can be found again without reading the whole file.
  return doc.save({ useObjectStreams: false, updateFieldAppearances: false });
}

/** A PDF with one image on each page, or the pages of other PDF files, in the order they were chosen. */
export async function join(files: { type: string; bytes: Uint8Array }[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const { type, bytes } of files) {
    if (type === "application/pdf") {
      const from = await open(bytes);
      for (const page of await doc.copyPages(from, from.getPageIndices())) doc.addPage(page);
      continue;
    }
    const image = type === "image/png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    // On an A4 page in the direction of the image, with a margin.
    const [w, h] = image.width > image.height ? [841.89, 595.28] : [595.28, 841.89];
    const scale = Math.min((w - 56) / image.width, (h - 56) / image.height);
    const page = doc.addPage([w, h]);
    page.drawImage(image, { x: (w - image.width * scale) / 2, y: (h - image.height * scale) / 2, width: image.width * scale, height: image.height * scale });
  }
  return doc.save();
}

let letters: Set<number> | undefined;
/** Leaves out what the letters of a PDF cannot write, such as emojis. */
export async function writable(text: string): Promise<string> {
  if (!letters) letters = new Set((await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica)).getCharacterSet());
  const known = letters;
  return [...text.normalize("NFC").replaceAll("\t", "    ")].filter((c) => c === "\n" || known.has(c.codePointAt(0)!)).join("");
}
