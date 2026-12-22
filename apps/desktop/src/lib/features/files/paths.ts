import type { Location } from "$lib/ipc";

const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
export const byName = (a: { name: string }, b: { name: string }) => collator.compare(a.name, b.name);

export const join = (at: Location, name: string): Location => ({
  workspace: at.workspace,
  path: at.path ? `${at.path}/${name}` : name,
});

export const parent = (path: string) => path.split("/").slice(0, -1).join("/");

export function formatSize(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  const step = bytes < 1 ? 0 : Math.min(units.length - 1, Math.floor(Math.log10(bytes) / 3));
  const value = bytes / 1000 ** step;
  return `${value.toLocaleString("es", { maximumFractionDigits: value < 10 && step ? 1 : 0 })} ${units[step]}`;
}
