import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import type { RecentItem } from "$lib/ipc";

export interface Site {
  /** Folder of the page inside the site, with "/" at the end, or empty. */
  folder: string;
  /** Pages and style sheets, relative to the site. */
  files: string[];
}

export const siteInfo = (id: number) => invoke<Site>("site_info", { id });
/** The style sheets of the site, one after another. */
export const siteStyles = (id: number) => invoke<string>("site_styles", { id });
/** Another file of the site that contains the page `id`. */
export const openFile = (id: number, path: string) => invoke<RecentItem>("site_open", { id, path });
export const addPage = (id: number, name: string, content: string) =>
  invoke<RecentItem>("site_add_page", { id, name, content });
/** Copies an image into the site and returns its address relative to the page. */
export async function addImage(id: number, file: File): Promise<string> {
  const content = Array.from(new Uint8Array(await file.arrayBuffer()));
  return invoke<string>("site_add_image", { id, name: file.name, content });
}

/** Address that relative links of the page start from. */
export const baseUrl = (id: number, { folder }: Site) => `${convertFileSrc("", "nxsite")}${id}/${encodeURI(folder)}`;
