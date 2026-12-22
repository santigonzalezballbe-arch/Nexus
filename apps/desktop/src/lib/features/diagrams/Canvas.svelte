<script lang="ts">
  import { untrack } from "svelte";
  import { bounds, fit, inside, isList, LIFELINE_HEAD, linkStyle, newId, newLink, type Diagram, type Item, type Side } from "./diagram";
  import { drawItem, drawLink, layers } from "./draw";
  import ItemEditor from "./ItemEditor.svelte";
  import { extent, routes, type Point } from "./route";

  interface Props {
    diagram: Diagram;
    selected: string[];
    editing: string | null;
    zoom: number;
    /** Changes with the same key in a row are undone together. */
    onchange: (diagram: Diagram, key?: string) => void;
    oncontextmenu: (e: MouseEvent) => void;
  }
  let { diagram, selected = $bindable(), editing = $bindable(), zoom = $bindable(), onchange, oncontextmenu }: Props = $props();

  const GRID = 10;
  let area = $state<HTMLElement>();
  let size = $state({ w: 0, h: 0 });
  /** Place of the corner of the drawing on the screen. */
  let pan = $state({ x: 0, y: 0 });
  let space = $state(false);
  let hovered = $state<string | null>(null);

  type Handle = "nw" | "ne" | "sw" | "se" | "n" | "s" | "e" | "w";
  type Action =
    | { type: "pan"; x: number; y: number }
    | { type: "marquee"; from: Point; to: Point; keep: string[] }
    | { type: "move"; from: Point; items: Item[]; by: Point; moved: boolean; id: string }
    | { type: "message"; id: string; from: Point; at: number; moved: boolean }
    | { type: "resize"; handle: Handle; item: Item; from: Point }
    | { type: "link"; from: string; side: Side; to: Point; moved: boolean; key: string; at?: number }
    | { type: "reconnect"; id: string; end: "from" | "to"; to: Point };
  let action = $state.raw<Action | null>(null);
  let guides = $state.raw<{ x?: number; y?: number }>({});

  const paths = $derived(routes(diagram));
  const parts = $derived(layers(diagram));
  const only = $derived(selected.length === 1 ? diagram.items.find((i) => i.id === selected[0]) : undefined);
  const onlyLink = $derived(selected.length === 1 ? diagram.links.find((l) => l.id === selected[0]) : undefined);
  const chosen = $derived(diagram.items.filter((i) => selected.includes(i.id)));
  /** The shape that shows the points to start a link from. */
  const starting = $derived(action || editing ? undefined : (only ?? diagram.items.find((i) => i.id === hovered)));
  const linking = $derived(action?.type === "link" || action?.type === "reconnect" ? action : null);
  const target = $derived(linking && hit(linking.to));

  const toDrawing = (e: { clientX: number; clientY: number }): Point => {
    const box = area!.getBoundingClientRect();
    return [(e.clientX - box.left - pan.x) / zoom, (e.clientY - box.top - pan.y) / zoom];
  };
  /** The point of the drawing in the middle of the screen. */
  export const middle = (): Point => [(size.w / 2 - pan.x) / zoom, (size.h / 2 - pan.y) / zoom];
  /** The point of the drawing under the pointer, or null if it is outside. */
  export function under(e: PointerEvent): Point | null {
    const box = area!.getBoundingClientRect();
    return e.clientX > box.left && e.clientX < box.right && e.clientY > box.top && e.clientY < box.bottom ? toDrawing(e) : null;
  }
  export function zoomTo(next: number, at: Point = [size.w / 2, size.h / 2]) {
    next = Math.min(4, Math.max(0.1, next));
    pan = { x: at[0] - ((at[0] - pan.x) * next) / zoom, y: at[1] - ((at[1] - pan.y) * next) / zoom };
    zoom = next;
  }
  /** Shows everything. */
  export function fitAll() {
    if (!diagram.items.length) {
      zoom = 1;
      pan = { x: size.w / 2, y: size.h / 2 };
      return;
    }
    const { x, y, w, h } = extent(diagram, paths, 32);
    zoom = Math.min(1.25, size.w / w, size.h / h);
    pan = { x: (size.w - w * zoom) / 2 - x * zoom, y: (size.h - h * zoom) / 2 - y * zoom };
  }
  // What is being written may be out of view, or behind the panel that opens with it.
  $effect(() => {
    if (!editing || !size.w) return;
    untrack(() => {
      const item = diagram.items.find((i) => i.id === editing);
      if (!item) return;
      const [x, y] = screen([item.x, item.y]);
      const into = (start: number, length: number, room: number) => (start < 40 ? 40 - start : Math.min(0, room - 40 - start - length));
      const by = { x: into(x, item.w * zoom, size.w), y: into(y, item.h * zoom, size.h) };
      if (by.x || by.y) pan = { x: pan.x + by.x, y: pan.y + by.y };
    });
  });
  let shown = false;
  $effect(() => {
    if (shown || !size.w || !size.h) return;
    shown = true;
    untrack(fitAll);
  });

  const contains = (i: Item, [x, y]: Point) => x >= i.x && x <= i.x + i.w && y >= i.y && y <= i.y + (i.kind === "frame" ? 40 : i.h);
  /** The shape at a point. The last ones are in front. */
  function hit(p: Point): Item | undefined {
    return (
      parts.front.findLast((i) => contains(i, p)) ??
      parts.back.findLast((i) => i.kind === "lifeline" && contains(i, p)) ??
      // Any part of a group is good to link it.
      parts.back.findLast((i) => p[0] >= i.x && p[0] <= i.x + i.w && p[1] >= i.y && p[1] <= i.y + i.h)
    );
  }

  const snap = (value: number) => Math.round(value / GRID) * GRID;
  /** Moves a little to line up with other shapes, or with the grid. */
  function align(items: Item[], [dx, dy]: Point, free: boolean): Point {
    guides = {};
    if (free) return [Math.round(dx), Math.round(dy)];
    const box = bounds(items);
    const moving = new Set(items.map((i) => i.id));
    const others = diagram.items.filter((i) => !moving.has(i.id));
    const near = 6 / zoom;
    const best = (start: number, length: number, axis: "x" | "y") => {
      let found: { by: number; at: number } | null = null;
      for (const other of others) {
        const [o, l] = axis === "x" ? [other.x, other.w] : [other.y, other.h];
        for (const [mine, its] of [[start, o], [start + length / 2, o + l / 2], [start + length, o + l]]) {
          const by = its - mine;
          if (Math.abs(by) <= near && (!found || Math.abs(by) < Math.abs(found.by))) found = { by, at: its };
        }
      }
      return found;
    };
    const x = best(box.x + dx, box.w, "x");
    const y = best(box.y + dy, box.h, "y");
    guides = { x: x?.at, y: y?.at };
    return [x ? dx + x.by : snap(box.x + dx) - box.x, y ? dy + y.by : snap(box.y + dy) - box.y];
  }

  function capture(e: PointerEvent, next: Action) {
    action = next;
    area!.setPointerCapture(e.pointerId);
  }
  function start(e: PointerEvent) {
    if ((e.target as Element).closest(".writing, .controls")) return;
    editing = null;
    area!.focus({ preventScroll: true });
    if (e.button === 1 || (e.button === 0 && space)) {
      e.preventDefault();
      return capture(e, { type: "pan", x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
    const id = (e.target as Element).closest<SVGElement>("[data-id]")?.dataset.id;
    if (e.button === 2) {
      if (id && !selected.includes(id)) selected = [id];
      if (!id) selected = [];
      return;
    }
    if (e.button) return;
    const p = toDrawing(e);
    if (!id) {
      const keep = e.shiftKey ? selected : [];
      selected = keep;
      return capture(e, { type: "marquee", from: p, to: p, keep });
    }
    if (e.shiftKey) {
      selected = selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id];
      return;
    }
    if (!selected.includes(id)) selected = [id];
    const link = diagram.links.find((l) => l.id === id);
    if (link) {
      if (link.from.at !== undefined) capture(e, { type: "message", id, from: p, at: link.from.at, moved: false });
      return;
    }
    const items = new Set(diagram.items.filter((i) => selected.includes(i.id)));
    for (const frame of [...items].filter((i) => i.kind === "frame")) for (const i of inside(diagram, frame)) items.add(i);
    capture(e, { type: "move", from: p, items: [...items], by: [0, 0], moved: false, id });
  }

  function move(e: PointerEvent) {
    if (!action) {
      hovered = (e.target as Element).closest<SVGElement>("[data-item]")?.dataset.id ?? (e.target as Element).closest<HTMLElement>("[data-near]")?.dataset.near ?? null;
      return;
    }
    const p = toDrawing(e);
    switch (action.type) {
      case "pan":
        pan = { x: e.clientX - action.x, y: e.clientY - action.y };
        break;
      case "marquee": {
        action = { ...action, to: p };
        const [x, y] = [Math.min(action.from[0], p[0]), Math.min(action.from[1], p[1])];
        const [r, b] = [Math.max(action.from[0], p[0]), Math.max(action.from[1], p[1])];
        const inBox = diagram.items.filter((i) => i.x >= x && i.y >= y && i.x + i.w <= r && i.y + i.h <= b).map((i) => i.id);
        selected = [...new Set([...action.keep, ...inBox])];
        break;
      }
      case "move": {
        const d: Point = [p[0] - action.from[0], p[1] - action.from[1]];
        if (!action.moved && Math.hypot(...d) * zoom < 4) return;
        const by = align(action.items, d, e.altKey);
        const moved = new Map(action.items.map((i) => [i.id, i]));
        action = { ...action, moved: true, by };
        onchange({ ...diagram, items: diagram.items.map((i) => (moved.has(i.id) ? { ...i, x: moved.get(i.id)!.x + by[0], y: moved.get(i.id)!.y + by[1] } : i)) }, `move ${action.from}`);
        break;
      }
      case "message": {
        const { id } = action;
        const at = Math.max(LIFELINE_HEAD + 20, Math.round(action.at + p[1] - action.from[1]));
        if (at === diagram.links.find((l) => l.id === id)!.from.at) return;
        action = { ...action, moved: true };
        onchange({ ...diagram, links: diagram.links.map((l) => (l.id === id ? { ...l, from: { ...l.from, at }, to: { ...l.to, at } } : l)) }, `message ${action.from}`);
        break;
      }
      case "resize": {
        const { item, handle, from } = action;
        const [dx, dy] = [p[0] - from[0], p[1] - from[1]];
        let { x, y, w, h } = item;
        const least = isList(item) ? 120 : 20;
        const to = (value: number) => (e.altKey ? Math.round(value) : snap(value));
        if (handle.includes("e")) w = Math.max(least, to(x + w + dx) - x);
        if (handle.includes("s")) h = Math.max(20, to(y + h + dy) - y);
        if (handle.includes("w")) [x, w] = ((left) => [left, item.x + item.w - left])(Math.min(item.x + item.w - least, to(x + dx)));
        if (handle.includes("n")) [y, h] = ((top) => [top, item.y + item.h - top])(Math.min(item.y + item.h - 20, to(y + dy)));
        const next = fit({ ...item, x, y, w, h });
        onchange({ ...diagram, items: diagram.items.map((i) => (i.id === item.id ? next : i)) }, `resize ${from}`);
        break;
      }
      case "link":
        action = { ...action, to: p, moved: action.moved || Math.hypot(p[0] - action.to[0], p[1] - action.to[1]) * zoom > 5 };
        break;
      case "reconnect":
        action = { ...action, to: p };
    }
  }

  function end() {
    const done = action;
    action = null;
    guides = {};
    if (done?.type === "move" && !done.moved) {
      // A click on one of several selected shapes keeps only that one.
      if (selected.length > 1) selected = [done.id];
    } else if (done?.type === "link") {
      connect(done);
    } else if (done?.type === "reconnect") {
      const to = hit(done.to);
      const link = diagram.links.find((l) => l.id === done.id)!;
      if (to && to.id !== link[done.end].item) {
        onchange({ ...diagram, links: diagram.links.map((l) => (l === link ? { ...l, [done.end]: { item: to.id, ...(l[done.end].at !== undefined && to.kind === "lifeline" && { at: l[done.end].at }) } } : l)) });
      }
    }
  }

  const step: Record<Side, Point> = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };
  /** Links with the shape at the end of the drag. Where there is none, it makes one like the first. */
  function connect({ from, side, to, moved, at }: Extract<Action, { type: "link" }>) {
    const item = diagram.items.find((i) => i.id === from)!;
    const style = linkStyle(diagram, item);
    const other = moved ? hit(to) : undefined;
    if (at !== undefined) {
      if (other?.kind !== "lifeline") return;
      const link = newLink({ item: from, at }, { item: other.id, at }, { ...style, route: "straight", text: "Mensaje" });
      onchange({ ...diagram, links: [...diagram.links, link] });
      selected = [link.id];
      editing = link.id;
      return;
    }
    if (other) {
      if (other === item && !moved) return;
      const link = newLink({ item: from }, { item: other.id }, style);
      onchange({ ...diagram, links: [...diagram.links, link] });
      selected = [link.id];
      return;
    }
    const [ux, uy] = step[side];
    const fresh: Item = fit({
      ...item,
      id: newId(),
      text: isList(item) ? (item.kind === "class" ? "Clase" : "tabla") : "",
      ...(item.sections && { sections: item.sections.map(() => ""), stereotype: undefined }),
    });
    let [x, y] = moved
      ? [snap(to[0] - (ux < 0 ? fresh.w : ux > 0 ? 0 : fresh.w / 2)), snap(to[1] - (uy < 0 ? fresh.h : uy > 0 ? 0 : fresh.h / 2))]
      : [item.x + ux * (ux > 0 ? item.w + 70 : fresh.w + 70), item.y + uy * (uy > 0 ? item.h + 70 : fresh.h + 70)];
    // Beside the ones that are already there.
    const taken = () => diagram.items.some((i) => i.kind !== "frame" && x < i.x + i.w + 10 && x + fresh.w + 10 > i.x && y < i.y + i.h + 10 && y + fresh.h + 10 > i.y);
    while (!moved && taken()) [x, y] = ux ? [x, y + fresh.h + 30] : [x + fresh.w + 30, y];
    const next = { ...fresh, x, y };
    onchange({ ...diagram, items: [...diagram.items, next], links: [...diagram.links, newLink({ item: from }, { item: next.id }, style)] });
    selected = [next.id];
    editing = next.id;
  }

  function wheel(e: WheelEvent) {
    e.preventDefault();
    const box = area!.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) zoomTo(zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 300), [e.clientX - box.left, e.clientY - box.top]);
    else pan = e.shiftKey && !e.deltaX ? { x: pan.x - e.deltaY, y: pan.y } : { x: pan.x - e.deltaX, y: pan.y - e.deltaY };
  }
  // Svelte's own wheel handlers cannot stop the page from zooming.
  const onwheel = (node: HTMLElement) => {
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  };

  const handles: [Handle, number, number][] = [["nw", 0, 0], ["n", 0.5, 0], ["ne", 1, 0], ["e", 1, 0.5], ["se", 1, 1], ["s", 0.5, 1], ["sw", 0, 1], ["w", 0, 0.5]];
  const cursors = { nw: "nwse", se: "nwse", ne: "nesw", sw: "nesw", n: "ns", s: "ns", e: "ew", w: "ew" };
  const dots: [Side, number, number, string][] = [["top", 0.5, 0, "arriba"], ["right", 1, 0.5, "a la derecha"], ["bottom", 0.5, 1, "abajo"], ["left", 0, 0.5, "a la izquierda"]];
  const screen = ([x, y]: Point): Point => [x * zoom + pan.x, y * zoom + pan.y];
  const place = (i: Item) => `translate(${i.x} ${i.y})`;

  /** Heights of a lifeline from where a message can start: one below the last message. */
  const nextAt = $derived(Math.max(LIFELINE_HEAD, ...diagram.links.map((l) => l.from.at ?? 0)) + 46);
  const text = $derived(editing ? (diagram.items.find((i) => i.id === editing) ?? diagram.links.find((l) => l.id === editing)) : undefined);
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === " " && !editing && document.activeElement === area) {
      e.preventDefault();
      space = true;
    }
  }}
  onkeyup={(e) => e.key === " " && (space = false)}
