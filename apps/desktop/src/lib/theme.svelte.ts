import { getTheme, setTheme, type Theme } from "./ipc";

function apply(value: Theme) {
  document.documentElement.dataset.theme = value;
  theme.current = value;
}

export const theme = $state({ current: (document.documentElement.dataset.theme ?? "system") as Theme });

/** Re-reads the saved theme: after a page reload, the value injected at startup may be stale. */
export const syncTheme = async () => apply(await getTheme());

export async function changeTheme(value: Theme) {
  const previous = theme.current;
  apply(value);
  try {
    await setTheme(value);
  } catch (e) {
    apply(previous);
    throw e;
  }
}
