import type { Location, NewItemKind, RecentItem } from "$lib/ipc";

export interface Template {
  id: string;
  label: string;
  group: string;
  /** Name offered for the file. */
  name: string;
}

/** What an app offers to start from, instead of an empty file. */
export interface Gallery {
  templates: Template[];
  /** Size of the page in the previews. */
  width: number;
  ratio: number;
  /** A whole web page with the contents of a template. */
  preview: (id: string) => string;
  create: (at: Location, name: string, id: string) => Promise<RecentItem>;
}

/** Loaded when they are needed, because they come with their app. */
export const galleries: Partial<Record<NewItemKind, () => Promise<Gallery>>> = {
  document: () => import("$lib/features/writer/gallery").then((m) => m.gallery),
  // site: () => import("$lib/features/sites/gallery").then((m) => m.gallery),
};
