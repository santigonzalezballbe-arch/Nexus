<script lang="ts" module>
  import type { Element } from "./deck";

  /** Copied elements, kept to paste them into other presentations too. */
  let copied: Element[] = [];
</script>

<script lang="ts">
  import AlignCenter from "@lucide/svelte/icons/align-center";
  import AlignLeft from "@lucide/svelte/icons/align-left";
  import AlignRight from "@lucide/svelte/icons/align-right";
  import AlignVerticalJustifyCenter from "@lucide/svelte/icons/align-vertical-justify-center";
  import ArrowDown from "@lucide/svelte/icons/arrow-down";
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import Baseline from "@lucide/svelte/icons/baseline";
  import Bold from "@lucide/svelte/icons/bold";
  import Copy from "@lucide/svelte/icons/copy";
  import Download from "@lucide/svelte/icons/download";
  import ImageIcon from "@lucide/svelte/icons/image";
  import Italic from "@lucide/svelte/icons/italic";
  import Layers from "@lucide/svelte/icons/layers";
  import List from "@lucide/svelte/icons/list";
  import PanelTop from "@lucide/svelte/icons/panel-top";
  import Rows3 from "@lucide/svelte/icons/rows-3";
  import Underline from "@lucide/svelte/icons/underline";
  import Move from "@lucide/svelte/icons/move";
  import PaintBucket from "@lucide/svelte/icons/paint-bucket";
  import Palette from "@lucide/svelte/icons/palette";
  import PencilLine from "@lucide/svelte/icons/pencil-line";
  import Play from "@lucide/svelte/icons/play";
  import Plus from "@lucide/svelte/icons/plus";
  import Redo2 from "@lucide/svelte/icons/redo-2";
  import Shapes from "@lucide/svelte/icons/shapes";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import Type from "@lucide/svelte/icons/type";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import Wallpaper from "@lucide/svelte/icons/wallpaper";
  import { Assistant } from "$lib/ai/assistant.svelte";
  import AssistantPanel from "$lib/ai/AssistantPanel.svelte";
  import CircleButton from "$lib/ai/CircleButton.svelte";
  import CircleOverlay from "$lib/ai/CircleOverlay.svelte";
  import Button from "$lib/design-system/Button.svelte";
  import ColorPicker from "$lib/design-system/ColorPicker.svelte";
  import ContextMenu, { type ContextItem, type ContextMenuState } from "$lib/design-system/ContextMenu.svelte";
  import Menu from "$lib/design-system/Menu.svelte";
  import Popover from "$lib/design-system/Popover.svelte";
  import TablePicker from "$lib/design-system/TablePicker.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import EditorFrame from "$lib/documents/EditorFrame.svelte";
  import { pickImage, toDataUrl } from "$lib/documents/images";
  import { renderPdf } from "$lib/documents/pdf";
  import type { DocumentSession } from "$lib/documents/session.svelte";
  import { exportFile } from "$lib/ipc";
  import { openItem } from "$lib/open";
  import { isTyping } from "$lib/shell/shell.svelte";
  import { pick } from "./circle";
  import {
    box,
    copyElement,
    copySlide,
    HEIGHT,
    hex,
    isLine,
    layouts,
    newId,
    newSlide,
    parse,
    resizeTable,
    serialize,
    table,
    themes,
    WIDTH,
    type Box,
    type Color,
    type Deck,
    type Role,
    type Shape,
    type Slide,
    type Table,
    type ThemeId,
  } from "./deck";
  import { toPdf, toPptx } from "./export";
  import Present from "./Present.svelte";
  import SlideView from "./SlideView.svelte";
  import Stage from "./Stage.svelte";

  let { session }: { session: DocumentSession } = $props();

  // Decks are never modified in place, so undo only keeps references to the old ones.
  // svelte-ignore state_referenced_locally
  let deck = $state.raw(parse(session.content));
  let past = $state.raw<Deck[]>([]);
  let future = $state.raw<Deck[]>([]);
  let index = $state(0);
  let selected = $state.raw<string[]>([]);
  let editing = $state<string | null>(null);
  let presenting = $state(false);
  let dragged = $state<number | null>(null);
  let over = $state<number | null>(null);

  // svelte-ignore state_referenced_locally
  session.serialize = () => serialize(deck);

  const slide = $derived(deck.slides[Math.min(index, deck.slides.length - 1)]);
  const picked = $derived(slide.elements.filter((e) => selected.includes(e.id)));
  const boxes = $derived(picked.filter((e) => e.type === "box"));
  const texts = $derived(boxes.filter((e) => !isLine(e)));
  const tables = $derived(picked.filter((e) => e.type === "table"));
  /** Last cell used of a table, where rows and columns are added. */
  let cell = $state({ row: 0, col: 0 });
  let menu = $state.raw<ContextMenuState | null>(null);

  let group = { key: "", at: 0 };
  /** Changes with the same key in a row, such as typing, are undone together. */
  function change(next: Deck, key = "") {
    const now = Date.now();
    if (!key || key !== group.key || now - group.at > 1500) past = [...past.slice(-199), deck];
    group = { key, at: now };
    future = [];
    deck = next;
    session.changed();
  }
  function travel(from: Deck[], back: boolean) {
    const target = from.at(-1);
    if (!target) return;
    if (back) [past, future] = [past.slice(0, -1), [...future, deck]];
    else [past, future] = [[...past, deck], future.slice(0, -1)];
    group = { key: "", at: 0 };
    // Goes to the slide that changed.
    const changed = target.slides.findIndex((s, i) => s !== deck.slides[i]);
    deck = target;
    editing = null;
    if (changed >= 0) index = changed;
    index = Math.min(index, target.slides.length - 1);
    session.changed();
  }
  const undo = () => travel(past, true);
  const redo = () => travel(future, false);

  const changeSlide = (values: Partial<Slide>, key?: string) =>
    change({ ...deck, slides: deck.slides.map((s) => (s === slide ? { ...s, ...values } : s)) }, key);
  const setElements = (elements: Element[], key?: string) => changeSlide({ elements }, key);
  const patch = (values: Partial<Box>) =>
    setElements(slide.elements.map((e) => (selected.includes(e.id) && e.type === "box" ? { ...e, ...values } : e)));

  const patchTable = (values: Partial<Table>) =>
    setElements(slide.elements.map((e) => (selected.includes(e.id) && e.type === "table" ? { ...e, ...values } : e)));
  function changeTable(axis: "row" | "col", offset: 0 | 1, add: boolean) {
    const [target] = tables;
    if (!target) return;
    const { cells } = target;
    const at = Math.min(cell[axis], (axis === "row" ? cells.length : cells[0].length) - 1);
    editing = null;
    setElements(slide.elements.map((e) => (e === target ? resizeTable(target, axis, at + offset, add) : e)));
  }
  const tableActions = [
    { label: "Insertar fila encima", onselect: () => changeTable("row", 0, true) },
    { label: "Insertar fila debajo", onselect: () => changeTable("row", 1, true) },
    { label: "Insertar columna a la izquierda", onselect: () => changeTable("col", 0, true) },
    { label: "Insertar columna a la derecha", onselect: () => changeTable("col", 1, true) },
    { label: "Eliminar fila", onselect: () => changeTable("row", 0, false) },
    { label: "Eliminar columna", onselect: () => changeTable("col", 0, false) },
  ];
  function addTable(rows: number, cols: number) {
    const next = table(rows, cols);
    add(next);
    cell = { row: 0, col: 0 };
    editing = next.id;
  }

  const paste = () => copied.length && add(...copied.map((c) => copyElement(c, 16)));
  function oncontextmenu(e: MouseEvent) {
    const items: ContextItem[] = picked.length
      ? [
          { label: "Cortar", keys: "Ctrl+X", onselect: () => ((copied = picked), remove()) },
          { label: "Copiar", keys: "Ctrl+C", onselect: () => (copied = picked) },
          { label: "Pegar", keys: "Ctrl+V", disabled: !copied.length, onselect: paste },
          { label: "Duplicar", keys: "Ctrl+D", onselect: duplicate },
          "-",
          ...(tables.length === 1 ? [...tableActions, "-" as const] : []),
          { label: "Traer al frente", keys: "Ctrl+Mayús+Arriba", onselect: () => reorder(true) },
          { label: "Enviar al fondo", keys: "Ctrl+Mayús+Abajo", onselect: () => reorder(false) },
          "-",
          { label: "Eliminar", keys: "Supr", onselect: remove },
        ]
      : [
          { label: "Pegar", keys: "Ctrl+V", disabled: !copied.length, onselect: paste },
          { label: "Seleccionar todo", keys: "Ctrl+A", onselect: () => (selected = slide.elements.map((s) => s.id)) },
          "-",
          { label: "Añadir texto", onselect: addText },
          { label: "Añadir imagen", onselect: () => pickImage().then((f) => f && addImages([f])) },
          { label: "Diapositiva nueva", keys: "Ctrl+M", onselect: () => insertSlide(newSlide(layouts[1].elements())) },
        ];
    menu = { x: e.clientX, y: e.clientY, items };
  }

  function add(...elements: Element[]) {
    setElements([...slide.elements, ...elements]);
    editing = null;
    selected = elements.map((e) => e.id);
  }
  function remove() {
    setElements(slide.elements.filter((e) => !selected.includes(e.id)));
    selected = [];
    editing = null;
  }
  const duplicate = () => add(...picked.map((e) => copyElement(e, 16)));
  function reorder(front: boolean) {
    const rest = slide.elements.filter((e) => !selected.includes(e.id));
    setElements(front ? [...rest, ...picked] : [...picked, ...rest]);
  }
  /** Moves each selected element to an edge or the center of the slide. */
  function place(values: (e: Element) => Partial<Element>) {
    setElements(slide.elements.map((e) => (selected.includes(e.id) ? ({ ...e, ...values(e) } as Element) : e)));
  }
  const nudge = (x: number, y: number) =>
    setElements(
      slide.elements.map((e) => (selected.includes(e.id) ? { ...e, x: e.x + x, y: e.y + y } : e)),
      "nudge",
    );

  function select(i: number) {
    assistant?.reset();
    index = Math.max(0, Math.min(deck.slides.length - 1, i));
    selected = [];
    editing = null;
    requestAnimationFrame(() =>
      document.querySelector(".thumbnails [aria-current]")?.scrollIntoView({ block: "nearest" }),
    );
  }
  function insertSlide(s: Slide, at = index + 1) {
    change({ ...deck, slides: deck.slides.toSpliced(at, 0, s) });
    select(at);
  }
  function deleteSlide(i: number) {
    const slides = deck.slides.toSpliced(i, 1);
    change({ ...deck, slides: slides.length ? slides : [newSlide([])] });
    select(i < index ? index - 1 : index);
  }
  function moveSlide(from: number, to: number) {
    if (from === to || to < 0 || to >= deck.slides.length) return;
    const moved = deck.slides[from];
    change({ ...deck, slides: deck.slides.toSpliced(from, 1).toSpliced(to, 0, moved) });
    select(to);
  }

  const slideActions = (s: Slide, i: number) => [
    { label: "Duplicar", icon: Copy, onselect: () => insertSlide(copySlide(s), i + 1) },
    { label: "Subir", icon: ArrowUp, onselect: () => moveSlide(i, i - 1), disabled: i === 0 },
    { label: "Bajar", icon: ArrowDown, onselect: () => moveSlide(i, i + 1), disabled: i === deck.slides.length - 1 },
    { label: "Eliminar", icon: Trash2, onselect: () => deleteSlide(i) },
  ];

  function addText() {
    const text = box({ x: 330, y: 230, w: 300, h: 80, placeholder: "Texto" });
    add(text);
    editing = text.id;
  }
  const shapes: { shape: Shape; label: string }[] = [
    { shape: "rect", label: "Rectángulo" },
    { shape: "round", label: "Rectángulo redondeado" },
    { shape: "ellipse", label: "Elipse" },
    { shape: "triangle", label: "Triángulo" },
    { shape: "diamond", label: "Rombo" },
    { shape: "arrow", label: "Flecha gruesa" },
    { shape: "line", label: "Línea" },
    { shape: "pointer", label: "Flecha" },
  ];
  function addShape(shape: Shape) {
    const line = shape === "line" || shape === "pointer";
    add(
      line
        ? box({ x: 340, y: 270, w: 280, h: 0, shape, stroke: "text" })
        : box({ x: 380, y: 190, w: 200, h: 160, shape, fill: "accent", color: "background", align: "center", valign: "middle" }),
    );
  }
  async function addImages(files: Iterable<File>, x = WIDTH / 2, y = HEIGHT / 2) {
    try {
      for (const file of files) {
        if (!file.type.startsWith("image/")) continue;
        const { src, width, height } = await toDataUrl(file);
        const scale = Math.min(1, 640 / width, 400 / height);
        const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
        add({ id: newId(), type: "image", src, alt: file.name, x: Math.round(x - w / 2), y: Math.round(y - h / 2), w, h });
      }
    } catch (e) {
      toastError(e);
    }
  }

  const roles: { role: Role; label: string }[] = [
    { role: "text", label: "Texto del tema" },
    { role: "muted", label: "Texto secundario del tema" },
    { role: "accent", label: "Color principal del tema" },
    { role: "soft", label: "Color suave del tema" },
    { role: "background", label: "Fondo del tema" },
  ];
  const own = $derived(roles.map(({ role, label }) => ({ value: hex(role, deck.theme), label })));
  const toColor = (value: string | null) =>
    value === null ? null : (roles.find(({ role }) => hex(role, deck.theme) === value)?.role ?? (value as Color));
  const swatch = (color: Color | null | undefined) => (color ? hex(color, deck.theme) : null);

  const sizes = [12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72, 96, 128];
  const size = $derived(texts[0]?.size ?? 24);

  const title = $derived(session.item.name.replace(/\.nxslides$/, ""));
  async function save(extension: string, content: () => Promise<Uint8Array>) {
    try {
      const saved = await exportFile(`${title}.${extension}`, await content());
      if (saved) toast(`«${saved.name}» exportado`, { label: "Abrir", run: () => openItem(saved).catch(toastError) });
    } catch (e) {
      toastError(e);
    }
  }

  let assistant = $state.raw<Assistant | null>(null);
  /** Elements that the assistant proposes, shown in place of the ones of the slide. */
  let proposed = $state.raw<Element[] | null>(null);
  function toggleCircle() {
    if (assistant) {
      assistant.reset();
      assistant = null;
      return;
    }
    selected = [];
    editing = null;
    assistant = new Assistant((path) =>
      pick(document.querySelector<HTMLElement>(".frame")!, path, {
        deck,
        slide,
        title,
        onshow: (elements) => (proposed = elements),
        onaccept: (elements) => setElements(elements),
        onedit(ids) {
          toggleCircle();
          selected = ids;
          const [only] = picked;
          if (picked.length === 1 && only.type !== "image" && !isLine(only)) editing = only.id;
        },
      }),
    );
  }

  function present(from: number) {
    if (assistant) toggleCircle();
    editing = null;
    index = from;
    presenting = true;
  }

  let pasting: ReturnType<typeof setTimeout> | undefined;
  function onpaste(e: ClipboardEvent) {
    const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
    if (presenting || assistant || !files.length) return;
    // An image from another program wins over elements copied here.
    clearTimeout(pasting);
    e.preventDefault();
    addImages(files);
  }

  const align = (align: Box["align"]) => texts.length > 0 && (() => patch({ align }));
  function resize(by: 1 | -1) {
    const next = by > 0 ? sizes.find((s) => s > size) : sizes.findLast((s) => s < size);
    if (next) patch({ size: next });
  }
  /** Selects the element after the selected one, or before it. */
  function cycle(by: 1 | -1) {
    const { elements } = slide;
    const at = elements.findIndex((e) => e.id === selected[0]);
    const next = at < 0 && by < 0 ? elements.length - 1 : (at + by + elements.length) % elements.length;
    if (elements.length) selected = [elements[next].id];
  }

  function onkeydown(e: KeyboardEvent) {
    if (presenting) return;
    if (e.key === "F5") {
      e.preventDefault();
      return present(e.shiftKey ? index : 0);
    }
    if (assistant) return;
    if (e.key === "Escape" && editing) return void (editing = null);
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    // These apply to the whole box, so they work while typing in it too.
    const formats: Record<string, (() => void) | false> = {
      b: texts.length > 0 && (() => patch({ bold: !texts[0].bold })),
      i: texts.length > 0 && (() => patch({ italic: !texts[0].italic })),
      u: texts.length > 0 && (() => patch({ underline: !texts[0].underline })),
      l: align("left"),
      e: align("center"),
      r: align("right"),
      ">": texts.length > 0 && (() => resize(1)),
      "<": texts.length > 0 && (() => resize(-1)),
      m: () => insertSlide(newSlide(layouts[1].elements())),
    };
    const inPanel = (e.target as HTMLElement).closest?.("dialog, [popover], .notes, select");
    if (mod && !e.altKey && formats[key] && !inPanel) {
      e.preventDefault();
      return formats[key]();
    }
    if (isTyping(e.target)) return;
    const step = e.shiftKey ? 10 : 1;
    const actions: Record<string, (() => void) | false> =
      mod
        ? {
            arrowup: e.shiftKey && picked.length > 0 && (() => reorder(true)),
            arrowdown: e.shiftKey && picked.length > 0 && (() => reorder(false)),
            z: e.shiftKey ? redo : undo,
            y: redo,
            a: () => (selected = slide.elements.map((s) => s.id)),
            d: picked.length ? duplicate : () => insertSlide(copySlide(slide)),
            c: picked.length > 0 && (() => (copied = picked)),
            x:
              picked.length > 0 &&
              (() => {
                copied = picked;
                remove();
              }),
          }
        : picked.length
          ? {
              tab: () => cycle(e.shiftKey ? -1 : 1),
              delete: remove,
              backspace: remove,
              escape: () => (selected = []),
              enter: picked.length === 1 && texts.length + tables.length === 1 && (() => (editing = picked[0].id)),
              arrowleft: () => nudge(-step, 0),
              arrowright: () => nudge(step, 0),
              arrowup: () => nudge(0, -step),
              arrowdown: () => nudge(0, step),
            }
          : {
              // From a button, Tab moves the focus as always.
              tab: e.target === document.body && (() => cycle(e.shiftKey ? -1 : 1)),
              arrowup: () => select(index - 1),
              arrowdown: () => select(index + 1),
              pageup: () => select(index - 1),
              pagedown: () => select(index + 1),
              delete: () => deleteSlide(index),
            };
    if (mod && key === "v") {
      // Not prevented, so that the paste event brings images from other programs.
      clearTimeout(pasting);
      pasting = setTimeout(paste, 30);
      return;
    }
    // On a button, these keys are for the button.
    if (e.key === "Enter" && (e.target as HTMLElement).closest?.("button, a")) return;
    const action = actions[key];
    if (!action) return;
    e.preventDefault();
    action();
  }
