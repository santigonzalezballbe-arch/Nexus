import { goto } from "$app/navigation";
import { openRecent, type ItemKind, type RecentItem } from "./ipc";

/** Route of the app that edits each native kind of file. */
const editors: Partial<Record<ItemKind, string>> = {
  document: "/writer",
  sheet: "/sheets",
  slides: "/slides",
  diagram: "/diagrams",
  pdf: "/pdf",
  site: "/sites",
};

/** Opens a file in its Nexus app, or in the system's default app if there is none. */
export async function openItem(item: Pick<RecentItem, "id" | "kind" | "native">) {
  const editor = item.native && editors[item.kind];
  if (editor) await goto(`${editor}?id=${item.id}`);
  else await openRecent(item.id);
}
