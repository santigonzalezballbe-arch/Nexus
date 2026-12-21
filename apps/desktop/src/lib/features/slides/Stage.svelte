<script lang="ts">
  import { tick, type Snippet } from "svelte";
  import { HEIGHT, isLine, WIDTH, type Element, type Slide, type ThemeId } from "./deck";
  import SlideView from "./SlideView.svelte";

  interface Props {
    slide: Slide;
    theme: ThemeId;
    selected: string[];
    editing: string | null;
    onchange: (elements: Element[]) => void;
    onedit: (id: string, text: string) => void;
    oncell: (id: string, row: number, col: number, text: string) => void;
    oncellfocus: (row: number, col: number) => void;
    oncontextmenu: (e: MouseEvent) => void;
    ondropfiles: (files: FileList, x: number, y: number) => void;
    /** Drawn over all the area around the slide. */
    children?: Snippet;
  }
  let {
    slide,
    theme,
    selected = $bindable(),
    editing = $bindable(),
    onchange,
    onedit,
    oncell,
    oncellfocus,
    oncontextmenu,
    ondropfiles,
    children,
  }: Props = $props();

  const MARGIN = 24;
  let area = $state({ width: 0, height: 0 });
  let frame: HTMLDivElement;
  const width = $derived(
    Math.max(240, Math.min(area.width - 2 * MARGIN, ((area.height - 2 * MARGIN) * WIDTH) / HEIGHT)),
  );
  const scale = $derived(width / WIDTH);

  /** Elements as they are while the mouse moves them. */
  let draft = $state.raw<Element[] | null>(null);
  let guides = $state.raw<{ x?: number; y?: number }>({});
  let marquee = $state.raw<{ x: number; y: number; w: number; h: number } | null>(null);
  const shown = $derived(draft ? { ...slide, elements: draft } : slide);
  const picked = $derived(shown.elements.filter((e) => selected.includes(e.id)));

  const corners = ["nw", "ne", "se", "sw"];
  function handles(e: Element) {
    if (e.type === "image") return corners;
    if (e.type === "box" && isLine(e)) return e.rising ? ["sw", "ne"] : ["nw", "se"];
    return [...corners, "n", "e", "s", "w"];
  }

  function point(e: { clientX: number; clientY: number }) {
    const rect = frame.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale };
  }

  /** Follows the mouse until the button is released. */
  function track(move: (dx: number, dy: number, e: PointerEvent) => void, from: PointerEvent, done: () => void) {
    const start = point(from);
    frame.setPointerCapture(from.pointerId);
    frame.onpointermove = (e) => {
      const { x, y } = point(e);
      move(x - start.x, y - start.y, e);
    };
    frame.onpointerup = frame.onpointercancel = () => {
      frame.onpointermove = frame.onpointerup = frame.onpointercancel = null;
      done();
    };
  }
  function commit() {
    if (draft) onchange(draft);
    draft = null;
    guides = {};
  }

  /** Distance to the closest line another edge or center can stick to. */
  function snap(edges: number[], lines: number[]): { by: number; at?: number } {
    let best: { by: number; at?: number } = { by: 6 / scale };
    for (const edge of edges) {
      for (const line of lines) if (Math.abs(line - edge) < Math.abs(best.by)) best = { by: line - edge, at: line };
    }
    return best.at === undefined ? { by: 0 } : best;
  }
  const edges = (from: number, size: number) => [from, from + size / 2, from + size];

  function startMove(e: PointerEvent) {
    const ids = selected;
    const moving = slide.elements.filter((m) => ids.includes(m.id));
    const still = slide.elements.filter((m) => !ids.includes(m.id));
    const left = Math.min(...moving.map((m) => m.x));
    const top = Math.min(...moving.map((m) => m.y));
    const w = Math.max(...moving.map((m) => m.x + m.w)) - left;
    const h = Math.max(...moving.map((m) => m.y + m.h)) - top;
    const xs = [...edges(0, WIDTH), ...still.flatMap((s) => edges(s.x, s.w))];
    const ys = [...edges(0, HEIGHT), ...still.flatMap((s) => edges(s.y, s.h))];
    track(
      (dx, dy, event) => {
        if (!draft && Math.hypot(dx, dy) * scale < 4) return;
        const free = event.altKey;
        const sx = free ? { by: 0 } : snap(edges(left + dx, w), xs);
        const sy = free ? { by: 0 } : snap(edges(top + dy, h), ys);
        guides = { x: sx.at, y: sy.at };
        draft = slide.elements.map((m) =>
          ids.includes(m.id) ? { ...m, x: Math.round(m.x + dx + sx.by), y: Math.round(m.y + dy + sy.by) } : m,
        );
      },
      e,
      commit,
    );
  }

  function startResize(e: PointerEvent, original: Element, handle: string) {
    e.stopPropagation();
    e.preventDefault();
    const line = isLine(original);
    const least = line ? 0 : 16;
    track(
      (dx, dy, event) => {
        let left = original.x + (handle.includes("w") ? dx : 0);
        let right = original.x + original.w + (handle.includes("e") ? dx : 0);
        let top = original.y + (handle.includes("n") ? dy : 0);
        let bottom = original.y + original.h + (handle.includes("s") ? dy : 0);
        let next = original;
        if (line && original.type === "box") {
          if (event.shiftKey) {
            // Straight lines only.
            if (Math.abs(right - left) > Math.abs(bottom - top)) handle.includes("n") ? (top = bottom) : (bottom = top);
            else handle.includes("w") ? (left = right) : (right = left);
          }
          // An end that crosses the other one turns the line around.
          const across = right < left;
          const over = bottom < top;
          if (across) [left, right] = [right, left];
          if (over) [top, bottom] = [bottom, top];
          next = {
            ...original,
            rising: across !== over ? !original.rising : original.rising,
            reverse: across ? !original.reverse : original.reverse,
          };
        } else {
          if (handle.includes("w")) left = Math.min(left, right - least);
          else right = Math.max(right, left + least);
          if (handle.includes("n")) top = Math.min(top, bottom - least);
          else bottom = Math.max(bottom, top + least);
          if (handle.length === 2 && (original.type === "image" || event.shiftKey)) {
            const ratio = Math.max((right - left) / original.w, (bottom - top) / original.h);
            if (handle.includes("w")) left = right - original.w * ratio;
            else right = left + original.w * ratio;
            if (handle.includes("n")) top = bottom - original.h * ratio;
            else bottom = top + original.h * ratio;
          }
        }
        const resized = {
          ...next,
          x: Math.round(left),
          y: Math.round(top),
          w: Math.round(right - left),
          h: Math.round(bottom - top),
        };
        draft = slide.elements.map((m) => (m.id === original.id ? resized : m));
      },
      e,
      commit,
    );
  }

  function startMarquee(e: PointerEvent) {
    const start = point(e);
    track(
      (dx, dy) => {
        const m = { x: Math.min(start.x, start.x + dx), y: Math.min(start.y, start.y + dy), w: Math.abs(dx), h: Math.abs(dy) };
        marquee = m;
        selected = slide.elements
          .filter((s) => s.x < m.x + m.w && s.x + s.w > m.x && s.y < m.y + m.h && s.y + s.h > m.y)
          .map((s) => s.id);
      },
      e,
      () => (marquee = null),
    );
  }

  /** Element under the last press. Later mouse events go to the frame, which captures the pointer. */
  let pressed: string | undefined;

  function onpointerdown(e: PointerEvent) {
    if (e.button !== 0) return;
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-id]")?.dataset.id;
    pressed = id;
    if (id && id === editing) return;
    // Takes the focus away from the notes and from the text being edited.
    (document.activeElement as HTMLElement | null)?.blur();
    e.preventDefault();
    editing = null;
    if (!id) {
      selected = [];
      return startMarquee(e);
    }
    if (e.shiftKey) {
      selected = selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id];
      return;
    }
    if (!selected.includes(id)) selected = [id];
    startMove(e);
  }

  function ondblclick(e: MouseEvent) {
    const element = slide.elements.find((s) => s.id === pressed);
    if (!element || element.type === "image" || isLine(element) || editing === element.id) return;
    selected = [element.id];
    editing = element.id;
    if (element.type !== "table") return;
    tick().then(() => document.elementFromPoint(e.clientX, e.clientY)?.querySelector<HTMLElement>(".input")?.focus());
  }

  function onmenu(e: MouseEvent) {
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-id]")?.dataset.id;
    // While typing, the menu of the system has the dictionary.
    if (id && id === editing) return;
    e.preventDefault();
    if (!id) selected = [];
    else if (!selected.includes(id)) selected = [id];
    oncontextmenu(e);
  }