</script>

<svelte:window {onkeydown} {onpaste} />

<EditorFrame {session} home="/slides">
  {#snippet actions()}
    <CircleButton active={!!assistant} onclick={() => presenting || toggleCircle()} />
    <Menu
      label="Exportar"
      variant="secondary"
      items={[
        { label: "PDF", onselect: () => save("pdf", () => renderPdf(toPdf(deck, title))) },
        { label: "PowerPoint (.pptx)", onselect: () => save("pptx", () => toPptx(deck, title)) },
      ]}
    >
      {#snippet trigger()}<Download size={15} />Exportar{/snippet}
    </Menu>
    <Button variant="primary" title="Presentar desde esta diapositiva (Mayús+F5)" onclick={() => present(index)}>
      <Play size={14} />Presentar
    </Button>
  {/snippet}

  <div class="toolbar" role="toolbar" aria-label="Herramientas" inert={!!assistant}>
    <ToolButton label="Deshacer (Ctrl+Z)" icon={Undo2} disabled={!past.length} onclick={undo} />
    <ToolButton label="Rehacer (Ctrl+Y)" icon={Redo2} disabled={!future.length} onclick={redo} />
    <i></i>
    <ToolButton label="Texto" icon={Type} onclick={addText} />
    <Menu label="Formas" items={shapes.map(({ shape, label }) => ({ label, onselect: () => addShape(shape) }))}>
      {#snippet trigger()}<Shapes size={16} />{/snippet}
    </Menu>
    <TablePicker onpick={addTable} />
    <ToolButton label="Imagen" icon={ImageIcon} onclick={() => pickImage().then((f) => f && addImages([f]))} />
    <i></i>
    {#if picked.length}
      {#if texts.length}
        <select aria-label="Tamaño del texto" value={size} onchange={(e) => patch({ size: Number(e.currentTarget.value) })}>
          {#each sizes.includes(size) ? sizes : [...sizes, size].sort((a, b) => a - b) as s (s)}<option value={s}>{s}</option>{/each}
        </select>
        <ToolButton label="Negrita (Ctrl+B)" icon={Bold} pressed={texts[0].bold} onclick={() => patch({ bold: !texts[0].bold })} />
        <ToolButton label="Cursiva (Ctrl+I)" icon={Italic} pressed={texts[0].italic} onclick={() => patch({ italic: !texts[0].italic })} />
        <ToolButton label="Subrayado (Ctrl+U)" icon={Underline} pressed={!!texts[0].underline} onclick={() => patch({ underline: !texts[0].underline })} />
        <ToolButton label="Viñetas" icon={List} pressed={texts[0].bullets} onclick={() => patch({ bullets: !texts[0].bullets })} />
        <ColorPicker label="Color del texto" icon={Baseline} {own} value={swatch(texts[0].color)} onchange={(c) => patch({ color: toColor(c) ?? "text" })} />
        <ToolButton label="Alinear a la izquierda" icon={AlignLeft} pressed={texts[0].align === "left"} onclick={() => patch({ align: "left" })} />
        <ToolButton label="Centrar" icon={AlignCenter} pressed={texts[0].align === "center"} onclick={() => patch({ align: "center" })} />
        <ToolButton label="Alinear a la derecha" icon={AlignRight} pressed={texts[0].align === "right"} onclick={() => patch({ align: "right" })} />
        <Menu
          label="Posición del texto"
          items={[
            { label: "Texto arriba", onselect: () => patch({ valign: "top" }) },
            { label: "Texto en el centro", onselect: () => patch({ valign: "middle" }) },
            { label: "Texto abajo", onselect: () => patch({ valign: "bottom" }) },
          ]}
        >
          {#snippet trigger()}<AlignVerticalJustifyCenter size={16} />{/snippet}
        </Menu>
        <i></i>
      {/if}
      {#if boxes.length}
        {#if texts.length}
          <ColorPicker
            label="Relleno"
            icon={PaintBucket}
            {own}
            none="Sin relleno"
            value={swatch(texts[0].fill)}
            onchange={(c) =>
              setElements(
                slide.elements.map((e) =>
                  selected.includes(e.id) && e.type === "box" && !isLine(e)
                    ? { ...e, fill: toColor(c), shape: e.shape === "none" && c ? "rect" : e.shape }
                    : e,
                ),
              )}
          />
        {/if}
        {#if boxes.some((b) => b.shape !== "none")}
          <ColorPicker
            label="Línea"
            icon={PencilLine}
            {own}
            none={texts.length ? "Sin línea" : undefined}
            value={swatch(boxes[0].stroke)}
            onchange={(c) => patch({ stroke: toColor(c) })}
          />
        {/if}
      {/if}
      {#if tables.length}
        {const [t] = $derived(tables)}
        <select aria-label="Tamaño del texto" value={t.size} onchange={(e) => patchTable({ size: Number(e.currentTarget.value) })}>
          {#each sizes.includes(t.size) ? sizes : [...sizes, t.size].sort((a, b) => a - b) as s (s)}<option value={s}>{s}</option>{/each}
        </select>
        <ColorPicker label="Color de la tabla" icon={PaintBucket} {own} value={swatch(t.accent)} onchange={(c) => patchTable({ accent: toColor(c) ?? "accent" })} />
        <ColorPicker label="Color del texto" icon={Baseline} {own} value={swatch(t.color)} onchange={(c) => patchTable({ color: toColor(c) ?? "text" })} />
        <ToolButton label="Fila de encabezado" icon={PanelTop} pressed={t.header} onclick={() => patchTable({ header: !t.header })} />
        <ToolButton label="Filas alternas" icon={Rows3} pressed={t.striped} onclick={() => patchTable({ striped: !t.striped })} />
        <ToolButton label="Alinear a la izquierda" icon={AlignLeft} pressed={t.align === "left"} onclick={() => patchTable({ align: "left" })} />
        <ToolButton label="Centrar" icon={AlignCenter} pressed={t.align === "center"} onclick={() => patchTable({ align: "center" })} />
        <ToolButton label="Alinear a la derecha" icon={AlignRight} pressed={t.align === "right"} onclick={() => patchTable({ align: "right" })} />
        {#if tables.length === 1}
          <Menu label="Filas y columnas" items={tableActions}>
            {#snippet trigger()}Filas y columnas{/snippet}
          </Menu>
        {/if}
        <i></i>
      {/if}
      <Menu
        label="Colocar en la diapositiva"
        items={[
          { label: "A la izquierda", onselect: () => place(() => ({ x: 0 })) },
          { label: "Centrado en horizontal", onselect: () => place((e) => ({ x: Math.round((WIDTH - e.w) / 2) })) },
          { label: "A la derecha", onselect: () => place((e) => ({ x: WIDTH - e.w })) },
          { label: "Arriba", onselect: () => place(() => ({ y: 0 })) },
          { label: "Centrado en vertical", onselect: () => place((e) => ({ y: Math.round((HEIGHT - e.h) / 2) })) },
          { label: "Abajo", onselect: () => place((e) => ({ y: HEIGHT - e.h })) },
        ]}
      >
        {#snippet trigger()}<Move size={16} />{/snippet}
      </Menu>
      <Menu
        label="Orden"
        items={[
          { label: "Traer al frente", onselect: () => reorder(true) },
          { label: "Enviar al fondo", onselect: () => reorder(false) },
        ]}
      >
        {#snippet trigger()}<Layers size={16} />{/snippet}
      </Menu>
      <ToolButton label="Duplicar (Ctrl+D)" icon={Copy} onclick={duplicate} />
      <ToolButton label="Eliminar (Supr)" icon={Trash2} onclick={remove} />
    {:else}
      <Popover label="Tema">
        {#snippet trigger()}<Palette size={16} />Tema{/snippet}
        {#snippet children(close)}
          <div class="themes">
            {#each Object.entries(themes) as [id, theme] (id)}
              <button
                aria-pressed={deck.theme === id}
                onclick={() => {
                  close();
                  change({ ...deck, theme: id as ThemeId });
                }}
              >
                <span style:background={theme.background} style:color={theme.text}>Aa<b style:background={theme.accent}></b></span>
                {theme.label}
              </button>
            {/each}
          </div>
        {/snippet}
      </Popover>
      <ColorPicker
        label="Fondo de la diapositiva"
        icon={Wallpaper}
        {own}
        value={swatch(slide.background)}
        onchange={(c) => changeSlide({ background: toColor(c) ?? "background" })}
      />
    {/if}
  </div>

  <div class="workspace">
    <nav class="thumbnails" aria-label="Diapositivas">
      <Popover label="Nueva diapositiva" variant="secondary">
        {#snippet trigger()}<Plus size={15} />Nueva{/snippet}
        {#snippet children(close)}
          <div class="layouts">
            {#each layouts as layout (layout.label)}
              <button
                onclick={() => {
                  close();
                  insertSlide(newSlide(layout.elements()));
                }}
              >
                <SlideView
                  slide={{ id: "", background: "background", notes: "", elements: layout.elements() }}
                  theme={deck.theme}
                  width={136}
                  placeholders
                />
                {layout.label}
              </button>
            {/each}
          </div>
        {/snippet}
      </Popover>
      <ol>
        {#each deck.slides as s, i (s.id)}
          <li
            class={{ over: over === i && dragged !== i, below: dragged !== null && dragged < i }}
            draggable="true"
            oncontextmenu={(e) => {
              e.preventDefault();
              select(i);
              menu = { x: e.clientX, y: e.clientY, items: slideActions(s, i) };
            }}
            ondragstart={(e) => {
              dragged = i;
              e.dataTransfer?.setData("text/plain", "");
            }}
            ondragover={(e) => {
              if (dragged === null) return;
              e.preventDefault();
              over = i;
            }}
            ondrop={(e) => {
              e.preventDefault();
              if (dragged !== null) moveSlide(dragged, i);
            }}
            ondragend={() => (dragged = over = null)}
          >
            <span>{i + 1}</span>
            <button class="thumbnail" aria-label="Diapositiva {i + 1}" aria-current={s === slide ? "true" : undefined} onclick={() => select(i)}>
              <SlideView slide={s} theme={deck.theme} width={136} />
            </button>
            <div class="menu">
              <Menu
                label="Acciones de la diapositiva {i + 1}"
                items={slideActions(s, i)}
              />
            </div>
          </li>
        {/each}
      </ol>
    </nav>

    <div class="main">
      <Stage
        slide={proposed ? { ...slide, elements: proposed } : slide}
        theme={deck.theme}
        bind:selected
        bind:editing
        onchange={(elements) => setElements(elements)}
        onedit={(id, text) =>
          setElements(slide.elements.map((e) => (e.id === id ? ({ ...e, text } as Element) : e)), `text ${id}`)}
        oncell={(id, row, col, text) =>
          setElements(
            slide.elements.map((e) =>
              e.id === id && e.type === "table" ? { ...e, cells: e.cells.map((r, i) => (i === row ? r.with(col, text) : r)) } : e,
            ),
            `cell ${id} ${row} ${col}`,
          )}
        oncellfocus={(row, col) => (cell = { row, col })}
        {oncontextmenu}
        ondropfiles={(files, x, y) => addImages(files, x, y)}
      >
        {#if assistant}<CircleOverlay {assistant} />{/if}
      </Stage>
      <textarea
        class="notes"
        aria-label="Notas del orador"
        placeholder="Notas para ti. No salen al presentar."
        value={slide.notes}
        oninput={(e) => changeSlide({ notes: e.currentTarget.value }, `notes ${slide.id}`)}
      ></textarea>
    </div>
    {#if assistant}<AssistantPanel {assistant} onclose={toggleCircle} />{/if}
  </div>
</EditorFrame>

<ContextMenu bind:menu />
{#if presenting}
  <Present
    {deck}
    start={index}
    onclose={(i) => {
      presenting = false;
      select(i);
    }}
  />
{/if}

<style>
  .toolbar[inert] {
    opacity: 0.45;
  }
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
  select {
    height: 28px;
    padding: 0 6px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-raised);
    font-size: var(--text-sm);
    color: inherit;
  }
  .workspace {
    display: flex;
    flex: 1;
    min-height: 0;
  }
  .thumbnails {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    width: 194px;
    padding: var(--space-3);
    border-right: 1px solid var(--border);
    overflow-y: auto;
  }
  .thumbnails > :global(*) {
    flex: none;
  }
  ol {
    display: grid;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    position: relative;
    display: flex;
    gap: 6px;
  }
  li > span {
    width: 18px;
    font-size: var(--text-xs);
    color: var(--text-muted);
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  li.over::before {
    position: absolute;
    top: -7px;
    left: 24px;
    right: 0;
    height: 3px;
    border-radius: 2px;
    background: var(--app-slides);
    content: "";
  }
  li.over.below::before {
    top: auto;
    bottom: -7px;
  }
  .thumbnail {
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: none;
    box-shadow: 0 0 0 1px var(--border);
    overflow: hidden;
  }
  .thumbnail[aria-current] {
    box-shadow: 0 0 0 2px var(--app-slides);
  }
  .menu {
    position: absolute;
    top: 3px;
    right: 7px;
    border-radius: var(--radius-md);
    background: var(--bg-raised);
    box-shadow: 0 0 0 1px var(--border);
    opacity: 0;
  }
  li:hover .menu,
  .menu:focus-within {
    opacity: 1;
  }
  .main {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .notes {
    height: 64px;
    padding: var(--space-2) var(--space-4);
    border: 0;
    border-top: 1px solid var(--border);
    background: var(--bg);
    font: inherit;
    font-size: var(--text-sm);
    color: inherit;
    resize: none;
    outline: none;
    user-select: text;
    -webkit-user-select: text;
  }
  .layouts {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 6px;
    padding: 4px;
  }
  .layouts button,
  .themes button {
    display: grid;
    gap: 6px;
    padding: 6px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-xs);
    text-align: left;
  }
  .layouts button:hover,
  .themes button:hover {
    background: var(--bg-hover);
  }
  .layouts button > :global(.slide) {
    border-radius: 3px;
    box-shadow: 0 0 0 1px var(--border);
  }
  .themes {
    display: flex;
    padding: 4px;
  }
  .themes button {
    justify-items: center;
  }
  .themes [aria-pressed="true"] {
    background: var(--bg-active);
  }
  .themes span {
    position: relative;
    display: grid;
    place-items: center;
    width: 64px;
    height: 40px;
    border-radius: 4px;
    box-shadow: 0 0 0 1px var(--border);
    font-size: var(--text-lg);
    font-weight: 600;
    overflow: hidden;
  }
  .themes b {
    position: absolute;
    bottom: 0;
    left: 0;
    width: 100%;
    height: 4px;
  }
</style>
