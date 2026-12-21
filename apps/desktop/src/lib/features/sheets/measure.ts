import type { Cell, Format } from "./api";
import { display } from "./cells";
import { ROW_HEIGHT } from "./geometry";

export const TEXT_SIZE = 13;

let holder: HTMLDivElement | undefined;
/** Size of a text drawn like in a cell. With a width, it breaks into lines. */
function measure(text: string, format: Format, width?: number) {
  if (!holder) {
    holder = document.createElement("div");
    holder.style.cssText = "position:fixed;visibility:hidden;left:0;top:0;padding:4px 6px;line-height:1.35;overflow-wrap:anywhere";
    document.body.append(holder);
  }
  holder.style.width = width ? `${width}px` : "max-content";
  holder.style.whiteSpace = width ? "pre-wrap" : "pre";
  holder.style.fontSize = `${format.size ?? TEXT_SIZE}px`;
  holder.style.fontWeight = format.bold ? "650" : "400";
  holder.textContent = text;
  return holder.getBoundingClientRect();
}

let canvas: CanvasRenderingContext2D | null = null;
/** Quick width of a one-line text, with the margins of a cell. */
export function textWidth(text: string, format: Format): number {
  canvas ??= document.createElement("canvas").getContext("2d");
  if (!canvas) return 0;
  const { bold, italic, size } = format;
  canvas.font = `${italic ? "italic " : ""}${bold ? 650 : 400} ${size ?? TEXT_SIZE}px "Inter Variable", system-ui, sans-serif`;
  return canvas.measureText(text).width + 14;
}

/** Text of a cell. A number that does not fit loses decimals, never digits that would change its size. */
export function displayIn(width: number, { value, format }: Cell): string {
  const text = display(value, format);
  if (typeof value !== "number" || format.wrap || textWidth(text, format) <= width) return text;
  if ((format.number ?? "general") === "general" && format.decimals == null) {
    for (let decimals = Math.min(9, text.length); decimals >= 0; decimals--) {
      // Number() drops zeros at the end.
      const shorter = display(Number(value.toFixed(decimals)), format);
      if (textWidth(shorter, format) <= width) return shorter;
    }
  }
  return "#".repeat(Math.max(1, Math.floor((width - 14) / 9)));
}

/** Width that shows every text of a column whole. Null if it is empty. */
export function fitWidth(cells: Cell[]): number | null {
  const widths = cells.filter((c) => !c.format.wrap && c.raw).map((c) => measure(display(c.value, c.format), c.format).width);
  return widths.length ? Math.ceil(Math.max(...widths)) + 4 : null;
}

/** Height that shows every text of a row whole. Null for the default one. */
export function fitHeight(cells: Cell[], width: (col: number) => number): number | null {
  const tall = cells.filter((c) => c.format.wrap || c.format.size || c.raw.includes("\n"));
  const heights = tall.map((c) => measure(display(c.value, c.format) || " ", c.format, c.format.wrap ? width(c.col) : undefined).height);
  const height = Math.ceil(Math.max(0, ...heights));
  return height > ROW_HEIGHT ? height : null;
}
