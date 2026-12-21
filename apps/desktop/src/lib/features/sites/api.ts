import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import type { Location, RecentItem } from "$lib/ipc";

export interface Site {
  /** Folder of the page inside the site, with "/" at the end, or empty. */
  folder: string;
  /** Pages and style sheets, relative to the site. */
  files: string[];
}

export interface SiteFile {
  /** Relative to the site. */
  path: string;
  content: number[];
}
export const createSite = (at: Location, name: string, files: SiteFile[]) => invoke<RecentItem>("create_site", { at, name, files });
/** Copies fonts and example images into the site, without touching the ones that are there. */
export const addFiles = (id: number, files: SiteFile[]) => invoke<void>("site_add_files", { id, files });
export const readFile = (id: number, path: string) => invoke<string>("site_read", { id, path });
/** Fails if the file no longer has the text `before`. */
export const writeFile = (id: number, path: string, before: string, content: string) =>
  invoke<void>("site_write", { id, path, before, content });

/** Shows the folder of the site in the file manager. */
export const revealSite = (id: number) => invoke<void>("site_reveal", { id });
export const openHost = (host: "netlify" | "cloudflare") => invoke<void>("site_open_host", { host });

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
