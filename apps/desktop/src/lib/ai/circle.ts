export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  width: number;
  height: number;
}

export const isCircleKey = (e: KeyboardEvent) =>
  (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "j";

/** A click, or a line too small to have anything inside. */
const isTap = (path: Point[]) => path.every((p) => Math.hypot(p.x - path[0].x, p.y - path[0].y) < 8);

export function center(path: Point[]): Point {
  const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
  return { x: middle(path.map((p) => p.x)), y: middle(path.map((p) => p.y)) };
}

/** Whether a point is inside a drawn line, whose ends are joined. */
export function inside({ x, y }: Point, path: Point[]): boolean {
  let within = false;
  path.forEach((a, i) => {
    const b = path.at(i - 1)!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) within = !within;
  });
  return within;
}

const contains = (b: Box, { x, y }: Point) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height;

/** Where an element has something to circle: its text, which is often much smaller, or all of it. */
export function contentBox(element: Element): Box {
  const whole = element.getBoundingClientRect();
  if (!element.textContent?.trim() || element.matches(FIGURES) || element.querySelector(FIGURES)) return whole;
  const range = element.ownerDocument.createRange();
  const texts = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    if (!node.nodeValue!.trim()) continue;
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    [left, top] = [Math.min(left, r.left), Math.min(top, r.top)];
    [right, bottom] = [Math.max(right, r.right), Math.max(bottom, r.bottom)];
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}
const FIGURES = "img, svg, table, video, hr, input, button";

/** Part of a box that is inside the line, from 0 to 1. */
function share(box: Box, path: Point[]): number {
  const steps = [0.1, 0.3, 0.5, 0.7, 0.9];
  const points = steps.flatMap((i) => steps.map((j) => ({ x: box.x + box.width * i, y: box.y + box.height * j })));
  return points.filter((p) => inside(p, path)).length / points.length;
}

/**
 * The things that a line goes around. When it is a click, or it only goes around a part of one,
 * the one under its center: the last of them, which is the one in front. `least` is the part of
 * a thing that must be inside.
 */
export function circled<T>(things: { value: T; box: Box }[], path: Point[], least = 0.4): T[] {
  const whole = isTap(path) ? [] : things.filter(({ box }) => share(box, path) >= least);
  if (whole.length) return whole.map((t) => t.value);
  const middle = center(path);
  const under = things.findLast(({ box }) => contains(box, middle)) ?? things.find(({ box }) => share(box, path) > 0);
  return under ? [under.value] : [];
}

/**
 * The words that a line goes around, when it leaves out others of the same elements. Empty
 * otherwise. `place` turns a box of the document of the elements into one of this window.
 */
export function circledWords(elements: Element[], path: Point[], place = (box: Box): Box => box): string {
  const words: string[] = [];
  let all = true;
  for (const element of elements) {
    const texts = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const range = element.ownerDocument.createRange();
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      for (const { 0: word, index } of node.nodeValue!.matchAll(/\S+/g)) {
        range.setStart(node, index);
        range.setEnd(node, index + word.length);
        const { x, y, width, height } = place(range.getBoundingClientRect());
        if (inside({ x: x + width / 2, y: y + height / 2 }, path)) words.push(word);
        else all = false;
      }
    }
  }
  return all ? "" : words.join(" ");
}

export const partNote = (words: string) =>
  words ? `The circle goes only around these words of the selection: ${words}` : "";
