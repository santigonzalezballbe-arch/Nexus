import { invoke } from "@tauri-apps/api/core";

export type Theme = "system" | "light" | "dark";
export type ItemKind = "document" | "sheet" | "slides" | "diagram" | "pdf" | "site" | "folder" | "other";
export type NewItemKind = "document" | "sheet" | "slides" | "diagram" | "site" | "folder";

interface Item {
  name: string;
  kind: ItemKind;
  /** The app edits this file itself. Other files open in the system's default app. */
  native: boolean;
}

export interface RecentItem extends Item {
  id: number;
  /** Folder that contains the item. */
  location: string;
  /** Milliseconds since the Unix epoch. */
  usedAt: number;
  /** False when the item was moved or deleted outside the app. */
  exists: boolean;
}

/** The first page of a site is always index.html, so its folder says more. */
export const displayName = ({ name, location }: RecentItem) =>
  name === "index.html" ? (location.split(/[\\/]/).findLast(Boolean) ?? name) : name;

export interface Entry extends Item {
  size: number;
  modifiedAt: number;
}

export interface Workspace {
  id: number;
  name: string;
  path: string;
  exists: boolean;
}

/** A place inside a workspace. `path` is relative, with "/" separators, and empty for the root. */
export interface Location {
  workspace: number;
  path: string;
}

/** Documents/Nexus Office, where new documents go by default. */
export const LIBRARY: Location = { workspace: 0, path: "" };

export const getTheme = () => invoke<Theme>("get_theme");
export const setTheme = (theme: Theme) => invoke<void>("set_theme", { theme });

export const createItem = (at: Location, kind: NewItemKind, name: string) =>
  invoke<RecentItem>("create_item", { at, kind, name });
/** Creates a document in the library, numbering its name if it is taken. */
export const createCopy = (kind: NewItemKind, name: string) => invoke<RecentItem>("create_copy", { kind, name });
/** Shows the system file picker. Resolves to null if the user cancels. */
export const pickFile = () => invoke<RecentItem | null>("pick_file");

export const listRecents = () => invoke<RecentItem[]>("list_recents");
export const openRecent = (id: number) => invoke<void>("open_recent", { id });
export const revealRecent = (id: number) => invoke<void>("reveal_recent", { id });
export const removeRecent = (id: number) => invoke<void>("remove_recent", { id });

export const listWorkspaces = () => invoke<Workspace[]>("list_workspaces");
export const pickWorkspace = () => invoke<number | null>("pick_workspace");
export const removeWorkspace = (id: number) => invoke<void>("remove_workspace", { id });

/** With `watch`, "folder-changed" events follow until the next watched call. */
export const listFolder = (at: Location, watch: boolean) => invoke<Entry[]>("list_folder", { at, watch });
export const rememberItem = (at: Location) => invoke<RecentItem>("remember_item", { at });
export const renameItem = (at: Location, name: string) => invoke<void>("rename_item", { at, name });
export const moveItem = (at: Location, to: Location) => invoke<void>("move_item", { at, to });
export const trashItem = (at: Location) => invoke<void>("trash_item", { at });

export const renameRecent = (id: number, name: string) => invoke<RecentItem>("rename_recent", { id, name });
export const readFile = (id: number) => invoke<ArrayBuffer>("read_file", { id });

export interface Document {
  item: RecentItem;
  content: string;
  version: string;
}
export const readDocument = (id: number) => invoke<Document>("read_document", { id });
/** Fails if the file no longer has `version` on disk. Pass null to overwrite it anyway. */
export const writeDocument = (id: number, content: string, version: string | null) =>
  invoke<string>("write_document", { id, content, version });
export const exportFile = (name: string, content: Uint8Array) =>
  invoke<RecentItem | null>("export_file", { name, content: Array.from(content) });

export const backupDatabase = () => invoke<boolean>("backup_database");
export const restoreDatabase = () => invoke<boolean>("restore_database");

/** Families of the fonts installed on this computer. */
export const systemFonts = () => invoke<string[]>("system_fonts");
/** Name of one font of a family, or null if the family is not installed. */
export const systemFontFace = (family: string, bold: boolean, italic: boolean) =>
  invoke<string | null>("system_font_face", { family, bold, italic });
export const readSystemFont = (name: string) => invoke<ArrayBuffer>("read_system_font", { name });

/** The words that are not in the dictionary. */
export const checkSpelling = (language: string, words: string[]) => invoke<string[]>("check_spelling", { language, words });
export const suggestSpelling = (language: string, word: string) => invoke<string[]>("suggest_spelling", { language, word });
export const learnWord = (word: string) => invoke<void>("learn_word", { word });
