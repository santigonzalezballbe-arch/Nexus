import { toastError } from "$lib/design-system/toast.svelte";
import { setCurrent, type OpenFile } from "$lib/documents/session.svelte";
import { readFile, type RecentItem } from "$lib/ipc";
import { pdfOpen, pdfWrite } from "./api";
import { newId, type Mark, type Page, type PdfState, type Turn } from "./model";
import type { PdfDocument } from "./pdfjs";
import { hasSignature, takeMarks, write } from "./write";

/** The pages of a file, as they are in it. */
export async function pagesOf(doc: PdfDocument, source: number): Promise<Page[]> {
  return Promise.all(
    Array.from({ length: doc.numPages }, async (_, index) => {
      const page = await doc.getPage(index + 1);
      const [x0, y0, x1, y1] = page.view;
      return { id: newId(), source, index, base: ((page.rotate + 360) % 360) as Turn, added: 0 as Turn, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }),
  );
}

/** An open PDF. It is saved only when the user asks, because it usually comes from someone else. */
export class PdfSession implements OpenFile {
  item = $state() as RecentItem;
  status = $state<OpenFile["status"]>("saved");
  state = $state.raw<PdfState>({ pages: [], marks: {} });
  /** The files that the pages come from. The first one is the open file. */
  sources = $state.raw<{ bytes: Uint8Array; doc: PdfDocument }[]>([]);
  past = $state.raw<PdfState[]>([]);
  future = $state.raw<PdfState[]>([]);
  /** Set while the user decides what to do with the changes. */
  leaving = $state.raw<(() => void) | null>(null);
  /** Why the file cannot be changed, if it cannot. */
  locked = $state<string | null>(null);
  /** Saving breaks the digital signatures of the file, so the user has to accept it first. */
  signed = false;
  warning = $state(false);

  #version: string;
  #saved: PdfState | null = null;
  #group = { key: "", at: 0 };

  private constructor(item: RecentItem, version: string) {
    this.item = item;
    this.#version = version;
  }

  /** `ask` gets the password of the file from the user. Null means that they cancelled. */
  static async open(id: number, ask: (wrong: boolean) => Promise<string | null>): Promise<PdfSession | null> {
    const [{ item, version }, { openPdf, NeedsPassword }] = await Promise.all([pdfOpen(id), import("./pdfjs")]);
    const session = new PdfSession(item, version);
    const original = new Uint8Array(await readFile(id));
    let password: string | undefined;
    let bytes: Uint8Array = original;
    let marks = new Map<number, Mark[]>();
    try {
      ({ bytes, marks } = await takeMarks(original));
    } catch {
      // The library that saves does not understand this file, but it can still be read.
      session.locked = "Este archivo solo se puede leer: tiene un formato que Nexus no sabe guardar.";
    }
    for (;;) {
      try {
        const doc = await openPdf(bytes, password);
        const pages = await pagesOf(doc, 0);
        session.sources = [{ bytes, doc }];
        session.state = { pages, marks: Object.fromEntries([...marks].map(([i, list]) => [pages[i].id, list])) };
        // Saving would take the password away from the file without saying it.
        if (password !== undefined) session.locked = "Este PDF tiene contraseña, así que aquí solo se puede leer.";
        break;
      } catch (e) {
        if (!(e instanceof NeedsPassword)) throw e;
        const answer = await ask(e.wrong);
        if (answer === null) return null;
        password = answer;
      }
    }
    // A file with only the owner's password opens without asking, and it is protected too.
    if (!session.locked) {
      try {
        await write(session.state, [bytes], new Set([session.state.pages[0]?.id]));
      } catch {
        session.locked = "Este PDF está protegido, así que aquí solo se puede leer.";
      }
    }
    session.#saved = session.state;
    session.signed = hasSignature(original);
    setCurrent(session);
    return session;
  }

  /** Changes with the same key in a row are undone together. */
  change(next: PdfState, key = "") {
    if (this.locked) return;
    const now = Date.now();
    if (!key || key !== this.#group.key || now - this.#group.at > 1500) this.past = [...this.past.slice(-199), this.state];
    this.#group = { key, at: now };
    this.future = [];
    this.state = next;
    this.status = "pending";
  }
  undo() {
    const target = this.past.at(-1);
    if (!target) return;
    this.future = [...this.future, this.state];
    this.past = this.past.slice(0, -1);
    this.#go(target);
  }
  redo() {
    const target = this.future.at(-1);
    if (!target) return;
    this.past = [...this.past, this.state];
    this.future = this.future.slice(0, -1);
    this.#go(target);
  }
  #go(target: PdfState) {
    this.#group = { key: "", at: 0 };
    this.state = target;
    this.status = target === this.#saved ? "saved" : "pending";
  }

  bytes = (only?: Set<string>) => write(this.state, this.sources.map((s) => s.bytes), only);

  async save(): Promise<boolean> {
    if (this.status === "saved" || this.status === "saving") return true;
    if (this.signed) {
      this.warning = true;
      return false;
    }
    const { state } = this;
    this.status = "saving";
    try {
      this.#version = await pdfWrite(this.item.id, await this.bytes(), this.#version);
      this.#saved = state;
      this.status = state === this.state ? "saved" : "pending";
      return true;
    } catch (e) {
      this.status = "error";
      const conflict = String(e).startsWith("El archivo cambió en el disco");
      toastError(e, {
        label: conflict ? "Guardar la mía" : "Reintentar",
        run: async () => {
          if (conflict) this.#version = (await pdfOpen(this.item.id)).version;
          await this.save();
        },
      });
      return false;
    }
  }
  leave(go: () => void) {
    this.leaving = go;
  }
  /** Leaves without saving. */
  discard() {
    this.status = "saved";
  }
  close() {
    for (const { doc } of this.sources) doc.loadingTask.destroy();
  }
}
