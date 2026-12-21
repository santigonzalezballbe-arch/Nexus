import { bounds, isList, type Diagram, type End, type Item, type Link, type Side } from "./diagram";

export type Point = [x: number, y: number];
export interface Path {
  d: string;
  points: Point[];
  /** Direction of the line where it leaves each shape, away from it. */
  out: [Point, Point];
  /** Where the text goes. */
  middle: Point;
}

const out: Record<Side, Point> = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
const opposite: Record<Side, Side> = { top: "bottom", right: "left", bottom: "top", left: "right" };
const upright = (side: Side) => side === "top" || side === "bottom";
const center = (i: Item): Point => [i.x + i.w / 2, i.y + i.h / 2];

/** Sides that two shapes use to look at each other. */
function facing(a: Item, b: Item, flow: Diagram["flow"], curve: boolean): [Side, Side] {
  const right = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
  const down = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  const across = curve || flow === "right" ? right >= 20 || right >= down : down < 24 && right > down;
  const [[ax, ay], [bx, by]] = [center(a), center(b)];
  const side: Side = across ? (bx >= ax ? "right" : "left") : by >= ay ? "bottom" : "top";
  return [side, opposite[side]];
}

/** Point of a side, from 0 to 1. Only straight sides have room for more than one. */
function port(item: Item, side: Side, share: number): Point {
  const straight = isList(item) || ["rect", "round", "component", "note", "frame", "text", "document"].includes(item.kind);
  const at = straight ? share : 0.5;
  const skew = item.kind === "io" ? 8 : 0;
  switch (side) {
    case "top": return [item.x + item.w * at, item.y];
    case "bottom": return [item.x + item.w * at, item.y + item.h - (item.kind === "document" ? 6 : 0)];
    case "left": return [item.x + skew, item.y + item.h * at];
    case "right": return [item.x + item.w - skew, item.y + item.h * at];
  }
}

/** Where a straight line to the center of a shape crosses its border. */
function crossing(item: Item, [px, py]: Point): Point {
  const [cx, cy] = center(item);
  const [dx, dy] = [px - cx, py - cy];
  if (!dx && !dy) return [cx, cy];
  const [hw, hh] = [item.w / 2, item.h / 2];
  const reach =
    item.kind === "ellipse" ? 1 / Math.hypot(dx / hw, dy / hh)
    : item.kind === "diamond" ? 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh)
    : 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
  return [cx + dx * reach, cy + dy * reach];
}

const STUB = 24;
/** Turns between two sides with only horizontal and vertical lines. */
function elbow(p: Point, from: Side, q: Point, to: Side): Point[] {
  const a: Point = [p[0] + out[from][0] * STUB, p[1] + out[from][1] * STUB];
  const b: Point = [q[0] + out[to][0] * STUB, q[1] + out[to][1] * STUB];
  if (upright(from) !== upright(to)) {
    const corner: Point = upright(from) ? [p[0], q[1]] : [q[0], p[1]];
    const ahead = (corner[0] - p[0]) * out[from][0] + (corner[1] - p[1]) * out[from][1];
    const back = (corner[0] - q[0]) * out[to][0] + (corner[1] - q[1]) * out[to][1];
    if (ahead > 8 && back > 8) return [p, corner, q];
    return upright(from) ? [p, a, [b[0], a[1]], b, q] : [p, a, [a[0], b[1]], b, q];
  }
  // The same case with the axes changed, so it is written once.
  const [i, j] = upright(from) ? [1, 0] : [0, 1];
  const at = (main: number, cross: number): Point => (i ? [cross, main] : [main, cross]);
  if (from === to) {
    const far = out[from][i] > 0 ? Math.max(a[i], b[i]) : Math.min(a[i], b[i]);
    return [p, at(far, p[j]), at(far, q[j]), q];
  }
  if ((q[i] - p[i]) * out[from][i] >= STUB) {
    if (Math.abs(p[j] - q[j]) < 1) return [p, q];
    const half = (p[i] + q[i]) / 2;
    return [p, at(half, p[j]), at(half, q[j]), q];
  }
  const half = (p[j] + q[j]) / 2;
  return [p, a, at(a[i], half), at(b[i], half), b, q];
}

