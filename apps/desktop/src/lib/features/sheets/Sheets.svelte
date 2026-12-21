<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import AlignCenter from "@lucide/svelte/icons/align-center";
  import AlignLeft from "@lucide/svelte/icons/align-left";
  import AlignRight from "@lucide/svelte/icons/align-right";
  import Baseline from "@lucide/svelte/icons/baseline";
  import Bold from "@lucide/svelte/icons/bold";
  import ChartColumn from "@lucide/svelte/icons/chart-column";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import DecimalsArrowLeft from "@lucide/svelte/icons/decimals-arrow-left";
  import DecimalsArrowRight from "@lucide/svelte/icons/decimals-arrow-right";
  import Download from "@lucide/svelte/icons/download";
  import Italic from "@lucide/svelte/icons/italic";
  import ListFilter from "@lucide/svelte/icons/list-filter";
  import PaintBucket from "@lucide/svelte/icons/paint-bucket";
  import Plus from "@lucide/svelte/icons/plus";
  import Redo2 from "@lucide/svelte/icons/redo-2";
  import Rows3 from "@lucide/svelte/icons/rows-3";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import ColorPicker, { palette, softPalette } from "$lib/design-system/ColorPicker.svelte";
  import Menu from "$lib/design-system/Menu.svelte";
  import { toast, toastError } from "$lib/design-system/toast.svelte";
  import ToolButton from "$lib/design-system/ToolButton.svelte";
  import EditorFrame from "$lib/documents/EditorFrame.svelte";
  import type { DocumentSession } from "$lib/documents/session.svelte";
  import { exportFile } from "$lib/ipc";
  import { openItem } from "$lib/open";
  import NameDialog from "$lib/shell/NameDialog.svelte";
  import * as api from "./api";
  import { cellName, columnName, display, MAX_COLS, MAX_ROWS, parseRange, parseTable, rangeName, toTable } from "./cells";
  import ChartDialog from "./ChartDialog.svelte";
  import ChartFrame from "./ChartFrame.svelte";
  import FilterButton from "./FilterButton.svelte";
  import { Geometry, ROW_HEIGHT } from "./geometry";

  let { session }: { session: DocumentSession } = $props();

  const HEAD = 48;
  let book = $state.raw<api.Book | null>(null);
  let failure = $state<string | null>(null);
  let sheet = $state(0);
  let revision = $state(0);
  let cells = $state.raw(new Map<string, api.Cell>());

  /** The active cell, and the opposite corner of the selection. */
  let active = $state({ row: 0, col: 0 });
  let corner = $state({ row: 0, col: 0 });
  /** Text being typed into the active cell, or null when not editing. */
  let editing = $state<string | null>(null);
  /** While a formula is typed, clicking cells inserts them after `base`. */
  let pointing: { base: string; row: number; col: number } | null = null;
  let copied: { sheet: number; range: api.Range; text: string } | null = null;
  let fill = $state<api.Range | null>(null);
  let resizing = $state<{ col: number; width: number } | null>(null);
  let chart = $state<api.Chart | null>(null);
  let renaming = $state(false);
  let nameText = $state<string | null>(null);

  let scroller = $state<HTMLDivElement>();
  let input = $state<HTMLTextAreaElement>();
  let scroll = $state({ x: 0, y: 0, width: 0, height: 0 });
  /** Size of the grid in rows and columns. It grows when scrolling to the end. */
  let extent = $state({ rows: 200, cols: 26 });

  const info = $derived(book?.sheets[sheet]);
  const geometry = $derived.by(() => {
    if (!info) return null;
    const widths = resizing ? [...info.widths.filter(([c]) => c !== resizing?.col), [resizing.col, resizing.width] as [number, number]] : info.widths;
    return new Geometry({ ...info, widths });
  });
  const selection = $derived<api.Range>({
    top: Math.min(active.row, corner.row),
    left: Math.min(active.col, corner.col),
    bottom: Math.max(active.row, corner.row),
    right: Math.max(active.col, corner.col),
  });
  const current = $derived(cells.get(`${active.row}:${active.col}`));
  const visible = $derived.by(() => {
    if (!geometry) return { rows: [], cols: [] };
    const first = Math.max(0, Math.floor(scroll.y / ROW_HEIGHT) - 4);
    const last = Math.min(extent.rows - 1, Math.ceil((scroll.y + scroll.height) / ROW_HEIGHT) + 4);
    const rows = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => geometry.rowAt(first + i));
    const left = Math.max(0, geometry.colAt(scroll.x, extent.cols) - 1);
    const right = Math.min(extent.cols - 1, geometry.colAt(scroll.x + scroll.width, extent.cols) + 1);
    return {
      rows: rows.filter((r) => r < MAX_ROWS),
      cols: Array.from({ length: Math.max(0, right - left + 1) }, (_, i) => left + i),
    };
  });
  /** Block of cells to have loaded, in steps, so that scrolling a little asks for nothing. */
  const needed = $derived.by(() => {
    const { rows, cols } = visible;
    if (!rows.length) return null;
    const down = (n: number, step: number) => Math.max(0, Math.floor(n / step) * step - step);
    const up = (n: number, step: number) => Math.ceil(n / step) * step + step;
    return [down(rows[0], 32), down(cols[0], 8), up(rows[rows.length - 1], 32), up(cols[cols.length - 1], 8)].join();
  });

  // Edits must reach the engine in the order they were made, and before saving.
  let queue: Promise<unknown> = Promise.resolve();
  function run(edit: api.Edit): Promise<boolean> {
    const result = queue.then(async () => {
      try {
        const next = await api.editBook(edit);
        book = next;
        sheet = Math.min(sheet, next.sheets.length - 1);
        if (next.changed) {
          revision++;
          session.changed();
        }
        return next.changed;
      } catch (e) {
        toastError(e);
        return false;
      }
    });
    queue = result;
    return result;
  }

  onMount(() => {
    api.openBook(session.content).then(
      (opened) => {
        book = opened;
        session.serialize = () => queue.then(api.serializeBook);
        tick().then(() => input?.focus());
      },
      (e) => (failure = String(e)),
    );
  });

  $effect(() => {
    if (!scroller) return;
    const element = scroller;
    const measure = () => {
      scroll = {
        x: element.scrollLeft,
        y: element.scrollTop,
        width: element.clientWidth - HEAD,
        height: element.clientHeight - ROW_HEIGHT,
      };
      if (!geometry) return;
      if (scroll.y + scroll.height > (extent.rows - 20) * ROW_HEIGHT) extent.rows = Math.min(MAX_ROWS, extent.rows + 200);
      if (scroll.x + scroll.width > geometry.x(extent.cols) - 200) extent.cols = Math.min(MAX_COLS, extent.cols + 10);
    };
    // WebKitGTK does not always send the first notification.
    untrack(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", measure);
    };
  });

  $effect(() => {
    if (!info) return;
    if (extent.rows < info.rows + 60) extent.rows = Math.min(MAX_ROWS, info.rows + 60);
    if (extent.cols < info.cols + 10) extent.cols = Math.min(MAX_COLS, info.cols + 10);
  });

  $effect(() => {
    void revision;
    if (!needed || !book) return;
    const [top, left, bottom, right] = needed.split(",").map(Number);
    let latest = true;
    api.view(sheet, { top, left, bottom, right }).then((list) => {
      if (latest) cells = new Map(list.map((c) => [`${c.row}:${c.col}`, c]));
    }, toastError);
    return () => (latest = false);
  });

  /** Sum, average and count of the selected numbers. */
  let stats = $state<{ count: number; sum: number } | null>(null);
  $effect(() => {
    void revision;
    stats = null;
    if (!book || (selection.top === selection.bottom && selection.left === selection.right)) return;
    const range = selection;
    let latest = true;
    const timer = setTimeout(async () => {
      const numbers = (await api.table(sheet, range)).flat().filter((v) => typeof v === "number");
      if (latest) stats = { count: numbers.length, sum: numbers.reduce((a, b) => a + b, 0) };
    }, 120);
    return () => {
      latest = false;
      clearTimeout(timer);
    };
  });

  const clamp = (n: number, max: number) => Math.max(0, Math.min(max - 1, n));

  function select(row: number, col: number, extend = false) {
    const to = { row: clamp(row, MAX_ROWS), col: clamp(col, MAX_COLS) };
    if (extend) corner = to;
    else active = corner = to;
    reveal(to);
    input?.focus({ preventScroll: true });
  }

  function reveal({ row, col }: { row: number; col: number }) {
    if (!scroller || !geometry) return;
    if (row >= extent.rows - 10) extent.rows = Math.min(MAX_ROWS, row + 200);
    if (col >= extent.cols - 3) extent.cols = Math.min(MAX_COLS, col + 10);
    const g = geometry;
    const element = scroller;
    tick().then(() => {
      const [x, y, w] = [g.x(col), g.y(row), g.width(col)];
      const { clientWidth, clientHeight, scrollLeft, scrollTop } = element;
      if (y < scrollTop) element.scrollTop = y;
      else if (y + 2 * ROW_HEIGHT > scrollTop + clientHeight) element.scrollTop = y + 2 * ROW_HEIGHT - clientHeight;
      if (x < scrollLeft) element.scrollLeft = x;
      else if (x + w + HEAD > scrollLeft + clientWidth) element.scrollLeft = Math.min(x, x + w + HEAD - clientWidth);
    });
  }

  /** Moves over visible rows only. */
  function move(rows: number, cols: number, extend = false) {
    if (!geometry) return;
    const from = extend ? corner : active;
    select(geometry.rowAt(Math.max(0, geometry.index(from.row) + rows)), from.col + cols, extend);
  }

  function edit(text: string) {
    editing = text;
    pointing = null;
    tick().then(() => input?.setSelectionRange(text.length, text.length));
  }

  async function commit(rows = 0, cols = 0) {
    if (editing !== null) {
      const raw = editing;
      editing = null;
      pointing = null;
      if (raw !== (current?.raw ?? "")) run({ type: "set", sheet, cells: [{ ...active, raw }] });
    }
    if (input) input.value = "";
    if (rows || cols) move(rows, cols);
    else input?.focus({ preventScroll: true });
  }

  function cancel() {
    editing = null;
    pointing = null;
    if (input) input.value = "";
    input?.focus({ preventScroll: true });
  }

  const format = (patch: api.Format) => run({ type: "format", sheet, range: selection, format: patch });
  function changeDecimals(by: number) {
    const f = current?.format;
    const value = current?.value;
    const natural = f?.number === "percent" || (f?.number ?? "general") === "general" ? 0 : 2;
    const shown = typeof value === "number" && (f?.number ?? "general") === "general" ? (String(value).split(".")[1]?.length ?? 0) : natural;
    format({ decimals: Math.max(0, Math.min(10, (f?.decimals ?? Math.min(shown, 10)) + by)) });
  }

  async function copy(cut: boolean) {
    if (!input) return;
    const range = selection;
    // The last run of edits must be in before reading.
    await queue;
    const [values, view] = await Promise.all([api.table(sheet, range), api.view(sheet, range)]);
    const formats = new Map(view.map((c) => [`${c.row}:${c.col}`, c.format]));
    const text = toTable(
      values.map((row, r) => row.map((v, c) => display(v, formats.get(`${range.top + r}:${range.left + c}`)))),
    );
    copied = { sheet, range, text };
    // Works in every system webview, unlike the asynchronous clipboard API.
    input.value = text || " ";
    input.select();
    document.execCommand("copy");
    input.value = "";
    if (cut) await run({ type: "clear", sheet, range });
    if (cut) copied = null;
  }

  function paste(e: ClipboardEvent) {
    if (editing !== null) return;
    e.preventDefault();
    const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/\r\n?/g, "\n");
    if (copied && (text.trim() === copied.text.trim())) {
      const { sheet: fromSheet, range: from } = copied;
      run({ type: "copy", fromSheet, from, sheet, to: selection });
      corner = {
        row: Math.max(corner.row, active.row + from.bottom - from.top),
        col: Math.max(corner.col, active.col + from.right - from.left),
      };
      return;
    }
    if (!text) return;
    const rows = parseTable(text);
    const { top, left } = selection;
    run({
      type: "set",
      sheet,
      cells: rows.flatMap((row, r) => row.map((raw, c) => ({ row: top + r, col: left + c, raw }))),
    });
  }

  function onkeydown(e: KeyboardEvent) {
    // Composing an accent or a character from another script.
    if (e.isComposing) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const page = Math.max(1, Math.floor(scroll.height / ROW_HEIGHT) - 1);

    if (editing !== null) {
      if (key === "Enter" && !e.altKey) commit(e.shiftKey ? -1 : 1);
      else if (key === "Tab") commit(0, e.shiftKey ? -1 : 1);
      else if (key === "Escape") cancel();
      else return;
      return e.preventDefault();
    }
    const actions: Record<string, () => void> = {
      ArrowUp: () => (mod ? select(0, corner.col, e.shiftKey) : move(-1, 0, e.shiftKey)),
      ArrowDown: () => (mod ? select(info?.rows ?? 0, corner.col, e.shiftKey) : move(1, 0, e.shiftKey)),
      ArrowLeft: () => (mod ? select(corner.row, 0, e.shiftKey) : move(0, -1, e.shiftKey)),
      ArrowRight: () => (mod ? select(corner.row, info?.cols ?? 0, e.shiftKey) : move(0, 1, e.shiftKey)),
      PageUp: () => move(-page, 0, e.shiftKey),
      PageDown: () => move(page, 0, e.shiftKey),
      Home: () => select(mod ? 0 : corner.row, 0, e.shiftKey),
      End: () => select(mod ? (info?.rows ?? 0) : corner.row, info?.cols ?? 0, e.shiftKey),
      Enter: () => move(e.shiftKey ? -1 : 1, 0),
      Tab: () => move(0, e.shiftKey ? -1 : 1),
      F2: () => edit(current?.raw ?? ""),
      Delete: () => run({ type: "clear", sheet, range: selection }),
      Backspace: () => run({ type: "clear", sheet, range: selection }),
    };
    const shortcuts: Record<string, () => void> = {
      z: () => run({ type: e.shiftKey ? "redo" : "undo" }),
      y: () => run({ type: "redo" }),
      b: () => format({ bold: !current?.format.bold }),
      i: () => format({ italic: !current?.format.italic }),
      c: () => copy(false),
      x: () => copy(true),
      a: () => {
        active = { row: 0, col: 0 };
        corner = { row: info?.rows ?? 0, col: info?.cols ?? 0 };
      },
    };
    const action = actions[key] ?? (mod && !e.altKey ? shortcuts[key] : undefined);
    if (!action) return;
    e.preventDefault();
    action();
  }

  function cellAt(e: PointerEvent | MouseEvent) {
    const g = geometry as Geometry;
    const rect = (scroller as HTMLElement).getBoundingClientRect();
    const x = e.clientX - rect.left - HEAD + (scroller?.scrollLeft ?? 0);
    const y = e.clientY - rect.top - ROW_HEIGHT + (scroller?.scrollTop ?? 0);
    return { row: clamp(g.rowAt(Math.floor(y / ROW_HEIGHT)), MAX_ROWS), col: g.colAt(Math.max(0, x), extent.cols) };
  }

  /** Follows the pointer until it is released. */
  function track(e: PointerEvent, onmove: (e: PointerEvent) => void, onend?: () => void) {
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    target.onpointermove = onmove;
    target.onpointerup = target.onpointercancel = () => {
      target.onpointermove = target.onpointerup = target.onpointercancel = null;
      onend?.();
    };
  }

  function onpointerdown(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    const at = cellAt(e);
    if (editing?.startsWith("=") && (pointing || /[=+\-*/^&(;,:<>]\s*$/.test(editing))) {
      const base = pointing?.base ?? editing;
      const point = { base, ...at };
      const insert = (to: { row: number; col: number }) => {
        const range = {
          top: Math.min(at.row, to.row),
          left: Math.min(at.col, to.col),
          bottom: Math.max(at.row, to.row),
          right: Math.max(at.col, to.col),
        };
        editing = base + rangeName(range);
        pointing = point;
      };
      insert(at);
      return track(e, (move) => insert(cellAt(move)));
    }
    if (editing !== null) commit();
    select(at.row, at.col, e.shiftKey);
    track(e, (move) => {
      corner = cellAt(move);
    });
  }

  function startFill(e: PointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    const from = selection;
    track(
      e,
      (move) => {
        const at = cellAt(move);
        const [down, right] = [at.row - from.bottom, at.col - from.right];
        // Fills along one direction, whichever the pointer went further in.
        const vertical = move.clientY - e.clientY >= move.clientX - e.clientX;
        if (vertical) fill = down > 0 ? { ...from, bottom: at.row } : null;
        else fill = right > 0 ? { ...from, right: at.col } : null;
      },
      () => {
        if (fill) {
          run({ type: "copy", fromSheet: sheet, from, sheet, to: fill });
          active = { row: from.top, col: from.left };
          corner = { row: fill.bottom, col: fill.right };
        }
        fill = null;
      },
    );
  }

  function startResize(e: PointerEvent, col: number) {
    e.preventDefault();
    e.stopPropagation();
    const width = geometry?.width(col) ?? 100;
    track(
      e,
      (move) => (resizing = { col, width: Math.max(30, width + move.clientX - e.clientX) }),
      async () => {
        if (resizing) await run({ type: "width", sheet, col, width: Math.round(resizing.width) });
        resizing = null;
      },
    );
  }

  /** The block of filled cells around the active one. */
  async function region(): Promise<api.Range> {
    if (selection.top !== selection.bottom) return { ...selection, bottom: Math.min(selection.bottom, info?.rows ?? 0) };
    const all = await api.table(sheet, { top: 0, left: 0, bottom: MAX_ROWS - 1, right: MAX_COLS - 1 });
    const filled = (r: number, c: number) => (all[r]?.[c] ?? null) !== null;
    const r = { top: active.row, left: active.col, bottom: active.row, right: active.col };
    for (let grew = true; grew; ) {
      grew = false;
      const cols = Array.from({ length: r.right - r.left + 3 }, (_, i) => r.left - 1 + i);
      if (r.top > 0 && cols.some((c) => filled(r.top - 1, c))) grew = !!r.top--;
      if (cols.some((c) => filled(r.bottom + 1, c))) grew = !!++r.bottom;
      const rows = Array.from({ length: r.bottom - r.top + 3 }, (_, i) => r.top - 1 + i);
      if (r.left > 0 && rows.some((n) => filled(n, r.left - 1))) grew = !!r.left--;
      if (rows.some((n) => filled(n, r.right + 1))) grew = !!++r.right;
    }
    return r;
  }

  async function toggleFilter() {
    if (info?.filter) return run({ type: "filter", sheet, filter: null });
    const range = await region();
    if (range.bottom === range.top) return toastError("Coloca el cursor en una tabla con encabezado para filtrarla.");
    await run({ type: "filter", sheet, filter: { range, columns: [] } });
  }

  async function newChart() {
    const range = await region();
    const [width, height] = [460, 280];
    let x = scroll.x + 80;
    let y = scroll.y + 60;
    // Beside the data or below it, if there it can be seen whole.
    const right = geometry!.x(range.right + 1) + 24;
    const below = geometry!.y(range.bottom + 1) + 24;
    if (right + width <= scroll.x + scroll.width) x = right;
    else if (below + height <= scroll.y + scroll.height) y = below;
    chart = { id: 0, kind: "column", title: "", range, x, y, width, height };
  }

  const title = $derived(session.item.name.replace(/\.nxsheet$/, ""));
  async function save(extension: string, content: () => Promise<Uint8Array>) {
    try {
      await queue;
      const saved = await exportFile(`${title}.${extension}`, await content());
      if (saved) toast(`«${saved.name}» exportado`, { label: "Abrir", run: () => openItem(saved).catch(toastError) });
    } catch (e) {
      toastError(e);
    }
  }
  async function toCsv() {
    const rows = await api.table(sheet, { top: 0, left: 0, bottom: MAX_ROWS - 1, right: MAX_COLS - 1 });
    const view = await api.view(sheet, { top: 0, left: 0, bottom: MAX_ROWS - 1, right: MAX_COLS - 1 });
    const formats = new Map(view.map((c) => [`${c.row}:${c.col}`, c.format]));
    // The mark at the start makes Excel read accents correctly.
    const text = rows.map((row, r) => row.map((v, c) => display(v, formats.get(`${r}:${c}`))));
    return new TextEncoder().encode(`\ufeff${toTable(text, ";")}\n`);
  }

  function goTo(e: SubmitEvent) {
    e.preventDefault();
    const range = parseRange(nameText ?? "");
    nameText = null;
    if (!range) return input?.focus();
    select(range.top, range.left);
    corner = { row: range.bottom, col: range.right };
  }

  async function switchTo(index: number) {
    await commit();
    sheet = index;
    select(0, 0);
  }

  const rowCount = $derived(selection.bottom - selection.top + 1);
  const colCount = $derived(selection.right - selection.left + 1);
  const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n.toLocaleString("es")} ${many}`);
  const inSelection = (at: number, from: number, to: number) => at >= from && at <= to;
  const outline = (g: Geometry, r: api.Range) => {
    const bottom = Math.min(r.bottom, extent.rows + 100);
    const right = Math.min(r.right, extent.cols);
    const [x, y] = [g.x(r.left), g.y(r.top)];
    return `left:${x}px;top:${y}px;width:${g.x(right + 1) - x}px;height:${g.y(bottom + 1) - y}px`;
  };
</script>

<EditorFrame {session} home="/sheets">
  {#snippet actions()}
    <Menu
      label="Exportar"
      variant="secondary"
      items={[
        { label: "Excel (.xlsx)", onselect: () => save("xlsx", api.toExcel) },
        { label: "Esta hoja en .csv", onselect: () => save("csv", toCsv) },
      ]}
    >
      {#snippet trigger()}<Download size={15} />Exportar{/snippet}
    </Menu>
  {/snippet}

  {#if failure}
    <p class="failure" role="alert">{failure}</p>
  {:else if book && info && geometry}
    {const f = $derived(current?.format ?? {})}
    <div class="toolbar" role="toolbar" aria-label="Formato">
      <ToolButton label="Deshacer (Ctrl+Z)" icon={Undo2} disabled={!book.canUndo} onclick={() => run({ type: "undo" })} />
      <ToolButton label="Rehacer (Ctrl+Y)" icon={Redo2} disabled={!book.canRedo} onclick={() => run({ type: "redo" })} />
      <i></i>
      <select
        aria-label="Formato de número"
        value={f.number ?? "general"}
        onchange={(e) => {
          format({ number: e.currentTarget.value as api.NumberFormat, decimals: null });
          input?.focus();
        }}
      >
        <option value="general">General</option>
        <option value="number">Número</option>
        <option value="currency">Euros</option>
        <option value="percent">Porcentaje</option>
        <option value="date">Fecha</option>
      </select>
      <ToolButton label="Menos decimales" icon={DecimalsArrowLeft} onclick={() => changeDecimals(-1)} />
      <ToolButton label="Más decimales" icon={DecimalsArrowRight} onclick={() => changeDecimals(1)} />
      <i></i>
      <ToolButton label="Negrita (Ctrl+B)" icon={Bold} pressed={!!f.bold} onclick={() => format({ bold: !f.bold })} />
      <ToolButton label="Cursiva (Ctrl+I)" icon={Italic} pressed={!!f.italic} onclick={() => format({ italic: !f.italic })} />
      <ColorPicker label="Color del texto" icon={Baseline} colors={palette} none="Color automático" value={f.color ?? null} onchange={(color) => format({ color })} />
      <ColorPicker label="Color de fondo" icon={PaintBucket} colors={softPalette} none="Sin fondo" value={f.fill ?? null} onchange={(color) => format({ fill: color })} />
      <i></i>
      <ToolButton label="Alinear a la izquierda" icon={AlignLeft} pressed={f.align === "left"} onclick={() => format({ align: f.align === "left" ? null : "left" })} />
      <ToolButton label="Centrar" icon={AlignCenter} pressed={f.align === "center"} onclick={() => format({ align: f.align === "center" ? null : "center" })} />
      <ToolButton label="Alinear a la derecha" icon={AlignRight} pressed={f.align === "right"} onclick={() => format({ align: f.align === "right" ? null : "right" })} />
      <i></i>
      <Menu
        label="Filas y columnas"
        items={[
          { label: `Insertar ${plural(rowCount, "una fila", "filas")} encima`, onselect: () => run({ type: "rows", sheet, at: selection.top, count: rowCount }) },
          { label: `Insertar ${plural(colCount, "una columna", "columnas")} a la izquierda`, onselect: () => run({ type: "cols", sheet, at: selection.left, count: colCount }) },
          { label: `Eliminar ${plural(rowCount, "la fila", "filas")}`, onselect: () => run({ type: "rows", sheet, at: selection.top, count: -rowCount }) },
          { label: `Eliminar ${plural(colCount, "la columna", "columnas")}`, onselect: () => run({ type: "cols", sheet, at: selection.left, count: -colCount }) },
        ]}
      >
        {#snippet trigger()}<Rows3 size={16} /><ChevronDown size={12} />{/snippet}
      </Menu>
      <ToolButton label="Filtrar" icon={ListFilter} pressed={!!info.filter} onclick={toggleFilter} />
      <ToolButton label="Insertar gráfico" icon={ChartColumn} onclick={newChart} />
    </div>

    <div class="formula">
      <form onsubmit={goTo}>
        <input
          class="name"
          aria-label="Celda activa"
          value={nameText ?? rangeName(selection)}
          onfocus={(e) => {
            nameText = rangeName(selection);
            const box = e.currentTarget;
            tick().then(() => box.select());
          }}
          oninput={(e) => (nameText = e.currentTarget.value)}
          onblur={() => (nameText = null)}
        />
      </form>
      <input
        aria-label="Contenido de la celda"
        spellcheck="false"
        value={editing ?? current?.raw ?? ""}
        onfocus={() => (editing ??= current?.raw ?? "")}
        oninput={(e) => {
          editing = e.currentTarget.value;
          pointing = null;
        }}
        {onkeydown}
      />
    </div>

    <div class="grid" bind:this={scroller}>
      <div class="canvas" style:width="{geometry.x(extent.cols) + HEAD}px">
        <div class="cols">
          <button class="corner" aria-label="Seleccionar todo" onclick={() => {
            active = { row: 0, col: 0 };
            corner = { row: MAX_ROWS - 1, col: MAX_COLS - 1 };
            input?.focus();
          }}></button>
          {#each visible.cols as col (col)}
            <div
              class={["head", { on: inSelection(col, selection.left, selection.right) }]}
              style:left="{geometry.x(col) + HEAD}px"
              style:width="{geometry.width(col)}px"
              role="presentation"
              onpointerdown={(e) => {
                e.preventDefault();
                commit();
                if (!e.shiftKey) active = { row: 0, col };
                corner = { row: MAX_ROWS - 1, col };
              }}
            >
              {columnName(col)}
              <span class="resize" role="presentation" onpointerdown={(e) => startResize(e, col)}></span>
            </div>
          {/each}
        </div>
        <div class="body" style:height="{extent.rows * ROW_HEIGHT}px">
          <div class="rows">
            {#each visible.rows as row (row)}
              <div
                class={["head", { on: inSelection(row, selection.top, selection.bottom), filtered: !!info.filter && info.filter.columns.length > 0 }]}
                style:top="{geometry.y(row)}px"
                role="presentation"
                onpointerdown={(e) => {
                  e.preventDefault();
                  commit();
                  if (!e.shiftKey) active = { row, col: 0 };
                  corner = { row, col: MAX_COLS - 1 };
                }}
              >
                {row + 1}
              </div>
            {/each}
          </div>
          <div class="cells" {onpointerdown} ondblclick={() => editing === null && edit(current?.raw ?? "")} role="grid" tabindex="-1" aria-label={info.name}>
            {#each visible.cols as col (col)}
              <span class="line" style:left="{geometry.x(col + 1) - 1}px"></span>
            {/each}
            {#each visible.rows as row (row)}
              {#each visible.cols as col (col)}
                {const cell = $derived(cells.get(`${row}:${col}`))}
                {#if cell}
                  <div
                    role="gridcell"
                    class={["cell", { bold: cell.format.bold, italic: cell.format.italic, number: typeof cell.value === "number", error: cell.value !== null && typeof cell.value === "object" }]}
                    style:left="{geometry.x(col)}px"
                    style:top="{geometry.y(row)}px"
                    style:width="{geometry.width(col)}px"
                    style:text-align={cell.format.align}
                    style:color={cell.format.color ?? (cell.format.fill ? "#1b1c1f" : undefined)}
                    style:background={cell.format.fill}
                    title={cell.value !== null && typeof cell.value === "object" ? errors[cell.value.error] : undefined}
                  >{display(cell.value, cell.format)}</div>
                {/if}
              {/each}
            {/each}
            <div class="selection" style={outline(geometry, selection)}></div>
            {#if fill}<div class="selection fill" style={outline(geometry, fill)}></div>{/if}
            <div class="active" style={outline(geometry, { top: active.row, left: active.col, bottom: active.row, right: active.col })}></div>
            {#if editing === null && selection.bottom < MAX_ROWS - 1 && selection.right < MAX_COLS - 1}
              <span
                class="handle"
                role="presentation"
                title="Arrastra para rellenar"
                style:left="{geometry.x(selection.right + 1) - 4}px"
                style:top="{geometry.y(selection.bottom + 1) - 4}px"
                onpointerdown={startFill}
              ></span>
            {/if}
            <!-- Always focused, so that typing starts editing and accents and other scripts compose here. -->
            <textarea
              bind:this={input}
              class={{ editing: editing !== null }}
              aria-label="Celda {cellName(active.row, active.col)}"
              spellcheck="false"
              rows="1"
              value={editing ?? ""}
              style:left="{geometry.x(active.col)}px"
              style:top="{geometry.y(active.row)}px"
              style:width="{Math.max(geometry.width(active.col), (editing?.length ?? 0) * 8 + 24)}px"
              oninput={(e) => {
                editing = e.currentTarget.value;
                pointing = null;
              }}
              onpointerdown={(e) => e.stopPropagation()}
              onpaste={paste}
              {onkeydown}
            ></textarea>
            {#if info.filter}
              {#each visible.cols.filter((c) => info.filter && inSelection(c, info.filter.range.left, info.filter.range.right)) as col (col)}
                <div
                  class="filter"
                  role="presentation"
                  style:left="{geometry.x(col + 1) - 24}px"
                  style:top="{geometry.y(info.filter.range.top) + 3}px"
                  onpointerdown={(e) => e.stopPropagation()}
                  ondblclick={(e) => e.stopPropagation()}
                >
                  <FilterButton {sheet} filter={info.filter} {col} onedit={run} />
                </div>
              {/each}
            {/if}
            {#each info.charts as c (c.id)}
              <ChartFrame
                chart={c}
                {sheet}
                {revision}
                onchange={(next) => run({ type: "putChart", sheet, chart: next })}
                onedit={() => (chart = c)}
                ondelete={() => run({ type: "deleteChart", sheet, id: c.id })}
              />
            {/each}
          </div>
        </div>
      </div>
    </div>

    <footer>
      <div class="tabs" role="tablist" aria-label="Hojas">
        {#each book.sheets as s, i (i)}
          <button role="tab" aria-selected={i === sheet} onclick={() => switchTo(i)} ondblclick={() => (renaming = true)}>{s.name}</button>
        {/each}
      </div>
      <ToolButton
        label="Añadir hoja"
        icon={Plus}
        onclick={async () => {
          await commit();
          if (await run({ type: "addSheet" })) switchTo((book?.sheets.length ?? 1) - 1);
        }}
      />
      <Menu
        label="Acciones de la hoja"
        items={[
          { label: "Cambiar nombre", onselect: () => (renaming = true) },
          { label: "Eliminar hoja", disabled: book.sheets.length < 2, onselect: () => run({ type: "deleteSheet", sheet }) },
        ]}
      />
      {#if stats?.count}
        <p>
          Suma: <b>{display(stats.sum)}</b> Media: <b>{display(stats.sum / stats.count, { decimals: 2 })}</b> Números:
          <b>{stats.count}</b>
        </p>
      {/if}
    </footer>
  {/if}
</EditorFrame>

{#if chart}
  <ChartDialog
    {chart}
    {sheet}
    onsave={(next) => {
      run({ type: "putChart", sheet, chart: next });
      chart = null;
    }}
    onclose={() => (chart = null)}
  />
{/if}
{#if renaming && info}
  <NameDialog
    title="Cambiar nombre de la hoja"
    action="Cambiar"
    initial={info.name}
    onsubmit={async (name) => {
      if (name.trim() !== info.name && !(await run({ type: "renameSheet", sheet, name }))) {
        throw "Ese nombre ya existe o no es válido.";
      }
      renaming = false;
    }}
    onclose={() => (renaming = false)}
  />
{/if}

<script lang="ts" module>
  const errors: Record<string, string> = {
    "#DIV/0!": "División entre cero",
    "#VALUE!": "Un valor no es del tipo esperado",
    "#REF!": "Usa celdas u hojas que ya no existen",
    "#NAME?": "Esa función o ese nombre no existe",
    "#N/A": "No se encontró el valor buscado",
    "#NUM!": "El resultado no es un número válido",
    "#CIRC!": "La fórmula depende de sí misma",
    "#ERROR!": "La fórmula está mal escrita",
  };
</script>

<style>
  .failure {
    padding: var(--space-8);
    color: var(--danger);
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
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
  .formula {
    display: flex;
    border-bottom: 1px solid var(--border);
  }
  .formula input {
    width: 100%;
    height: 30px;
    padding: 0 10px;
    border: 0;
    background: none;
    font-size: var(--text-sm);
    outline-offset: -2px;
    user-select: text;
    -webkit-user-select: text;
  }
  .formula .name {
    width: 110px;
    border-right: 1px solid var(--border);
    font-weight: 500;
  }
  .grid {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: auto;
    background: var(--bg);
  }
  .cols {
    position: sticky;
    z-index: 4;
    top: 0;
    height: 26px;
    background: var(--bg-sidebar);
    border-bottom: 1px solid var(--border);
  }
  .corner {
    position: sticky;
    z-index: 1;
    left: 0;
    width: 48px;
    height: 25px;
    border: 0;
    border-right: 1px solid var(--border);
    background: var(--bg-sidebar);
  }
  .body {
    position: relative;
  }
  .rows {
    position: sticky;
    z-index: 3;
    left: 0;
    width: 48px;
    height: 100%;
    border-right: 1px solid var(--border);
    background: var(--bg-sidebar);
  }
  .head {
    position: absolute;
    display: grid;
    place-items: center;
    height: 26px;
    font-size: var(--text-xs);
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
  .rows .head {
    width: 47px;
    border-bottom: 1px solid var(--border);
  }
  .cols .head {
    top: 0;
    height: 25px;
    border-right: 1px solid var(--border);
  }
  .head.on {
    background: var(--bg-active);
    color: var(--text);
  }
  .head.filtered {
    color: var(--app-sheets);
  }
  .resize {
    position: absolute;
    z-index: 1;
    top: 0;
    right: -4px;
    width: 8px;
    height: 100%;
    cursor: col-resize;
  }
  .cells {
    position: absolute;
    inset: 0 0 0 48px;
    overflow: hidden;
    outline: none;
    background: linear-gradient(transparent 25px, var(--border) 25px) 0 0 / 100% 26px;
    cursor: cell;
  }
  .line {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--border);
  }
  .cell {
    position: absolute;
    height: 26px;
    padding: 0 6px;
    border: solid var(--border);
    border-width: 0 1px 1px 0;
    font-size: var(--text-sm);
    line-height: 25px;
    white-space: pre;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .number {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .bold {
    font-weight: 650;
  }
  .italic {
    font-style: italic;
  }
  .error {
    color: var(--danger);
  }
  .selection {
    position: absolute;
    border: 1px solid var(--app-sheets);
    background: color-mix(in srgb, var(--app-sheets) 9%, transparent);
    pointer-events: none;
  }
  .fill {
    border-style: dashed;
    background: none;
  }
  .active {
    position: absolute;
    border: 2px solid var(--app-sheets);
    pointer-events: none;
  }
  .handle {
    position: absolute;
    z-index: 1;
    width: 8px;
    height: 8px;
    border: 1px solid var(--bg);
    background: var(--app-sheets);
    cursor: crosshair;
  }
  textarea {
    position: absolute;
    height: 26px;
    padding: 4px 5px;
    border: 2px solid var(--app-sheets);
    font: inherit;
    font-size: var(--text-sm);
    line-height: 15px;
    white-space: pre;
    background: var(--bg);
    color: var(--text);
    resize: none;
    outline: none;
    overflow: hidden;
    opacity: 0;
    pointer-events: none;
    user-select: text;
    -webkit-user-select: text;
  }
  textarea.editing {
    z-index: 2;
    opacity: 1;
    pointer-events: auto;
  }
  .filter {
    position: absolute;
    z-index: 1;
  }
  footer {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    height: 38px;
    padding: 0 var(--space-3);
    border-top: 1px solid var(--border);
  }
  .tabs {
    display: flex;
    gap: 2px;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .tabs button {
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--text-muted);
    font-size: var(--text-sm);
    font-weight: 500;
    white-space: nowrap;
  }
  .tabs [aria-selected="true"] {
    background: var(--bg-active);
    color: var(--text);
  }
  footer p {
    margin-left: auto;
    font-size: var(--text-xs);
    color: var(--text-muted);
    white-space: nowrap;
  }
  footer b {
    margin-right: 10px;
    font-weight: 600;
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }
</style>
