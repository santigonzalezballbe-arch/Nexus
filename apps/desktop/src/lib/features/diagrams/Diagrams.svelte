<script lang="ts" module>
  import type { Diagram, Item } from "./diagram";

  /** Copied shapes, kept to paste them into other diagrams too. */
  let copied: Pick<Diagram, "items" | "links"> = { items: [], links: [] };
</script>

<script lang="ts">
  import AlignCenterHorizontal from "@lucide/svelte/icons/align-center-horizontal";
  import AlignCenterVertical from "@lucide/svelte/icons/align-center-vertical";
  import Copy from "@lucide/svelte/icons/copy";
  import Download from "@lucide/svelte/icons/download";
  import LayoutDashboard from "@lucide/svelte/icons/layout-dashboard";
  import Maximize from "@lucide/svelte/icons/maximize";
  import Minus from "@lucide/svelte/icons/minus";
  import Plus from "@lucide/svelte/icons/plus";
  import Redo2 from "@lucide/svelte/icons/redo-2";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import ContextMenu, { type ContextItem, type ContextMenuState } from "$lib/design-system/ContextMenu.svelte";
  import Menu from "$lib/design-system/Menu.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import EditorFrame from "$lib/documents/EditorFrame.svelte";
  import type { DocumentSession } from "$lib/documents/session.svelte";
  import { exportFile } from "$lib/ipc";
  import { openItem } from "$lib/open";
  import { isTyping } from "$lib/shell/shell.svelte";
  import { arrange, type Order } from "./arrange";
  import Canvas from "./Canvas.svelte";
  import { bounds, copyOf, inside, newItem, parse, serialize, shapes, without } from "./diagram";
  import { drawItem } from "./draw";
  import { pdfFile, pngFile, svgFile } from "./export";
  import Inspector from "./Inspector.svelte";

  let { session }: { session: DocumentSession } = $props();

  // Diagrams are never modified in place, so undo only keeps references to the old ones.
  // svelte-ignore state_referenced_locally
  let diagram = $state.raw(parse(session.content));
  let past = $state.raw<Diagram[]>([]);
  let future = $state.raw<Diagram[]>([]);
  let selected = $state.raw<string[]>([]);
  let editing = $state<string | null>(null);
  let zoom = $state(1);
  let canvas = $state<Canvas>();
  let menu = $state.raw<ContextMenuState | null>(null);

  // svelte-ignore state_referenced_locally
  session.serialize = () => serialize(diagram);

  let group = { key: "", at: 0 };
  /** Changes with the same key in a row, such as typing, are undone together. */
  function change(next: Diagram, key = "") {
    const now = Date.now();
    if (!key || key !== group.key || now - group.at > 1500) past = [...past.slice(-199), diagram];
    group = { key, at: now };
    future = [];
    diagram = next;
    session.changed();
  }
  function travel(from: Diagram[], back: boolean) {
    const target = from.at(-1);
    if (!target) return;
    if (back) [past, future] = [past.slice(0, -1), [...future, diagram]];
    else [past, future] = [[...past, diagram], future.slice(0, -1)];
    group = { key: "", at: 0 };
    editing = null;
    diagram = target;
    const ids = new Set([...target.items, ...target.links].map((e) => e.id));
    selected = selected.filter((id) => ids.has(id));
    session.changed();
  }
  const undo = () => travel(past, true);
  const redo = () => travel(future, false);

  const picked = $derived(diagram.items.filter((i) => selected.includes(i.id)));

  // ---- Adding shapes

  type Shape = (typeof shapes)[number]["shapes"][number];
  /** The shape that is being dragged from the list, on the screen. */
  let carried = $state.raw<{ shape: Shape; x: number; y: number; from: [number, number] } | null>(null);
  function add(shape: Shape, [x, y]: [number, number]) {
    let item = newItem(shape, x, y);
    // One below another would look like nothing happened.
    while (diagram.items.some((i) => i.x === item.x && i.y === item.y)) item = { ...item, x: item.x + 20, y: item.y + 20 };
    change({ ...diagram, items: [...diagram.items, item] });
    selected = [item.id];
    editing = item.id;
  }
  function drop(e: PointerEvent) {
    if (!carried) return;
    const { shape, from } = carried;
    carried = null;
    const point = canvas!.under(e);
    if (point) add(shape, point);
    else if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 5) add(shape, canvas!.middle());
  }
  const icon = (shape: Shape) => {
    if (shape.kind === "text") return `<svg viewBox="0 0 60 30"><text x="30" y="22" font-size="20" text-anchor="middle" fill="#1b1c1f">Aa</text></svg>`;
    const item = { ...newItem(shape, 0, 0), x: 0, y: 0 };
    const room = shape.kind === "actor" ? 4 : 3;
    return `<svg viewBox="${-room} ${-room} ${item.w + 2 * room} ${(shape.kind === "lifeline" ? 120 : item.h) + 2 * room}">${drawItem(item, true)}</svg>`;
  };
  const list = shapes.map((g) => ({ ...g, shapes: g.shapes.map((shape) => ({ shape, svg: icon(shape) })) }));

  // ---- Changing what is selected

  function remove() {
    change(without(diagram, selected));
    selected = [];
    editing = null;
  }
  function copy() {
    const items = new Set(picked);
    for (const frame of picked.filter((i) => i.kind === "frame")) for (const i of inside(diagram, frame)) items.add(i);
    copied = { items: [...items], links: diagram.links };
  }
  function insert(by: number) {
    if (!copied.items.length) return;
    const { items, links } = copyOf(copied, by);
    change({ ...diagram, items: [...diagram.items, ...items], links: [...diagram.links, ...links] });
    selected = items.map((i) => i.id);
  }
  function duplicate() {
    const before = copied;
    copy();
    insert(20);
    copied = before;
  }
  function paste() {
    insert(20);
    // The next one goes further.
    copied = { ...copied, items: copied.items.map((i) => ({ ...i, x: i.x + 20, y: i.y + 20 })) };
  }
  const patch = (values: (item: Item) => Partial<Item>, key?: string) =>
    change({ ...diagram, items: diagram.items.map((i) => (selected.includes(i.id) ? { ...i, ...values(i) } : i)) }, key);
  function nudge(x: number, y: number) {
    const moving = new Set(picked);
    for (const frame of picked.filter((i) => i.kind === "frame")) for (const i of inside(diagram, frame)) moving.add(i);
    change({ ...diagram, items: diagram.items.map((i) => (moving.has(i) ? { ...i, x: i.x + x, y: i.y + y } : i)) }, "nudge");
  }
  function reorder(front: boolean) {
    const rest = diagram.items.filter((i) => !selected.includes(i.id));
    change({ ...diagram, items: front ? [...rest, ...picked] : [...picked, ...rest] });
  }
  /** Lines up the selected shapes by their middle, or leaves the same space between them. */
  function line(axis: "x" | "y") {
    const box = bounds(picked);
    patch((i) => (axis === "x" ? { x: Math.round(box.x + (box.w - i.w) / 2) } : { y: Math.round(box.y + (box.h - i.h) / 2) }));
  }
  function spread(axis: "x" | "y") {
    const side = axis === "x" ? "w" : "h";
    const sorted = picked.toSorted((a, b) => a[axis] - b[axis]);
    const box = bounds(picked);
    const gap = (box[side] - sorted.reduce((sum, i) => sum + i[side], 0)) / (sorted.length - 1);
    let at = box[axis];
    const places = new Map(sorted.map((i) => [i.id, ((place) => ((at += i[side] + gap), Math.round(place)))(at)]));
    patch((i) => ({ [axis]: places.get(i.id)! }));
  }
  function order(how: Order) {
    change(arrange(diagram, how));
    requestAnimationFrame(() => canvas?.fitAll());
  }

  function oncontextmenu(e: MouseEvent) {
    e.preventDefault();
    const items: ContextItem[] = selected.length
      ? [
          { label: "Escribir", keys: "Intro", disabled: selected.length > 1, onselect: () => (editing = selected[0]) },
          "-",
          { label: "Cortar", keys: "Ctrl+X", disabled: !picked.length, onselect: () => (copy(), remove()) },
          { label: "Copiar", keys: "Ctrl+C", disabled: !picked.length, onselect: copy },
          { label: "Pegar", keys: "Ctrl+V", disabled: !copied.items.length, onselect: paste },
          { label: "Duplicar", keys: "Ctrl+D", disabled: !picked.length, onselect: duplicate },
          "-",
          { label: "Traer al frente", keys: "Ctrl+Mayús+Arriba", disabled: !picked.length, onselect: () => reorder(true) },
          { label: "Enviar al fondo", keys: "Ctrl+Mayús+Abajo", disabled: !picked.length, onselect: () => reorder(false) },
          "-",
          { label: "Eliminar", keys: "Supr", onselect: remove },
        ]
      : [
          { label: "Pegar", keys: "Ctrl+V", disabled: !copied.items.length, onselect: paste },
          { label: "Seleccionar todo", keys: "Ctrl+A", onselect: () => (selected = diagram.items.map((i) => i.id)) },
          { label: "Ver todo", keys: "Ctrl+0", onselect: () => canvas?.fitAll() },
        ];
    menu = { x: e.clientX, y: e.clientY, items };
  }

  // ---- Files

  const title = $derived(session.item.name.replace(/\.nxdiagram$/, ""));
  async function save(extension: string, content: () => Promise<Uint8Array>) {
    try {
      const saved = await exportFile(`${title}.${extension}`, await content());
      if (saved) toast(`«${saved.name}» exportado`, { label: "Abrir", run: () => openItem(saved).catch(toastError) });
    } catch (e) {
      toastError(e);
    }
  }

  function onkeydown(e: KeyboardEvent) {
    if (editing || isTyping(e.target) || (e.target as HTMLElement).closest?.("dialog, [popover], select")) return;
    const mod = e.ctrlKey || e.metaKey;
    const any = selected.length > 0;
    const shape = picked.length > 0;
    const by = e.shiftKey ? 1 : 10;
    const actions: Record<string, (() => void) | false | undefined> = mod
      ? {
          z: e.shiftKey ? redo : undo,
          y: redo,
          a: () => (selected = diagram.items.map((i) => i.id)),
          c: shape && copy,
          x: shape && (() => (copy(), remove())),
          v: paste,
          d: shape && duplicate,
          arrowup: e.shiftKey && shape && (() => reorder(true)),
          arrowdown: e.shiftKey && shape && (() => reorder(false)),
          "+": () => canvas?.zoomTo(zoom * 1.2),
          "=": () => canvas?.zoomTo(zoom * 1.2),
          "-": () => canvas?.zoomTo(zoom / 1.2),
          "0": () => canvas?.fitAll(),
        }
      : {
          delete: any && remove,
          backspace: any && remove,
          escape: any && (() => (selected = [])),
          enter: selected.length === 1 && !(e.target as HTMLElement).closest?.("button, a") && (() => (editing = selected[0])),
          f2: selected.length === 1 && (() => (editing = selected[0])),
          arrowleft: shape && (() => nudge(-by, 0)),
          arrowright: shape && (() => nudge(by, 0)),
          arrowup: shape && (() => nudge(0, -by)),
          arrowdown: shape && (() => nudge(0, by)),
        };
    const action = actions[e.key.toLowerCase()];
    if (!action || e.altKey) return;
    e.preventDefault();
    action();
  }
