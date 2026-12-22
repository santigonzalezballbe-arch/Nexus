import type { Component } from "svelte";
import type { Location, NewItemKind, RecentItem } from "$lib/ipc";

export interface Template {
  id: string;
  label: string;
  group: string;
  /** Name offered for the file. */
  name: string;
}

/** How a template looks: a whole web page, or a component that draws it. */
type Preview =
  | {
      /** Size of the page. */
      width: number;
      ratio: number;
      preview: (id: string) => string;
    }
  | { thumb: Component<{ id: string }> };

/** What an app offers to start from, instead of an empty file. */
export type Gallery = Preview & {
  templates: Template[];
  create: (at: Location, name: string, id: string) => Promise<RecentItem>;
};

/** Loaded when they are needed, because they come with their app. */
export const galleries: Partial<Record<NewItemKind, () => Promise<Gallery>>> = {
  document: () => import("$lib/features/writer/gallery").then((m) => m.gallery),
  sheet: () => import("$lib/features/sheets/gallery").then((m) => m.gallery),
  slides: () => import("$lib/features/slides/gallery").then((m) => m.gallery),
  diagram: () => import("$lib/features/diagrams/gallery").then((m) => m.gallery),
  site: () => import("$lib/features/sites/gallery").then((m) => m.gallery),
};
