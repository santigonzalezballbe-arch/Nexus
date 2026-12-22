import CalendarDays from "@lucide/svelte/icons/calendar-days";
import FileText from "@lucide/svelte/icons/file-text";
import FileType from "@lucide/svelte/icons/file-type";
import Folder from "@lucide/svelte/icons/folder";
import Globe from "@lucide/svelte/icons/globe";
import House from "@lucide/svelte/icons/house";
import Presentation from "@lucide/svelte/icons/presentation";
import Settings from "@lucide/svelte/icons/settings";
import Sheet from "@lucide/svelte/icons/sheet";
import Workflow from "@lucide/svelte/icons/workflow";
import type { NewItemKind } from "$lib/ipc";

/** The places of the app, in the order of the sidebar. Ctrl and a number opens each one. */
export const views = [
  { href: "/", label: "Inicio", icon: House },
  { href: "/writer", label: "Writer", icon: FileText, color: "var(--app-writer)" },
  { href: "/sheets", label: "Sheets", icon: Sheet, color: "var(--app-sheets)" },
  { href: "/slides", label: "Slides", icon: Presentation, color: "var(--app-slides)" },
  { href: "/diagrams", label: "Diagrams", icon: Workflow, color: "var(--app-diagrams)" },
  { href: "/pdf", label: "PDF", icon: FileType, color: "var(--app-pdf)" },
  { href: "/sites", label: "Sites", icon: Globe, color: "var(--app-sites)" },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, color: "var(--app-calendar)" },
  { href: "/files", label: "Files", icon: Folder, color: "var(--app-files)" },
  { href: "/settings", label: "Ajustes", icon: Settings },
];

/** What can be created from anywhere. */
export const creations: { kind: NewItemKind; label: string; detail: string; title: string }[] = [
  { kind: "document", label: "Documento", detail: "Nexus Writer", title: "Nuevo documento" },
  { kind: "sheet", label: "Hoja de cálculo", detail: "Nexus Sheets", title: "Nueva hoja de cálculo" },
  { kind: "slides", label: "Presentación", detail: "Nexus Slides", title: "Nueva presentación" },
  { kind: "diagram", label: "Diagrama", detail: "Nexus Diagrams", title: "Nuevo diagrama" },
  { kind: "site", label: "Sitio web", detail: "Nexus Sites", title: "Nuevo sitio web" },
  { kind: "folder", label: "Carpeta", detail: "En tus documentos", title: "Nueva carpeta" },
];