const n = (value: number) => Math.round(value * 10) / 10;
/** Lines with round corners. */
function rounded(points: Point[]): string {
  let d = `M${n(points[0][0])} ${n(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [[ax, ay], [x, y], [bx, by]] = [points[i - 1], points[i], points[i + 1]];
    const [before, after] = [Math.hypot(x - ax, y - ay), Math.hypot(bx - x, by - y)];
    const r = Math.min(8, before / 2, after / 2);
    if (r < 0.5) continue;
    d += `L${n(x + ((ax - x) * r) / before)} ${n(y + ((ay - y) * r) / before)}Q${n(x)} ${n(y)} ${n(x + ((bx - x) * r) / after)} ${n(y + ((by - y) * r) / after)}`;
  }
  const last = points.at(-1)!;
  return `${d}L${n(last[0])} ${n(last[1])}`;
}
function halfway(points: Point[]): Point {
  const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
  let left = lengths.reduce((a, b) => a + b, 0) / 2;
  for (const [i, length] of lengths.entries()) {
    if (left <= length && length) {
      const [[ax, ay], [bx, by]] = [points[i], points[i + 1]];
      return [ax + ((bx - ax) * left) / length, ay + ((by - ay) * left) / length];
    }
    left -= length;
  }
  return points[0];
}

/** The way of every link. They are found together, so that the ones on the same side do not cover each other. */
export function routes(diagram: Diagram): Map<string, Path> {
  const items = new Map(diagram.items.map((i) => [i.id, i]));
  const paths = new Map<string, Path>();
  interface Slot { key: string; cross: number }
  const sides = new Map<string, Slot[]>();
  const plans: { link: Link; a: Item; b: Item; ends: [Side, Side]; keys: [string, string] }[] = [];
  const pairs = new Map<string, number>();

  for (const link of diagram.links) {
    const [a, b] = [items.get(link.from.item)!, items.get(link.to.item)!];
    if (a.kind === "lifeline" && b.kind === "lifeline") {
      paths.set(link.id, message(a, link.from, b, link.to));
      continue;
    }
    if (a === b) {
      const [x, y] = [a.x + a.w, a.y];
      const points: Point[] = [[x, y + a.h * 0.3], [x + 30, y + a.h * 0.3], [x + 30, y - 24], [x - a.w * 0.25, y - 24], [x - a.w * 0.25, y]];
      paths.set(link.id, { d: rounded(points), points, out: [out.right, out.top], middle: [x + 30, y - 24] });
      continue;
    }
    if (link.route === "straight") {
      const p = link.from.side ? port(a, link.from.side, 0.5) : crossing(a, center(b));
      const q = link.to.side ? port(b, link.to.side, 0.5) : crossing(b, center(a));
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const u: Point = [(q[0] - p[0]) / length, (q[1] - p[1]) / length];
      paths.set(link.id, { d: rounded([p, q]), points: [p, q], out: [u, [-u[0], -u[1]]], middle: halfway([p, q]) });
      continue;
    }
    const auto = facing(a, b, diagram.flow, link.route === "curve");
    const ends: [Side, Side] = [link.from.side ?? auto[0], link.to.side ?? auto[1]];
    const pair = [a.id, b.id].sort().join();
    const repeated = pairs.get(pair) ?? 0;
    pairs.set(pair, repeated + 1);
    const keys = ([[a, b, link.start], [b, a, link.end]] as const).map(([item, other, tip], i) => {
      const side = ends[i];
      const key = `${tip} ${link.line} ${link.color} ${repeated}`;
      const slots = sides.get(`${item.id} ${side}`) ?? [];
      const cross = center(other)[upright(side) ? 0 : 1];
      // Links that end in the same way share the place, like the branches of a tree.
      if (!slots.some((s) => s.key === key)) slots.push({ key, cross: cross + repeated });
      sides.set(`${item.id} ${side}`, slots);
      return key;
    }) as [string, string];
    plans.push({ link, a, b, ends, keys });
  }

  for (const slots of sides.values()) slots.sort((x, y) => x.cross - y.cross);
  for (const { link, a, b, ends, keys } of plans) {
    const [p, q] = ([[a, 0], [b, 1]] as const).map(([item, i]) => {
      const slots = sides.get(`${item.id} ${ends[i]}`)!;
      return port(item, ends[i], (slots.findIndex((s) => s.key === keys[i]) + 1) / (slots.length + 1));
    });
    // A tiny turn looks like a mistake, so shapes that are almost in line get a straight link.
    const j = upright(ends[0]) ? 0 : 1;
    if (ends[1] === opposite[ends[0]] && Math.abs(p[j] - q[j]) < 7) p[j] = q[j] = (p[j] + q[j]) / 2;
    const [u, v] = [out[ends[0]], out[ends[1]]];
    if (link.route === "curve") {
      const pull = Math.max(30, Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.42);
      const [c, e]: Point[] = [[p[0] + u[0] * pull, p[1] + u[1] * pull], [q[0] + v[0] * pull, q[1] + v[1] * pull]];
      const at = (t: number): Point => [0, 1].map((k) => (1 - t) ** 3 * p[k] + 3 * (1 - t) ** 2 * t * c[k] + 3 * (1 - t) * t ** 2 * e[k] + t ** 3 * q[k]) as Point;
      const points = Array.from({ length: 13 }, (_, i) => at(i / 12));
      paths.set(link.id, { d: `M${[p, c, e, q].map(([x, y], i) => `${i === 1 ? "C" : ""}${n(x)} ${n(y)}`).join(" ")}`, points, out: [u, v], middle: at(0.5) });
      continue;
    }
    const points = elbow(p, ends[0], q, ends[1]);
    paths.set(link.id, { d: rounded(points), points, out: [u, v], middle: halfway(points) });
  }
  return paths;
}

/** A message between two participants of a sequence. */
function message(a: Item, from: End, b: Item, to: End): Path {
  const x = a.x + a.w / 2;
  const y = a.y + (from.at ?? 90);
  if (a === b) {
    const points: Point[] = [[x, y], [x + 46, y], [x + 46, y + 26], [x, y + 26]];
    return { d: rounded(points), points, out: [out.right, out.right], middle: [x + 46, y + 13] };
  }
  const points: Point[] = [[x, y], [b.x + b.w / 2, b.y + (to.at ?? from.at ?? 90)]];
  const side = points[1][0] > x ? out.right : out.left;
  return { d: rounded(points), points, out: [side, [-side[0], 0]], middle: halfway(points) };
}

/** Rectangle around everything, with the links. */
export function extent(diagram: Diagram, paths: Map<string, Path>, margin = 0) {
  const boxes = [
    ...diagram.items.map((i) => (i.kind === "actor" ? { ...i, x: i.x - 20, w: i.w + 40 } : i)),
    ...[...paths.values()].flatMap((p) => p.points.map(([x, y]) => ({ x, y, w: 0, h: 0 }))),
  ];
  const { x, y, w, h } = bounds(boxes);
  return { x: x - margin, y: y - margin, w: w + 2 * margin, h: h + 2 * margin };
}
