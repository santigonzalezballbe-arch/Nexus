import type { PdfDocument } from "./pdfjs";

/** The text of a page prepared to search in it, and where each letter is in the real one. */
interface Searchable {
  text: string;
  places: number[];
}
const cache = new WeakMap<PdfDocument, Map<number, Promise<Searchable>>>();

/** Without capitals or accents, letter by letter so that the places stay the same. */
const plain = (c: string) => (/\s/.test(c) ? " " : (c.normalize("NFD")[0] ?? c).toLowerCase()[0]);

function read(doc: PdfDocument, index: number): Promise<Searchable> {
  let pages = cache.get(doc);
  if (!pages) cache.set(doc, (pages = new Map()));
  let page = pages.get(index);
  if (!page) {
    page = (async () => {
      const { items } = await (await doc.getPage(index + 1)).getTextContent();
      let text = "";
      const places: number[] = [];
      let at = 0;
      for (const item of items) {
        if (!("str" in item)) continue;
        for (let i = 0; i < item.str.length; i++) {
          const c = plain(item.str[i]);
          if (c === " " && text.endsWith(" ")) continue;
          text += c;
          places.push(at + i);
        }
        at += item.str.length;
        // The end of a line separates words too.
        if (item.hasEOL && text && !text.endsWith(" ")) {
          text += " ";
          places.push(at);
        }
      }
      return { text, places };
    })();
    pages.set(index, page);
  }
  return page;
}

/** Places of some words in the text of a page. */
export async function find(doc: PdfDocument, index: number, words: string): Promise<{ start: number; end: number }[]> {
  const wanted = [...words.trim()].map(plain).join("").replace(/ +/g, " ");
  if (!wanted) return [];
  const { text, places } = await read(doc, index);
  const found = [];
  for (let i = text.indexOf(wanted); i >= 0; i = text.indexOf(wanted, i + wanted.length)) found.push({ start: places[i], end: places[i + wanted.length - 1] + 1 });
  return found;
}
/** Whether a file has text. One made with a scanner only has pictures. */
export async function hasText(doc: PdfDocument): Promise<boolean> {
  for (let i = 0; i < Math.min(5, doc.numPages); i++) if ((await read(doc, i)).text.trim()) return true;
  return false;
}
