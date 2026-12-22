import type { Component } from "svelte";
import File from "@lucide/svelte/icons/file";
import FileText from "@lucide/svelte/icons/file-text";
import Folder from "@lucide/svelte/icons/folder";
import Globe from "@lucide/svelte/icons/globe";
import FileType from "@lucide/svelte/icons/file-type";
import Presentation from "@lucide/svelte/icons/presentation";
import Workflow from "@lucide/svelte/icons/workflow";
import Sheet from "@lucide/svelte/icons/sheet";
import type { ItemKind } from "./ipc";

/** Icon, color and label of each kind of item, shared by every view that shows files. */
export const kinds: Record<
  ItemKind,
  { icon: Component<{ size?: number; strokeWidth?: number }>; color: string; label: string }
> = {
  document: { icon: FileText, color: "var(--app-writer)", label: "Documento" },
  sheet: { icon: Sheet, color: "var(--app-sheets)", label: "Hoja de cálculo" },
  slides: { icon: Presentation, color: "var(--app-slides)", label: "Presentación" },
  diagram: { icon: Workflow, color: "var(--app-diagrams)", label: "Diagrama" },
  pdf: { icon: FileType, color: "var(--app-pdf)", label: "PDF" },
  site: { icon: Globe, color: "var(--app-sites)", label: "Página web" },
  folder: { icon: Folder, color: "var(--app-files)", label: "Carpeta" },
  other: { icon: File, color: "var(--text-muted)", label: "Archivo" },
};