</script>

<div class="area" bind:clientWidth={area.width} bind:clientHeight={area.height}>
  <div
    class="frame"
    role="group"
    aria-label="Diapositiva"
    bind:this={frame}
    {onpointerdown}
    {ondblclick}
    oncontextmenu={onmenu}
    ondragover={(e) => e.preventDefault()}
    ondrop={(e) => {
      e.preventDefault();
      const { x, y } = point(e);
      if (e.dataTransfer?.files.length) ondropfiles(e.dataTransfer.files, x, y);
    }}
  >
    <SlideView
      slide={shown}
      {theme}
      {width}
      {editing}
      placeholders
      onedit={(text) => editing && onedit(editing, text)}
      oncell={(row, col, text) => editing && oncell(editing, row, col, text)}
      {oncellfocus}
    />
    {#each picked as e (e.id)}
      <div
        class={["selection", { line: isLine(e) }]}
        style:left="{e.x * scale}px"
        style:top="{e.y * scale}px"
        style:width="{e.w * scale}px"
        style:height="{e.h * scale}px"
      >
        {#if picked.length === 1 && editing !== e.id}
          {#each handles(e) as handle (handle)}
            <div class="handle {handle}" role="presentation" onpointerdown={(event) => startResize(event, e, handle)}></div>
          {/each}
        {/if}
      </div>
    {/each}
    {#if guides.x !== undefined}<div class="guide" style:left="{guides.x * scale}px" style:height="100%"></div>{/if}
    {#if guides.y !== undefined}<div class="guide" style:top="{guides.y * scale}px" style:width="100%"></div>{/if}
    {#if marquee}
      <div
        class="marquee"
        style:left="{marquee.x * scale}px"
        style:top="{marquee.y * scale}px"
        style:width="{marquee.w * scale}px"
        style:height="{marquee.h * scale}px"
      ></div>
    {/if}
  </div>
  {@render children?.()}
</div>

<style>
  .area {
    position: relative;
    display: grid;
    flex: 1;
    place-items: center;
    min-height: 0;
    overflow: hidden;
    background: var(--bg-sidebar);
  }
  .frame {
    position: relative;
    box-shadow: 0 0 0 1px var(--border), 0 4px 18px light-dark(#1b1c1f14, #00000050);
    touch-action: none;
  }
  .selection,
  .guide,
  .marquee {
    position: absolute;
    pointer-events: none;
  }
  .selection {
    outline: 1.5px solid var(--focus);
  }
  .selection.line {
    outline: none;
  }
  .guide {
    border: 0 dashed var(--app-slides);
    border-width: 1px 0 0 1px;
  }
  .marquee {
    border: 1px solid var(--focus);
    background: color-mix(in srgb, var(--focus) 12%, transparent);
  }
  .handle {
    position: absolute;
    width: 10px;
    height: 10px;
    margin: -5px;
    border: 1.5px solid var(--focus);
    border-radius: 50%;
    background: #fff;
    pointer-events: auto;
  }
  .nw,
  .n,
  .ne {
    top: 0;
  }
  .e,
  .w {
    top: 50%;
  }
  .sw,
  .s,
  .se {
    top: 100%;
  }
  .nw,
  .w,
  .sw {
    left: 0;
  }
  .n,
  .s {
    left: 50%;
  }
  .ne,
  .e,
  .se {
    left: 100%;
  }
  .nw,
  .se {
    cursor: nwse-resize;
  }
  .ne,
  .sw {
    cursor: nesw-resize;
  }
  .n,
  .s {
    cursor: ns-resize;
  }
  .e,
  .w {
    cursor: ew-resize;
  }
</style>
