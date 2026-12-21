import { getCurrentWindow } from "@tauri-apps/api/window";
import { toastError } from "$lib/design-system/toast.svelte";
import { readDocument, writeDocument, type Document, type RecentItem } from "$lib/ipc";

const AUTOSAVE_MS = 800;
const CONFLICT = "El archivo cambió en el disco";

/** An open file with autosave. Only one is open at a time. */
export class DocumentSession {
  item = $state() as RecentItem;
  status = $state<"saved" | "pending" | "saving" | "error">("saved");
  /** Returns the text to save. The editor sets it. */
  serialize: () => string | Promise<string> = () => this.content;

  #version: string | null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #saving: Promise<boolean> | null = null;
  #changes = 0;

  private constructor(
    readonly content: string,
    document: Document,
  ) {
    this.item = document.item;
    this.#version = document.version;
  }

  static async open(id: number) {
    const document = await readDocument(id);
    current = new DocumentSession(document.content, document);
    return current;
  }

  /** Call after every edit. */
  changed() {
    this.#changes++;
    this.status = "pending";
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.save(), AUTOSAVE_MS);
  }

  /** Saves pending edits now. Resolves to false if they could not be saved. */
  async save(): Promise<boolean> {
    clearTimeout(this.#timer);
    if (this.#saving) await this.#saving;
    if (this.status === "saved") return true;
    const writing = this.#write();
    this.#saving = writing;
    const ok = await writing;
    this.#saving = null;
    return ok;
  }

  async #write(): Promise<boolean> {
    const changes = this.#changes;
    this.status = "saving";
    try {
      this.#version = await writeDocument(this.item.id, await this.serialize(), this.#version);
      // An edit made while writing already scheduled the next save.
      this.status = changes === this.#changes ? "saved" : "pending";
      return changes === this.#changes || this.#write();
    } catch (e) {
      this.status = "error";
      const conflict = String(e).startsWith(CONFLICT);
      toastError(e, {
        label: conflict ? "Guardar la mía" : "Reintentar",
        run: () => {
          if (conflict) this.#version = null;
          this.save();
        },
      });
      return false;
    }
  }
}

let current: DocumentSession | null = null;

/** Saves the open document before the window closes. */
export function saveOnClose() {
  const window = getCurrentWindow();
  return window.onCloseRequested(async (event) => {
    if (!current || current.status === "saved") return;
    event.preventDefault();
    if (await current.save()) await window.destroy();
    else toastError("Hay cambios sin guardar.", { label: "Cerrar sin guardar", run: () => window.destroy() });
  });
}
