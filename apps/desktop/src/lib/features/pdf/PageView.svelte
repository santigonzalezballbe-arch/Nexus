<script lang="ts" module>
  import type { Mark, Point } from "./model";

  export type Tool = "select" | "highlight" | "underline" | "strike" | "ink" | "text" | "image";
  export interface Match {
    /** Place of the text in the whole text of the page. */
    start: number;
    end: number;
  }
</script>

<script lang="ts">
  import { untrack } from "svelte";
  import { apply, between, boundsOf, FONT, fromFile, inkPath, LINE, moved, newId, noteSize, sizeOf, turnOf, type ImageMark, type Page } from "./model";
  import { AnnotationMode, TextLayer, type PdfDocument } from "./pdfjs";
  import { writable } from "./write";

  interface Props {
    page: Page;
    doc: PdfDocument | undefined;
    /** Pixels for each point of the page. */
    scale: number;
    marks: Mark[];
    /** Without these, it is only a picture of the page. */
    tool?: Tool;
    color?: string;
    width?: number;
    size?: number;
    selected?: string | null;
    editing?: string | null;
    matches?: Match[];
    /** The match that the user is on. */
    current?: Match | null;
    onchange?: (marks: Mark[], key?: string) => void;
    onplace?: (at: Point) => void;
    onlink?: (link: { url?: string; dest?: unknown }) => void;
    onselect?: (id: string | null) => void;
    onedit?: (id: string | null) => void;
  }
  let {
    page, doc, scale, marks, tool, color = "#1b1c1f", width = 2, size = 14, selected = null, editing = null, matches = [], current = null,
    onchange, onplace, onlink, onselect, onedit,
  }: Props = $props();

  const turn = $derived(turnOf(page));
  const view = $derived(sizeOf(page));
  let root = $state<HTMLElement>();
  let near = $state(false);
  let canvas = $state<HTMLCanvasElement>();
  let picture = $state.raw<HTMLCanvasElement | null>(null);
  let layer = $state<HTMLElement>();
  let links = $state.raw<{ x: number; y: number; w: number; h: number; url?: string; dest?: unknown }[]>([]);
  /** Counts the times that the text was laid out, because what is found is measured on it. */
  let laid = $state(0);
  let texts: TextLayer | null = null;

  const watch = (node: HTMLElement) => {
    // Pages far from the view do not use memory.
    const observer = new IntersectionObserver(([e]) => (near = e.isIntersecting), { rootMargin: tool ? "900px" : "300px" });
    observer.observe(node);
    return () => observer.disconnect();
  };

  // The picture of the page. While a new one is made, the old one is shown with the new size.
  $effect(() => {
    if (!near || !doc) return;
    const [index, rotation, zoom] = [page.index, turn, scale];
    let task: { cancel: () => void } | undefined;
    let gone = false;
    (async () => {
      const source = await doc.getPage(index + 1);
      if (gone) return;
      const { w, h } = untrack(() => view);
      // Bigger canvases fail in some systems.
      const pixels = Math.min(zoom * Math.max(1, devicePixelRatio), Math.sqrt(16e6 / (w * h)));
      const viewport = source.getViewport({ scale: pixels, rotation });
      const drawn = Object.assign(document.createElement("canvas"), { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
      const render = source.render({ canvas: drawn, viewport, annotationMode: AnnotationMode.ENABLE });
      task = render;
      await render.promise;
      if (!gone) picture = drawn;
    })().catch((e) => e?.name !== "RenderingCancelledException" && console.error(e));
    return () => {
      gone = true;
      task?.cancel();
    };
  });
  $effect(() => {
    if (!near) picture = null;
  });
  // Highlights go into the picture, so that the letters are seen through them. Styles that mix colors do not work over a canvas in every system.
  $effect(() => {
    if (!canvas) return;
    canvas.width = picture?.width ?? 0;
    canvas.height = picture?.height ?? 0;
    canvas.toggleAttribute("data-ready", !!picture || !doc);
    if (!picture) return;
    const context = canvas.getContext("2d")!;
    const zoom = picture.width / view.w;
    context.drawImage(picture, 0, 0);
    context.globalCompositeOperation = "multiply";
    context.setTransform(zoom, 0, 0, zoom, 0, 0);
    for (const r of found) {
      context.fillStyle = r.current ? "#ff9a3d" : "#ffd84d";
      context.fillRect(r.x, r.y, r.w, r.h);
    }
    for (const mark of marks) {
      if (mark.type !== "highlight") continue;
      const [a, b, c, d, e, f] = between(page, mark.turn, turn);
      context.setTransform(a * zoom, b * zoom, c * zoom, d * zoom, e * zoom, f * zoom);
      context.fillStyle = mark.color;
      for (const r of mark.rects) context.fillRect(r.x, r.y, r.w, r.h);
    }
  });

  // The text, on top and transparent, to select it.
  $effect(() => {
    if (!near || !tool || !layer || !doc) return;
    const container = layer;
    const [index, rotation] = [page.index, turn];
    let gone = false;
    (async () => {
      const source = await doc.getPage(index + 1);
      const [content, notes] = await Promise.all([source.getTextContent(), source.getAnnotations()]);
      if (gone) return;
      const viewport = source.getViewport({ scale: 1, rotation });
      container.replaceChildren();
      texts = new TextLayer({ textContentSource: content, container, viewport });
      await texts.render();
      if (gone) return;
      laid++;
      links = notes
        .filter((n) => n.subtype === "Link" && (n.url || n.dest))
        .map((n) => {
          const place = fromFile(page, rotation);
          const [ax, ay] = apply(place, [n.rect[0], n.rect[1]]);
          const [bx, by] = apply(place, [n.rect[2], n.rect[3]]);
          return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay), url: n.url, dest: n.dest };
        });
    })().catch(console.error);
    return () => {
      gone = true;
      texts?.cancel();
      texts = null;
      container.replaceChildren();
      links = [];
    };
  });

  /** Rectangles of the text that was found, in points of the page. */
  const found = $derived.by(() => {
    if (!laid || !matches.length || !texts || !root) return [];
    const box = root.getBoundingClientRect();
    const divs = texts.textDivs;
    const strings = texts.textContentItemsStr;
    const starts: number[] = [];
    let at = 0;
    for (const s of strings) {
      starts.push(at);
      at += s.length;
    }
    return matches.flatMap((match) => {
      const rects: { x: number; y: number; w: number; h: number; current: boolean }[] = [];
      for (const [i, div] of divs.entries()) {
        const [from, to] = [Math.max(match.start, starts[i]) - starts[i], Math.min(match.end, starts[i] + strings[i].length) - starts[i]];
        const text = div.firstChild;
        if (from >= to || !(text instanceof Text)) continue;
        const range = document.createRange();
        range.setStart(text, Math.min(from, text.length));
        range.setEnd(text, Math.min(to, text.length));
        const r = range.getBoundingClientRect();
        rects.push({ x: (r.x - box.x) / scale, y: (r.y - box.y) / scale, w: r.width / scale, h: r.height / scale, current: match === current });
      }
      return rects;
    });
  });

  const point = (e: PointerEvent): Point => {
    const box = root!.getBoundingClientRect();
    return [(e.clientX - box.x) / scale, (e.clientY - box.y) / scale];
  };

  type Action =
    | { type: "ink"; points: Point[] }
    | { type: "move"; mark: Mark; from: Point; to: Point }
    | { type: "resize"; mark: ImageMark; from: Point; to: Point };
  let action = $state.raw<Action | null>(null);

  function start(e: PointerEvent) {
    if (e.button || !tool || !onchange || editing) return;
    const p = point(e);
    const id = (e.target as Element).closest<SVGElement>("[data-mark]")?.dataset.mark;
    if (tool === "ink") {
      action = { type: "ink", points: [p] };
    } else if (tool === "text" && !id) {
      const mark: Mark = { id: newId(), type: "text", turn, x: p[0], y: p[1] - (size * LINE) / 2, text: "", size, color };
      onchange([...marks, mark], `text ${mark.id}`);
      onselect?.(mark.id);
      onedit?.(mark.id);
      e.preventDefault();
      return;
    } else if (tool === "image") {
      onplace?.(p);
      return;
    } else if (id) {
      const mark = marks.find((m) => m.id === id)!;
      onselect?.(id);
      const corner = (e.target as Element).closest("[data-corner]");
      if ("rects" in mark) return;
      action = corner && mark.type === "image" ? { type: "resize", mark, from: p, to: p } : { type: "move", mark, from: p, to: p };
      e.preventDefault();
    } else {
      onselect?.(null);
      return;
    }
    root!.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!action) return;
    if (action.type === "ink") action = { ...action, points: [...action.points, ...(e.getCoalescedEvents?.() ?? [e]).map(point)] };
    else action = { ...action, to: point(e) };
  }
  function end() {
    if (!action) return;
    const done = action;
    action = null;
    if (done.type === "ink") onchange?.([...marks, { id: newId(), type: "ink", turn, points: thin(done.points), color, width }]);
    else if (Math.hypot(done.to[0] - done.from[0], done.to[1] - done.from[1]) * scale > 3) {
      const next = shown(done.mark, done);
      onchange?.(marks.map((m) => (m.id === next.id ? next : m)));
    }
  }
  /** Leaves out the points that do not change the line. */
  const thin = (points: Point[]) =>
    points.reduce<Point[]>((kept, p, i) => {
      const last = kept.at(-1);
      if (!last || i === points.length - 1 || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1.2) kept.push(p.map((v) => Math.round(v * 100) / 100) as Point);
      return kept;
    }, []);
  /** A mark with the movement that is being made. */
  function shown(mark: Mark, a: Action | null): Mark {
    if (!a || a.type === "ink" || a.mark.id !== mark.id) return mark;
    // The movement is seen with the turn of now, and the mark has its own.
    const m = between(page, turn, mark.turn);
    const [from, to] = [apply(m, a.from), apply(m, a.to)];
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    if (a.type === "move") return moved(mark, dx, dy);
    const w = Math.max(16, a.mark.w + dx);
    return { ...a.mark, w, h: (a.mark.h * w) / a.mark.w };
  }

  const note = $derived(editing ? marks.find((m) => m.id === editing && m.type === "text") : undefined);
  /** A change of place as CSS writes it. */
  const css = (mark: Mark) => {
    const [a, b, c, d, e, f] = between(page, mark.turn, turn);
    return `matrix(${a}, ${b}, ${c}, ${d}, ${e * scale}, ${f * scale})`;
  };
  async function type(e: Event & { currentTarget: HTMLTextAreaElement }) {
    const field = e.currentTarget;
    const at = field.selectionStart;
    const text = await writable(field.value);
    if (text !== field.value) {
      const lost = field.value.length - text.length;
      field.value = text;
      field.setSelectionRange(at - lost, at - lost);
    }
    if (note) onchange?.(marks.map((m) => (m.id === note.id ? { ...note, text } : m)), `text ${note.id}`);
  }
  function finish() {
    // A note without text cannot be seen, or selected to delete it.
    if (note?.type === "text" && !note.text.trim()) onchange?.(marks.filter((m) => m.id !== note.id), `text ${note.id}`);
    onedit?.(null);
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class={["page", tool && `tool-${tool}`]}
  bind:this={root}
  {@attach watch}
  style:width="{view.w * scale}px"
  style:height="{view.h * scale}px"
  style:--total-scale-factor={scale}
  onpointerdown={start}
  onpointermove={move}
  onpointerup={end}
  onpointercancel={() => (action = null)}
  ondblclick={(e) => {
    const id = (document.elementFromPoint(e.clientX, e.clientY) as Element | null)?.closest<SVGElement>("[data-mark]")?.dataset.mark;
    if (id && marks.find((m) => m.id === id)?.type === "text") onedit?.(id);
  }}
>
  <canvas bind:this={canvas}></canvas>
  {#if tool}
    <div class="textLayer" bind:this={layer}></div>
  {/if}
  <svg viewBox="0 0 {view.w} {view.h}">
    <!-- Only to know where they are: the picture has the color. -->
    {#each found as r, i (i)}<rect class={["found", r.current && "current"]} x={r.x} y={r.y} width={r.w} height={r.h} fill="transparent" />{/each}
    {#each marks as saved (saved.id)}
      {const mark = $derived(shown(saved, action))}
      <g data-mark={mark.id} transform="matrix({between(page, mark.turn, turn).join(' ')})">
        {#if mark.type === "highlight"}
          {#each mark.rects as r, i (i)}<rect x={r.x} y={r.y} width={r.w} height={r.h} fill="transparent" />{/each}
        {:else if mark.type === "underline" || mark.type === "strike"}
          {#each mark.rects as r, i (i)}
            {const y = $derived(r.y + r.h * (mark.type === "underline" ? 0.95 : 0.55))}
            <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="transparent" />
            <path d="M{r.x} {y}h{r.w}" stroke={mark.color} stroke-width={Math.max(0.7, mark.rects[0].h * 0.07)} />
          {/each}
        {:else if mark.type === "ink"}
          <path class="wide" d={inkPath(mark.points)} stroke-width={mark.width + 8} />
          <path class="ink" d={inkPath(mark.points)} stroke={mark.color} stroke-width={mark.width} />
        {:else if mark.type === "image"}
          <image href={mark.src} x={mark.x} y={mark.y} width={mark.w} height={mark.h} preserveAspectRatio="none" />
        {:else if mark.type === "text" && mark.id !== editing}
          {const box = $derived(noteSize(mark))}
          <rect x={mark.x} y={mark.y} width={box.w} height={box.h} fill="transparent" />
          {#each mark.text.split("\n") as line, i (i)}
            <text x={mark.x} y={mark.y + (i * LINE + LINE / 2 + 0.36) * mark.size} font-size={mark.size} fill={mark.color} font-family={FONT}>{line}</text>
          {/each}
        {/if}
        {#if mark.id === selected && mark.id !== editing}
          {const b = $derived(boundsOf(mark))}
          <rect class="chosen" x={b.x - 3} y={b.y - 3} width={b.w + 6} height={b.h + 6} />
          {#if mark.type === "image"}<circle data-corner class="corner" cx={b.x + b.w + 3} cy={b.y + b.h + 3} r={6 / scale} />{/if}
        {/if}
      </g>
    {/each}
    {#if action?.type === "ink"}<path class="ink" d={inkPath(action.points)} stroke={color} stroke-width={width} />{/if}
  </svg>
  {#if tool === "select"}
    {#each links as link, i (i)}
      <button
        class="link"
        title={link.url ?? "Ir a esa página"}
        aria-label={link.url ?? "Ir a esa página"}
        style:left="{link.x * scale}px"
        style:top="{link.y * scale}px"
        style:width="{link.w * scale}px"
        style:height="{link.h * scale}px"
        onclick={() => onlink?.(link)}
      ></button>
    {/each}
  {/if}
  {#if note?.type === "text"}
    {const box = $derived(noteSize(note))}
    <textarea
      aria-label="Texto"
      placeholder="Escribe"
      value={note.text}
      style:transform="{css(note)} translate({note.x * scale}px, {note.y * scale}px)"
      style:width="{Math.max(box.w + note.size, note.size * 5) * scale}px"
      style:height="{box.h * scale}px"
      style:font="{note.size * scale}px/{LINE} {FONT}"
      style:color={note.color}
      {@attach (node) => {
        node.focus({ preventScroll: true });
        node.setSelectionRange(node.value.length, node.value.length);
      }}
      oninput={type}
      onpointerdown={(e) => e.stopPropagation()}
      onblur={() => document.hasFocus() && finish()}
      onkeydown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") finish();
      }}
    ></textarea>
  {/if}
</div>

<style>
  .page {
    --scale-round-x: 1px;
    --scale-round-y: 1px;
    position: relative;
    flex: none;
    /* Files have the colors of paper, in both themes. */
    color-scheme: only light;
    background: #fff;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.08), 0 2px 8px rgb(0 0 0 / 0.08);
  }
  canvas,
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  svg {
    pointer-events: none;
    overflow: visible;
  }
  .tool-select [data-mark],
  .tool-text [data-mark] {
    pointer-events: auto;
    cursor: move;
  }
  .tool-ink,
  .tool-image {
    cursor: crosshair;
    touch-action: none;
  }
  .tool-text {
    cursor: text;
  }
  .ink,
  .wide {
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .wide {
    stroke: transparent;
  }
  text {
    white-space: pre;
  }
  .chosen {
    fill: none;
    stroke: #2a5fd0;
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
    pointer-events: none;
  }
  .corner {
    fill: #fff;
    stroke: #2a5fd0;
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
    cursor: nwse-resize;
  }
  .link {
    position: absolute;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }
  .link:hover {
    background: rgb(42 95 208 / 0.12);
  }
  textarea {
    position: absolute;
    top: 0;
    left: 0;
    padding: 0;
    border: 0;
    outline: 1.5px solid #2a5fd0;
    outline-offset: 3px;
    background: none;
    white-space: pre;
    overflow: hidden;
    resize: none;
    transform-origin: 0 0;
  }

  /* What the text needs to be exactly over the letters of the picture, from the styles of pdf.js. */
  .textLayer {
    position: absolute;
    inset: 0;
    line-height: 1;
    text-align: initial;
    letter-spacing: normal;
    word-spacing: normal;
    text-size-adjust: none;
    transform-origin: 0 0;
    overflow: clip;
    --min-font-size: 1;
    --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size));
    --min-font-size-inv: calc(1 / var(--min-font-size));
  }
  .textLayer:global([data-main-rotation="90"]) {
    transform: rotate(90deg) translateY(-100%);
  }
  .textLayer:global([data-main-rotation="180"]) {
    transform: rotate(180deg) translate(-100%, -100%);
  }
  .textLayer:global([data-main-rotation="270"]) {
    transform: rotate(270deg) translateX(-100%);
  }
  .tool-ink .textLayer,
  .tool-text .textLayer,
  .tool-image .textLayer {
    pointer-events: none;
    user-select: none;
  }
  .textLayer :global(:is(span, br)) {
    position: absolute;
    color: transparent;
    white-space: pre;
    cursor: text;
    transform-origin: 0% 0%;
    user-select: text;
  }
  .textLayer :global(> :not(.markedContent)),
  .textLayer :global(.markedContent span:not(.markedContent)) {
    --font-height: 0;
    --scale-x: 1;
    --rotate: 0deg;
    font-size: calc(var(--text-scale-factor) * var(--font-height));
    transform: rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv));
  }
  .textLayer :global(.markedContent) {
    display: contents;
  }
  .textLayer :global(::selection) {
    background: rgb(42 95 208 / 0.28);
    color: transparent;
  }
</style>