/>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class={["area", (space || action?.type === "pan") && "panning"]}
  role="application"
  aria-label="Dibujo"
  tabindex="0"
  bind:this={area}
  bind:clientWidth={null, (w) => (size.w = w ?? 0)}
  bind:clientHeight={null, (h) => (size.h = h ?? 0)}
  {@attach onwheel}
  onpointerdown={start}
  onpointermove={move}
  onpointerup={end}
  onpointercancel={end}
  ondblclick={(e) => {
    if ((e.target as Element).closest(".writing, .controls")) return;
    // The target is always the whole area, because it captures the pointer.
    const id = document.elementFromPoint(e.clientX, e.clientY)?.closest<SVGElement>("[data-id]")?.dataset.id;
    if (id) editing = id;
  }}
  {oncontextmenu}
  style:--dot="{20 * zoom}px"
  style:background-position="{pan.x}px {pan.y}px"
>
  <svg font-family="'Inter Variable', sans-serif">
    <g transform="translate({pan.x} {pan.y}) scale({zoom})">
      {#each parts.back as item (item.id)}
        <g data-id={item.id} data-item transform={place(item)}>
          {@html drawItem(item, editing === item.id)}
          {#if item.kind === "lifeline"}<rect x={item.w / 2 - 8} y={LIFELINE_HEAD} width="16" height={item.h - LIFELINE_HEAD} fill="transparent" />{/if}
        </g>
      {/each}
      {#each diagram.links as link (link.id)}
        {const path = $derived(paths.get(link.id)!)}
        <g data-id={link.id} class={["link", selected.includes(link.id) && "selected"]}>
          <path d={path.d} class="wide" stroke-width={14 / Math.min(1, zoom)} />
          {@html drawLink(link, path, editing === link.id)}
        </g>
      {/each}
      {#each parts.front as item (item.id)}
        <g data-id={item.id} data-item transform={place(item)}>
          {#if !item.fill}<rect width={item.w} height={item.h} fill="transparent" />{/if}
          {@html drawItem(item, editing === item.id)}
        </g>
      {/each}
      {#if linking}
        {const source = $derived(linking.type === "link" ? diagram.items.find((i) => i.id === linking.from)! : null)}
        {const from = $derived(
          linking.type === "reconnect"
            ? paths.get(linking.id)!.points.at(linking.end === "from" ? -1 : 0)!
            : linking.at !== undefined
              ? [source!.x + source!.w / 2, source!.y + linking.at]
              : [source!.x + source!.w * (dots.find(([s]) => s === linking.side)![1]), source!.y + source!.h * dots.find(([s]) => s === linking.side)![2]],
        )}
        <path class="new" d="M{from[0]} {from[1]}L{linking.to[0]} {linking.to[1]}" stroke-width={2 / zoom} />
      {/if}
    </g>
    {#each chosen as item (item.id)}
      {const [x, y] = $derived(screen([item.x, item.y]))}
      <rect class="chosen" x={x - 3} y={y - 3} width={item.w * zoom + 6} height={item.h * zoom + 6} rx="3" />
    {/each}
    {#if target}
      {const [x, y] = $derived(screen([target.x, target.y]))}
      <rect class="target" x={x - 4} y={y - 4} width={target.w * zoom + 8} height={target.h * zoom + 8} rx="6" />
    {/if}
    {#if guides.x !== undefined}<line class="guide" x1={screen([guides.x, 0])[0]} x2={screen([guides.x, 0])[0]} y1="0" y2={size.h} />{/if}
    {#if guides.y !== undefined}<line class="guide" y1={screen([0, guides.y])[1]} y2={screen([0, guides.y])[1]} x1="0" x2={size.w} />{/if}
    {#if action?.type === "marquee"}
      {const a = $derived(screen(action.from))}
      {const b = $derived(screen(action.to))}
      <rect class="marquee" x={Math.min(a[0], b[0])} y={Math.min(a[1], b[1])} width={Math.abs(a[0] - b[0])} height={Math.abs(a[1] - b[1])} />
    {/if}
  </svg>

  <div class="controls">
    {#if only && !editing && !action}
      {const item = $derived(only)}
      {#each handles.filter(([h]) => (!isList(item) || h === "e" || h === "w") && (item.kind !== "lifeline" || h === "s")) as [handle, fx, fy] (handle)}
        {const [x, y] = $derived(screen([item.x + item.w * fx, item.y + item.h * fy]))}
        <span
          class="handle"
          style:left="{x + (fx - 0.5) * 6}px"
          style:top="{y + (fy - 0.5) * 6}px"
          style:cursor="{cursors[handle]}-resize"
          onpointerdown={(e) => {
            e.stopPropagation();
            capture(e, { type: "resize", handle, item, from: toDrawing(e) });
          }}
          role="presentation"
        ></span>
      {/each}
    {/if}
    {#if starting}
      {const item = $derived(starting)}
      {#if item.kind === "lifeline"}
        {const [x, y] = $derived(screen([item.x + item.w / 2, item.y + Math.min(nextAt, item.h - 12)]))}
        <button
          class="dot"
          data-near={item.id}
          style:left="{x}px"
          style:top="{y}px"
          title="Arrastra hasta otro participante para enviar un mensaje"
          aria-label="Enviar un mensaje"
          onpointerdown={(e) => {
            e.stopPropagation();
            capture(e, { type: "link", from: item.id, side: "right", to: toDrawing(e), moved: false, key: "", at: Math.min(nextAt, item.h - 12) });
          }}
        ></button>
      {:else if item.kind !== "frame" || only === item}
        {#each dots as [side, fx, fy, where] (side)}
          {const [x, y] = $derived(screen([item.x + item.w * fx, item.y + item.h * fy]))}
          <button
            class="dot"
            data-near={item.id}
            style:left="{x + (fx - 0.5) * 40}px"
            style:top="{y + (fy - 0.5) * 40}px"
            title="Arrastra hasta otra forma para unirlas, o haz clic para añadir una {where}"
            aria-label="Unir o añadir {where}"
            onpointerdown={(e) => {
              e.stopPropagation();
              capture(e, { type: "link", from: item.id, side, to: toDrawing(e), moved: false, key: side });
            }}
          ></button>
        {/each}
      {/if}
    {/if}
    {#if onlyLink && !editing && !action}
      {const link = $derived(onlyLink)}
      {const { points } = $derived(paths.get(link.id)!)}
      {#each [["from", points[0]], ["to", points.at(-1)!]] as const as [end, point] (end)}
        {const [x, y] = $derived(screen(point))}
        <span
          class="handle round"
          title="Arrastra para unirla a otra forma"
          style:left="{x}px"
          style:top="{y}px"
          onpointerdown={(e) => {
            e.stopPropagation();
            capture(e, { type: "reconnect", id: link.id, end, to: toDrawing(e) });
          }}
          role="presentation"
        ></span>
      {/each}
    {/if}
  </div>

  {#if text}
    {#key text.id}
      <ItemEditor
        value={text}
        at={"kind" in text ? screen([text.x, text.y]) : screen(paths.get(text.id)!.middle)}
        {zoom}
        onchange={(values) =>
          onchange(
            "kind" in text
              ? { ...diagram, items: diagram.items.map((i) => (i.id === text.id ? fit({ ...i, ...values }) : i)) }
              : { ...diagram, links: diagram.links.map((l) => (l.id === text.id ? { ...l, ...values } : l)) },
            `text ${text.id}`,
          )}
        onclose={() => {
          editing = null;
          area?.focus({ preventScroll: true });
        }}
      />
    {/key}
  {/if}
</div>

<style>
  .area {
    position: relative;
    flex: 1;
    min-width: 0;
    /* Files have the colors of paper, in both themes. */
    color-scheme: light;
    background: #fff radial-gradient(circle, #dfe1e6 1px, transparent 1.2px) 0 0 / var(--dot) var(--dot);
    color: #1b1c1f;
    overflow: hidden;
    outline: none;
    touch-action: none;
    user-select: none;
  }
  .panning {
    cursor: grab;
  }
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .panning svg {
    pointer-events: none;
  }
  .controls {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .wide {
    fill: none;
    stroke: transparent;
  }
  .link:hover .wide {
    stroke: rgb(109 75 195 / 0.12);
  }
  .link.selected .wide {
    stroke: rgb(109 75 195 / 0.24);
  }
  .new {
    fill: none;
    stroke: #6d4bc3;
    stroke-dasharray: 5 4;
    pointer-events: none;
  }
  .chosen,
  .target,
  .marquee,
  .guide {
    fill: none;
    stroke: #6d4bc3;
    pointer-events: none;
  }
  .target {
    stroke-width: 3;
    stroke-opacity: 0.5;
  }
  .marquee {
    fill: rgb(109 75 195 / 0.08);
  }
  .guide {
    stroke: #e0457b;
  }
  .handle,
  .dot {
    position: absolute;
    translate: -50% -50%;
    pointer-events: auto;
  }
  .handle {
    width: 9px;
    height: 9px;
    border: 1.5px solid #6d4bc3;
    border-radius: 2px;
    background: #fff;
  }
  .round {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    cursor: crosshair;
  }
  .dot {
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    background: none;
    cursor: crosshair;
  }
  .dot::before {
    content: "";
    position: absolute;
    inset: 6px;
    border-radius: 50%;
    background: #6d4bc3;
    opacity: 0.45;
  }
  .dot:hover::before {
    inset: 3px;
    opacity: 1;
  }
</style>
