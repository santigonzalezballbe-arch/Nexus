import { graphlib, layout } from "@dagrejs/dagre";
import { bounds, inside, type Diagram, type Item } from "./diagram";

export type Order = "down" | "right" | "around";
type Place = Map<string, [x: number, y: number]>;

/** Places shapes in rows or columns, following their links. */
function layered(items: Item[], links: Diagram["links"], order: "down" | "right"): Place {
  const graph = new graphlib.Graph({ multigraph: true });
  graph.setGraph({ rankdir: order === "down" ? "TB" : "LR", nodesep: 40, ranksep: 70, edgesep: 20 });
  graph.setDefaultEdgeLabel(() => ({}));
  // The library puts first what it gets last.
  for (const { id, w, h } of items.toReversed()) graph.setNode(id, { width: w, height: h });
  for (const l of links.toReversed()) {
    if (l.from.item === l.to.item) continue;
    // The class that others inherit from goes first.
    const [a, b] = l.end === "triangle" ? [l.to, l.from] : [l.from, l.to];
    graph.setEdge(a.item, b.item, l.text ? { width: l.text.length * 7, height: 18, labelpos: "c" } : {}, l.id);
  }
  layout(graph);
  return new Map(
    items.map(({ id, w, h }) => {
      const { x, y } = graph.node(id) as { x: number; y: number };
      return [id, [Math.round(x - w / 2), Math.round(y - h / 2)]];
    }),
  );
}

/** Places a tree around its first shape, half of the branches on each side. */
function around(items: Item[], links: Diagram["links"]): Place {
  const byId = new Map(items.map((i) => [i.id, i]));
  const near = new Map(items.map((i) => [i.id, [] as string[]]));
  for (const l of links) {
    near.get(l.from.item)!.push(l.to.item);
    near.get(l.to.item)!.push(l.from.item);
  }
  const place: Place = new Map();
  const seen = new Set<string>();
  let top = 0;
  const [GAP_X, GAP_Y] = [70, 18];
  while (seen.size < items.length) {
    const root = items.filter((i) => !seen.has(i.id)).sort((a, b) => near.get(b.id)!.length - near.get(a.id)!.length)[0];
    seen.add(root.id);
    interface Branch { item: Item; children: Branch[]; h: number }
    const grow = (item: Item): Branch => {
      const next = near.get(item.id)!.filter((id) => !seen.has(id));
      for (const id of next) seen.add(id);
      const children = next.map((id) => grow(byId.get(id)!));
      return { item, children, h: Math.max(item.h, stack(children)) };
    };
    const stack = (branches: Branch[]) => branches.reduce((sum, b) => sum + b.h + GAP_Y, branches.length ? -GAP_Y : 0);
    const { children } = grow(root);
    const total = stack(children);
    let split = 0;
    let used = 0;
    while (split < children.length && used + children[split].h / 2 < total / 2) used += children[split++].h + GAP_Y;
    const halves = [children.slice(0, split), children.slice(split)];
    const h = Math.max(root.h, ...halves.map(stack));
    const middle = top + h / 2;
    const put = (branches: Branch[], x: number, center: number, right: boolean) => {
      let y = center - stack(branches) / 2;
      for (const { item, children, h } of branches) {
        place.set(item.id, [Math.round(right ? x : x - item.w), Math.round(y + h / 2 - item.h / 2)]);
        put(children, right ? x + item.w + GAP_X : x - item.w - GAP_X, y + h / 2, right);
        y += h + GAP_Y;
      }
    };
    place.set(root.id, [0, Math.round(middle - root.h / 2)]);
    put(halves[0], root.w + GAP_X, middle, true);
    put(halves[1], -GAP_X, middle, false);
    top += h + 60;
  }
  return place;
}

/** Puts everything in order. What is in a frame stays in it. */
export function arrange(diagram: Diagram, order: Order): Diagram {
  const lifelines = diagram.items.filter((i) => i.kind === "lifeline");
  const frames = diagram.items.filter((i) => i.kind === "frame").sort((a, b) => a.w * a.h - b.w * b.h);
  const owner = new Map<string, Item | null>(diagram.items.map((i) => [i.id, frames.find((f) => f.id !== i.id && inside(diagram, f).includes(i)) ?? null]));
  const changed = new Map<string, Partial<Item>>();

  if (lifelines.length) {
    const top = Math.min(...lifelines.map((l) => l.y));
    let x = Math.min(...lifelines.map((l) => l.x));
    const h = Math.max(...lifelines.map((l) => l.h));
    for (const l of lifelines.toSorted((a, b) => a.x - b.x)) {
      changed.set(l.id, { x, y: top, h });
      x += l.w + 60;
    }
  }
  for (const frame of [...frames, null]) {
    const items = diagram.items.filter((i) => owner.get(i.id) === frame && i.kind !== "frame" && i.kind !== "lifeline");
    if (!items.length || (!frame && frames.length)) continue;
    const ids = new Set(items.map((i) => i.id));
    const links = diagram.links.filter((l) => ids.has(l.from.item) && ids.has(l.to.item));
    // Shapes without links, such as notes, stay where they are if there are others to arrange.
    const linked = items.filter((i) => links.some((l) => l.from.item === i.id || l.to.item === i.id));
    const moving = linked.length ? linked : items;
    const place = order === "around" ? around(moving, links) : layered(moving, links, order);
    const next = bounds(moving.map((i) => ({ ...i, x: place.get(i.id)![0], y: place.get(i.id)![1] })));
    const from = frame ? { x: frame.x + 24, y: frame.y + 48 } : bounds(moving);
    for (const i of moving) {
      const [x, y] = place.get(i.id)!;
      changed.set(i.id, { x: x - next.x + from.x, y: y - next.y + from.y });
    }
    if (frame) changed.set(frame.id, { w: Math.max(160, next.w + 48), h: Math.max(100, next.h + 72) });
  }
  return {
    flow: order === "down" ? "down" : "right",
    items: diagram.items.map((i) => (changed.has(i.id) ? { ...i, ...changed.get(i.id) } : i)),
    links: diagram.links.map((l) => (changed.has(l.from.item) || changed.has(l.to.item) ? { ...l, from: { ...l.from, side: undefined }, to: { ...l.to, side: undefined } } : l)),
  };
}
