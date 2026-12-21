import { goto } from "$app/navigation";
import { page } from "$app/state";
import { toastError } from "$lib/design-system/toast.svelte";
import { pickFile } from "$lib/ipc";
import { openItem } from "$lib/open";
import { views } from "./views";

/** The panel open over the app, if any. */
export const shell = $state<{ panel: "commands" | "new" | "shortcuts" | null }>({ panel: null });

/** Whether the keys belong to a field or to a panel, and not to the view. */
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || !!target.closest("input, textarea, select, dialog, [popover]"));

export const openFile = () =>
  pickFile()
    .then((item) => item && openItem(item))
    .catch(toastError);

/** Shortcuts that work everywhere. Pages inside a frame must forward their keys here. */
export function shellKeys(e: KeyboardEvent) {
  if (e.defaultPrevented || document.querySelector("dialog[open]")) return;
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  // In a document, Ctrl+K makes a link.
  const linking = page.url.pathname === "/writer" && page.url.searchParams.has("id");
  const place = /^(?:Digit|Numpad)([1-8])$/.exec(e.code)?.[1];

  let action: (() => unknown) | undefined;
  if (key === "f1" || (mod && key === "/")) action = () => (shell.panel = "shortcuts");
  else if (!mod || e.altKey) return;
  else if (e.shiftKey ? key === "p" : key === "k" && !linking) action = () => (shell.panel = "commands");
  else if (e.shiftKey) return;
  else if (key === "n") action = () => (shell.panel = "new");
  else if (key === "o") action = openFile;
  else if (place) action = () => goto(views[Number(place) - 1].href);
  if (!action) return;
  e.preventDefault();
  action();
}
