/** How much a page is turned to the right. */
export type Turn = 0 | 90 | 180 | 270;
export type Point = [x: number, y: number];

export interface Page {
  id: string;
  /** Which of the open files it comes from, or -1 for a blank page. */
  source: number;
  index: number;
  /** Turn that the file gives to the page, and the one added here. */
  base: Turn;
  added: Turn;
  /** Visible part of the page in the file, before turning it. */
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Placed {
  id: string;
  /** Turn of the page when this was added. Its places are measured from the top left corner of that view. */
  turn: Turn;
}
export interface TextMark extends Placed {
  type: "highlight" | "underline" | "strike";
  rects: { x: number; y: number; w: number; h: number }[];
  color: string;
}
export interface InkMark extends Placed {
  type: "ink";
  points: Point[];
  color: string;
  width: number;
}
export interface NoteMark extends Placed {
  type: "text";
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
}
export interface ImageMark extends Placed {
  type: "image";
  x: number;
  y: number;
  w: number;
  h: number;
  /** A data address with a PNG or JPEG. */
  src: string;
}
export type Mark = TextMark | InkMark | NoteMark | ImageMark;

export interface PdfState {
  pages: Page[];
  marks: Record<string, Mark[]>;
}

let count = 0;
export const newId = () => `${Date.now().toString(36)}${(count++).toString(36)}`;
export const turnOf = (page: Page) => ((page.base + page.added) % 360) as Turn;
/** Size of a page as it is seen. */
export const sizeOf = (page: Page, turn = turnOf(page)): { w: number; h: number } => (turn % 180 ? { w: page.h, h: page.w } : { w: page.w, h: page.h });

/** Changes a point (x, y) into (ax + cy + e, bx + dy + f), like in PDF and SVG files. */
export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];
export const apply = ([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point => [a * x + c * y + e, b * x + d * y + f];
/** From what is seen with a turn, measured down from the top, to the coordinates of the file, measured up from the bottom. */
export function toFile({ x, y, w, h }: Page, turn: Turn): Matrix {
  switch (turn) {
    case 0: return [1, 0, 0, -1, x, y + h];
    case 90: return [0, 1, 1, 0, x, y];
    case 180: return [-1, 0, 0, 1, x + w, y];
    case 270: return [0, -1, -1, 0, x + w, y + h];
  }
}
/** From the coordinates of the file to what is seen with a turn. */
export function fromFile(page: Page, turn: Turn): Matrix {
  const [a, b, c, d, e, f] = toFile(page, turn);
  const det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}
/** From what was seen with one turn to what is seen with another. */
export function between(page: Page, from: Turn, to: Turn): Matrix {
  const back = fromFile(page, to);
  const start = toFile(page, from);
  const [o, i, j] = [[0, 0], [1, 0], [0, 1]].map((p) => apply(back, apply(start, p as Point)));
  return [i[0] - o[0], i[1] - o[1], j[0] - o[0], j[1] - o[1], o[0], o[1]].map((n) => n + 0) as Matrix;
}

export const LINE = 1.25;
const context = document.createElement("canvas").getContext("2d")!;
/** Letters of the text that is added. Every PDF program has them, so they do not go in the file. */
export const FONT = "Helvetica, Arial, 'Liberation Sans', sans-serif";
export function noteSize({ text, size }: Pick<NoteMark, "text" | "size">): { w: number; h: number } {
  context.font = `${size}px ${FONT}`;
  const lines = text.split("\n");
  return { w: Math.max(size, ...lines.map((l) => context.measureText(l).width)), h: lines.length * size * LINE };
}
export function boundsOf(mark: Mark): { x: number; y: number; w: number; h: number } {
  if (mark.type === "image") return mark;
  if (mark.type === "text") return { x: mark.x, y: mark.y, ...noteSize(mark) };
  const pad = mark.type === "ink" ? mark.width / 2 + 1 : 0;
  const corners = mark.type === "ink" ? mark.points : mark.rects.flatMap((r): Point[] => [[r.x, r.y], [r.x + r.w, r.y + r.h]]);
  const [xs, ys] = [corners.map((p) => p[0]), corners.map((p) => p[1])];
  const [x, y] = [Math.min(...xs) - pad, Math.min(...ys) - pad];
  return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
}
export function moved<M extends Mark>(mark: M, dx: number, dy: number): M {
  if (mark.type === "ink") return { ...mark, points: mark.points.map(([x, y]) => [x + dx, y + dy]) };
  if (mark.type === "text" || mark.type === "image") return { ...mark, x: mark.x + dx, y: mark.y + dy };
  return mark;
}
/** A smooth line through some points. */
export function inkPath(points: Point[]): string {
  const n = (v: number) => Math.round(v * 100) / 100;
  if (points.length === 1) return `M${n(points[0][0])} ${n(points[0][1])}l0.01 0`;
  let d = `M${n(points[0][0])} ${n(points[0][1])}`;
  for (const [i, [x, y]] of points.entries()) {
    if (!i || i === points.length - 1) continue;
    const [nx, ny] = points[i + 1];
    d += `Q${n(x)} ${n(y)} ${n((x + nx) / 2)} ${n((y + ny) / 2)}`;
  }
  const last = points.at(-1)!;
  return `${d}L${n(last[0])} ${n(last[1])}`;
}
