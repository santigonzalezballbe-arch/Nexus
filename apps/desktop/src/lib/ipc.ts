import { invoke } from "@tauri-apps/api/core";

export type Theme = "system" | "light" | "dark";
export type ItemKind = "document" | "sheet" | "slides" | "site" | "folder" | "other";
export type NewItemKind = "document" | "sheet" | "folder";

export interface RecentItem {
  id: number;
  name: string;
  /** Folder that contains the item. */
  location: string;
  kind: ItemKind;
  /** Milliseconds since the Unix epoch. */
  usedAt: number;
  /** False when the item was moved or deleted outside the app. */
  exists: boolean;
}

export const getTheme = () => invoke<Theme>("get_theme");
export const setTheme = (theme: Theme) => invoke<void>("set_theme", { theme });

export const createItem = (kind: NewItemKind, name: string) =>
  invoke<RecentItem>("create_item", { kind, name });
/** Shows the system file picker. Resolves to false if the user cancels. */
export const pickAndOpenFile = () => invoke<boolean>("pick_and_open_file");

export const listRecents = () => invoke<RecentItem[]>("list_recents");
export const openRecent = (id: number) => invoke<void>("open_recent", { id });
export const revealRecent = (id: number) => invoke<void>("reveal_recent", { id });
export const removeRecent = (id: number) => invoke<void>("remove_recent", { id });

export const getLibraryDir = () => invoke<string>("get_library_dir");
export const openLibraryDir = () => invoke<void>("open_library_dir");
