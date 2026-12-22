import { invoke } from "@tauri-apps/api/core";
import type { RecentItem } from "$lib/ipc";

export const pdfOpen = (id: number) => invoke<{ item: RecentItem; version: string }>("pdf_open", { id });
/** Returns the new version. Without a version it overwrites changes of other programs. */
export const pdfWrite = (id: number, bytes: Uint8Array, version: string | null) =>
  invoke<string>("pdf_write", bytes as Uint8Array<ArrayBuffer>, { headers: { id: String(id), ...(version && { version }) } });
/** Creates a file in the library, with a number if the name is taken. */
export const pdfCreate = (name: string, bytes: Uint8Array) => invoke<RecentItem>("pdf_create", bytes as Uint8Array<ArrayBuffer>, { headers: { name: encodeURIComponent(name) } });
export const pdfOpenLink = (url: string) => invoke<void>("pdf_open_link", { url });