</script>

<svelte:window
  {onkeydown}
  onpointermove={(e) => carried && (carried = { ...carried, x: e.clientX, y: e.clientY })}
  onpointerup={drop}
  onpointercancel={() => (carried = null)}
/>

<EditorFrame {session} home="/diagrams">
  {#snippet actions()}
    <Menu
      label="Exportar"
      variant="secondary"
      items={[
        { label: "Imagen (PNG)", onselect: () => save("png", () => pngFile(diagram)), disabled: !diagram.items.length },
        { label: "Imagen sin fondo (PNG)", onselect: () => save("png", () => pngFile(diagram, null)), disabled: !diagram.items.length },
        { label: "PDF", onselect: () => save("pdf", () => pdfFile(diagram, title)), disabled: !diagram.items.length },
        { label: "Dibujo ampliable (SVG)", onselect: () => save("svg", () => svgFile(diagram)), disabled: !diagram.items.length },
      ]}
    >
      {#snippet trigger()}<Download size={15} />Exportar{/snippet}
    </Menu>
  {/snippet}

  <div class="toolbar" role="toolbar" aria-label="Herramientas">
    <ToolButton label="Deshacer (Ctrl+Z)" icon={Undo2} disabled={!past.length} onclick={undo} />
    <ToolButton label="Rehacer (Ctrl+Y)" icon={Redo2} disabled={!future.length} onclick={redo} />
    <i></i>
    <Menu
      label="Ordenar solo"
      items={[
        { label: "De arriba abajo", onselect: () => order("down"), disabled: diagram.items.length < 2 },
        { label: "De izquierda a derecha", onselect: () => order("right"), disabled: diagram.items.length < 2 },
        { label: "Alrededor del centro, como un mapa mental", onselect: () => order("around"), disabled: diagram.items.length < 2 },
      ]}
    >
      {#snippet trigger()}<LayoutDashboard size={16} />Ordenar{/snippet}
    </Menu>
    {#if picked.length > 1}
      <ToolButton label="Alinear en columna" icon={AlignCenterVertical} onclick={() => line("x")} />
      <ToolButton label="Alinear en fila" icon={AlignCenterHorizontal} onclick={() => line("y")} />
    {/if}
    {#if picked.length > 2}
      <Menu
        label="Repartir"
        items={[
          { label: "Mismo espacio de izquierda a derecha", onselect: () => spread("x") },
          { label: "Mismo espacio de arriba abajo", onselect: () => spread("y") },
        ]}
      >
        {#snippet trigger()}Repartir{/snippet}
      </Menu>
    {/if}
    <i></i>
    <ToolButton label="Duplicar (Ctrl+D)" icon={Copy} disabled={!picked.length} onclick={duplicate} />
    <ToolButton label="Eliminar (Supr)" icon={Trash2} disabled={!selected.length} onclick={remove} />
    <span class="zoom">
      <ToolButton label="Alejar (Ctrl+-)" icon={Minus} onclick={() => canvas?.zoomTo(zoom / 1.2)} />
      <button title="Ver al 100 %" onclick={() => canvas?.zoomTo(1)}>{Math.round(zoom * 100)} %</button>
      <ToolButton label="Acercar (Ctrl++)" icon={Plus} onclick={() => canvas?.zoomTo(zoom * 1.2)} />
      <ToolButton label="Ver todo (Ctrl+0)" icon={Maximize} onclick={() => canvas?.fitAll()} />
    </span>
  </div>

  <div class="workspace">
    <nav aria-label="Formas">
      {#each list as { group, shapes } (group)}
        <h2>{group}</h2>
        <div>
          {#each shapes as { shape, svg } (shape.label)}
            <button
              title="{shape.label}: haz clic o arrástrala al dibujo"
              aria-label={shape.label}
              onpointerdown={(e) => {
                if (e.button) return;
                e.preventDefault();
                carried = { shape, x: e.clientX, y: e.clientY, from: [e.clientX, e.clientY] };
              }}
              onclick={(e) => e.detail === 0 && add(shape, canvas!.middle())}
            >
              {@html svg}
            </button>
          {/each}
        </div>
      {/each}
    </nav>
    <Canvas bind:this={canvas} {diagram} bind:selected bind:editing bind:zoom onchange={change} {oncontextmenu} />
    {#if !diagram.items.length}
      <p class="empty">Arrastra aquí una forma de la izquierda.<br />Después, tira de sus puntos para unirla con otra.</p>
    {/if}
    {#if selected.length}
      <Inspector {diagram} {selected} onchange={change} />
    {/if}
  </div>
</EditorFrame>

{#if carried && Math.hypot(carried.x - carried.from[0], carried.y - carried.from[1]) >= 5}
  <div class="carried" style:left="{carried.x}px" style:top="{carried.y}px" style:width="{carried.shape.w * zoom}px">{@html icon(carried.shape)}</div>
{/if}
<ContextMenu bind:menu />

<style>
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    min-height: 43px;
    padding: 5px var(--space-3);
    border-bottom: 1px solid var(--border);
  }
  i {
    width: 1px;
    height: 18px;
    margin: 0 5px;
    background: var(--border);
  }
  .zoom {
    display: flex;
    align-items: center;
    margin-left: auto;
  }
  .zoom button {
    min-width: 52px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
  .zoom button:hover {
    background: var(--bg-hover);
  }
  .workspace {
    position: relative;
    display: flex;
    flex: 1;
    min-height: 0;
  }
  nav {
    width: 178px;
    flex: none;
    padding: var(--space-3);
    border-right: 1px solid var(--border);
    overflow-y: auto;
  }
  h2 {
    margin: 0 0 6px;
    font-size: var(--text-xs);
    font-weight: 560;
    letter-spacing: 0;
    color: var(--text-muted);
  }
  nav div {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    margin-bottom: var(--space-4);
  }
  nav button {
    display: grid;
    place-items: center;
    height: 44px;
    padding: 6px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    /* Shapes have the colors of paper, in both themes. */
    background: #fff;
    cursor: grab;
    touch-action: none;
  }
  nav button:hover {
    border-color: var(--app-diagrams);
  }
  nav button :global(svg) {
    width: 100%;
    height: 30px;
    pointer-events: none;
  }
  nav button :global(svg *) {
    vector-effect: non-scaling-stroke;
  }
  .empty {
    position: absolute;
    left: calc(50% + 89px);
    top: 50%;
    translate: -50% -50%;
    color: #6b7280;
    font-size: var(--text-md);
    line-height: 1.6;
    text-align: center;
    pointer-events: none;
  }
  .carried {
    position: fixed;
    z-index: 10;
    translate: -50% -50%;
    opacity: 0.75;
    pointer-events: none;
  }
</style>
