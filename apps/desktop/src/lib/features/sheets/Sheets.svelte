<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import AlignCenter from "@lucide/svelte/icons/align-center";
  import AlignLeft from "@lucide/svelte/icons/align-left";
  import AlignRight from "@lucide/svelte/icons/align-right";
  import ArrowDownAZ from "@lucide/svelte/icons/arrow-down-a-z";
  import ArrowUpAZ from "@lucide/svelte/icons/arrow-up-a-z";
  import Baseline from "@lucide/svelte/icons/baseline";
  import Bold from "@lucide/svelte/icons/bold";
  import ChartColumn from "@lucide/svelte/icons/chart-column";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronUp from "@lucide/svelte/icons/chevron-up";
  import DecimalsArrowLeft from "@lucide/svelte/icons/decimals-arrow-left";
  import DecimalsArrowRight from "@lucide/svelte/icons/decimals-arrow-right";
  import Download from "@lucide/svelte/icons/download";
  import Grid2x2 from "@lucide/svelte/icons/grid-2x2";
  import Italic from "@lucide/svelte/icons/italic";
  import ListFilter from "@lucide/svelte/icons/list-filter";
  import PaintBucket from "@lucide/svelte/icons/paint-bucket";
  import Paintbrush from "@lucide/svelte/icons/paintbrush";
  import Plus from "@lucide/svelte/icons/plus";
  import Redo2 from "@lucide/svelte/icons/redo-2";
  import RemoveFormatting from "@lucide/svelte/icons/remove-formatting";
  import Rows3 from "@lucide/svelte/icons/rows-3";
  import Search from "@lucide/svelte/icons/search";
  import Sigma from "@lucide/svelte/icons/sigma";
  import Snowflake from "@lucide/svelte/icons/snowflake";
  import SquareFunction from "@lucide/svelte/icons/square-function";
  import Strikethrough from "@lucide/svelte/icons/strikethrough";
  import Table2 from "@lucide/svelte/icons/table-2";
  import TableCellsMerge from "@lucide/svelte/icons/table-cells-merge";
  import Underline from "@lucide/svelte/icons/underline";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import WrapText from "@lucide/svelte/icons/wrap-text";
  import X from "@lucide/svelte/icons/x";
  import { inkOn, mix } from "$lib/colors";
  import Button from "$lib/design-system/Button.svelte";
  import ColorPicker from "$lib/design-system/ColorPicker.svelte";
  import ContextMenu, { type ContextItem, type ContextMenuState } from "$lib/design-system/ContextMenu.svelte";
  import Menu from "$lib/design-system/Menu.svelte";
  import Popover from "$lib/design-system/Popover.svelte";
  import Ribbon from "$lib/design-system/Ribbon.svelte";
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
  import { enclosing, functions, suggest } from "./functions";
  import { Geometry, ROW_HEIGHT } from "./geometry";
  import { displayIn, fitHeight, fitWidth, TEXT_SIZE, textWidth } from "./measure";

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
  let resizing = $state<{ axis: "widths" | "heights"; at: number; size: number } | null>(null);
  let chart = $state<api.Chart | null>(null);
  let renaming = $state(false);
  let menu = $state.raw<ContextMenuState | null>(null);
  let find = $state<{ text: string; by: string } | null>(null);
  /** Format to give to the next selection. */
  let brush = $state.raw<api.Format | null>(null);
  /** Which of the suggested functions is marked. */
  let marked = $state(0);
  let nameText = $state<string | null>(null);

  let scroller = $state<HTMLDivElement>();
  let input = $state<HTMLTextAreaElement>();
  let scroll = $state({ x: 0, y: 0, width: 0, height: 0 });
  /** Size of the grid in rows and columns. It grows when scrolling to the end. */
  let extent = $state({ rows: 200, cols: 26 });

  const info = $derived(book?.sheets[sheet]);
  const geometry = $derived.by(() => {
    if (!info) return null;
    if (!resizing) return new Geometry(info);
    const { axis, at, size } = resizing;
    return new Geometry({ ...info, [axis]: [...info[axis].filter(([i]) => i !== at), [at, size]] });
  });
  const [frozenRows, frozenCols] = $derived(info?.frozen ?? [0, 0]);
  /** Size of the part that stays in view. */
  const fixedArea = $derived({ width: geometry?.x(frozenCols) ?? 0, height: geometry?.y(frozenRows) ?? 0 });

  const mergeAt = (row: number, col: number) =>
    info?.merges.find((m) => m.top <= row && row <= m.bottom && m.left <= col && col <= m.right);
  const selection = $derived.by<api.Range>(() => {
    let range = {
      top: Math.min(active.row, corner.row),
      left: Math.min(active.col, corner.col),
      bottom: Math.max(active.row, corner.row),
      right: Math.max(active.col, corner.col),
    };
    // Joined cells are selected whole, which can reach others in turn.
    for (let grew = true; grew; ) {
      grew = false;
      for (const m of info?.merges ?? []) {
        if (m.top > range.bottom || m.bottom < range.top || m.left > range.right || m.right < range.left) continue;
        const next = {
          top: Math.min(m.top, range.top),
          left: Math.min(m.left, range.left),
          bottom: Math.max(m.bottom, range.bottom),
          right: Math.max(m.right, range.right),
        };
        grew ||= next.top < range.top || next.left < range.left || next.bottom > range.bottom || next.right > range.right;
        range = next;
      }
    }
    return range;
  });
  /** The active cell, whole if it is made of joined ones. */
  const activeArea = $derived(
    mergeAt(active.row, active.col) ?? { top: active.row, left: active.col, bottom: active.row, right: active.col },
  );
  const single = $derived.by(() => {
    const m = activeArea;
    return m.top === selection.top && m.bottom === selection.bottom && m.left === selection.left && m.right === selection.right;
  });
  /** The selection is one cell made of joined ones. */
  const merged = $derived(single && (activeArea.top !== activeArea.bottom || activeArea.left !== activeArea.right));
  const current = $derived(cells.get(`${active.row}:${active.col}`));
  const visible = $derived.by(() => {
    if (!geometry) return { rows: [], cols: [] };
    const first = Math.max(0, geometry.indexAt(scroll.y, extent.rows) - 4);
    const last = Math.min(extent.rows - 1, geometry.indexAt(scroll.y + scroll.height, extent.rows) + 4);
    const rows = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => geometry.rowAt(first + i));
    const left = Math.max(0, geometry.colAt(scroll.x, extent.cols) - 1);
    const right = Math.min(extent.cols - 1, geometry.colAt(scroll.x + scroll.width, extent.cols) + 1);
    return {
      rows: rows.filter((r) => r < MAX_ROWS),
      cols: Array.from({ length: Math.max(0, right - left + 1) }, (_, i) => left + i),
    };
  });
  /** Long texts continue over the empty cells beside them. */
  function spill(g: Geometry, { row, col, raw, value, format: f }: api.Cell) {
    const own = g.width(col);
    if (typeof value !== "string" || f.wrap || raw.includes("\n") || (f.align && f.align !== "left")) return own;
    const needed = textWidth(value, f);
    let width = own;
    for (let next = col + 1; width < needed && next < extent.cols; next++) {
      if (cells.has(`${row}:${next}`) || mergeAt(row, next) || next === frozenCols) break;
      width += g.width(next);
    }
    return width;
  }
  const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);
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
        // Back to the cells after using a tool, unless its panel is still open.
        const at = document.activeElement;
        if (!at || at === document.body || (at.closest("[role=tabpanel]") && !at.closest("[popover]"))) {
          input?.focus({ preventScroll: true });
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
      if (scroll.y + scroll.height > geometry.y(extent.rows - 20)) extent.rows = Math.min(MAX_ROWS, extent.rows + 200);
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
    // The part that stays in view can be far from the rest.
    const parts: api.Range[] = [{ top, left, bottom, right }];
    if (frozenRows && top > 0) parts.push({ top: 0, left, bottom: frozenRows - 1, right });
    if (frozenCols && left > 0) parts.push({ top, left: 0, bottom, right: frozenCols - 1 });
    if (frozenRows && frozenCols) parts.push({ top: 0, left: 0, bottom: frozenRows - 1, right: frozenCols - 1 });
    Promise.all(parts.map((p) => api.view(sheet, p))).then((lists) => {
      if (latest) cells = new Map(lists.flat().map((c) => [`${c.row}:${c.col}`, c]));
    }, toastError);
    return () => (latest = false);
  });

  /** Sum, average and count of the selected numbers. */
  let stats = $state<{ count: number; sum: number } | null>(null);
  $effect(() => {
    void revision;
    stats = null;
    if (!book || single) return;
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

  /** Column where a row began to be filled with Tab, until the selection moves in another way. */
  let rowStart: number | null = null;
  function select(row: number, col: number, extend = false) {
    rowStart = null;
    const m = extend ? undefined : mergeAt(clamp(row, MAX_ROWS), clamp(col, MAX_COLS));
    const to = { row: m?.top ?? clamp(row, MAX_ROWS), col: m?.left ?? clamp(col, MAX_COLS) };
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
      const [x, y, w, h] = [g.x(col), g.y(row), g.width(col), g.height(row)];
      const { clientWidth, clientHeight, scrollLeft, scrollTop } = element;
      const { width, height } = fixedArea;
      if (row >= frozenRows) {
        if (y - height < scrollTop) element.scrollTop = y - height;
        else if (y + h + ROW_HEIGHT > scrollTop + clientHeight) element.scrollTop = y + h + ROW_HEIGHT - clientHeight;
      }
      if (col >= frozenCols) {
        if (x - width < scrollLeft) element.scrollLeft = x - width;
        else if (x + w + HEAD > scrollLeft + clientWidth) element.scrollLeft = Math.min(x - width, x + w + HEAD - clientWidth);
      }
    });
  }

  /** Moves over visible rows only. */
  function move(rows: number, cols: number, extend = false) {
    if (!geometry) return;
    const m = extend ? undefined : mergeAt(active.row, active.col);
    // Leaves joined cells by the side it moves to.
    const from = extend ? corner : { row: (rows > 0 && m?.bottom) || active.row, col: (cols > 0 && m?.right) || active.col };
    select(geometry.rowAt(Math.max(0, geometry.index(from.row) + rows)), from.col + cols, extend);
  }

  async function jump(down: number, right: number, extend: boolean) {
    await queue;
    const from = extend ? corner : active;
    // Rows hidden by a filter are skipped, because the edge of the data is what matters.
    const [row, col] = await api.edge(sheet, from.row, from.col, down, right);
    select(row, col, extend);
  }

  function edit(text: string) {
    editing = text;
    marked = 0;
    pointing = null;
    tick().then(() => input?.setSelectionRange(text.length, text.length));
  }

  function oninput(e: Event & { currentTarget: HTMLInputElement | HTMLTextAreaElement }) {
    editing = e.currentTarget.value;
    marked = 0;
    pointing = null;
  }

  async function commit(rows = 0, cols = 0) {
    if (editing !== null) {
      const raw = editing;
      editing = null;
      pointing = null;
      if (raw !== (current?.raw ?? "")) {
        const at = { ...active };
        run({ type: "set", sheet, cells: [{ ...at, raw }] });
        if (current?.format.wrap || raw.includes("\n")) fitRows(at.row, at.row);
      }
    }
    if (input) input.value = "";
    if (rows || cols) move(rows, cols);
    else input?.focus({ preventScroll: true });
  }

  function tab(by: 1 | -1) {
    const from = rowStart ?? active.col;
    commit(0, by);
    rowStart = from;
  }
  /** After filling a row with Tab, goes to the start of the next one. */
  const enter = (by: 1 | -1) => commit(by, by > 0 && rowStart !== null ? rowStart - active.col : 0);

  function cancel() {
    editing = null;
    pointing = null;
    if (input) input.value = "";
    input?.focus({ preventScroll: true });
  }

  const format = (format: api.FormatPatch, range = selection) => run({ type: "format", sheet, range, format });
  const formatOf = (range: api.Range, format: api.FormatPatch): api.Edit => ({ type: "format", sheet, range, format });

  /** Grows or shrinks rows to their text, unless they are too many to measure. */
  async function fitRows(top: number, bottom: number) {
    await queue;
    bottom = Math.min(bottom, info?.rows ?? 0);
    if (!geometry || bottom < top || bottom - top > 500) return;
    const list = await api.view(sheet, { top, bottom, left: 0, right: MAX_COLS - 1 });
    const g = geometry;
    const sizes = Array.from({ length: bottom - top + 1 }, (_, i): [number, number | null] => {
      return [top + i, fitHeight(list.filter((c) => c.row === top + i && !mergeAt(c.row, c.col)), (col) => g.width(col))];
    });
    await run({ type: "heights", sheet, sizes });
  }
  async function fitCols(cols: number[]) {
    await queue;
    const list = await api.view(sheet, { top: 0, bottom: MAX_ROWS - 1, left: cols[0], right: cols[cols.length - 1] });
    const sizes = cols.map((col): [number, number | null] => [col, fitWidth(list.filter((c) => c.col === col && !mergeAt(c.row, c.col)))]);
    await run({ type: "widths", sheet, sizes });
  }
  /** A text size or line breaks change how high the rows must be. */
  async function formatText(patch: api.FormatPatch) {
    const { top, bottom } = selection;
    await format(patch);
    await fitRows(top, bottom);
  }

  const borders: { label: string; edits: (r: api.Range) => api.Edit[] }[] = [
    { label: "Todos los bordes", edits: (r) => [formatOf(r, { bordersOn: 15 })] },
    {
      label: "Borde exterior",
      edits: (r) => [
        formatOf({ ...r, bottom: r.top }, { bordersOn: 1 }),
        formatOf({ ...r, left: r.right }, { bordersOn: 2 }),
        formatOf({ ...r, top: r.bottom }, { bordersOn: 4 }),
        formatOf({ ...r, right: r.left }, { bordersOn: 8 }),
      ],
    },
    { label: "Entre filas", edits: (r) => [formatOf(r, { bordersOn: 4 })] },
    { label: "Solo debajo", edits: (r) => [formatOf({ ...r, top: r.bottom }, { bordersOn: 4 })] },
    { label: "Sin bordes", edits: (r) => [formatOf(r, { bordersOff: 15 })] },
  ];
  const tableColors = [
    { label: "Azul", color: "#2a5fd0" },
    { label: "Verde", color: "#1f8a54" },
    { label: "Naranja", color: "#c2571a" },
    { label: "Violeta", color: "#6d4bc3" },
    { label: "Turquesa", color: "#0f7f8c" },
    { label: "Rosa", color: "#b82f6b" },
    { label: "Dorado", color: "#a87900" },
    { label: "Negro", color: "#1b1c1f" },
  ];
  async function styleTable(color: string) {
    const range = await region();
    const edits: api.Edit[] = [{ type: "table", sheet, range, color, ink: inkOn(color), stripe: mix("#ffffff", color, 0.12) }];
    if (range.bottom > range.top) edits.push({ type: "filter", sheet, filter: { range, columns: [] } });
    if (await run({ type: "batch", edits })) {
      select(range.top, range.left);
      corner = { row: range.bottom, col: range.right };
    }
  }

  /** Applies the copied format, once. */
  function paint() {
    if (!brush) return;
    const { borders: sides = 0, ...rest } = brush;
    const plain = { bold: false, italic: false, underline: false, strike: false, wrap: false, size: null, align: null, color: null, fill: null };
    format({ ...plain, number: "general", decimals: null, currency: null, ...rest, bordersOn: sides, bordersOff: 15 });
    brush = null;
  }

  /** Sums what is above or at the left, or each column when several cells are selected. */
  async function sum() {
    await commit();
    const { top, left, bottom, right } = selection;
    if (!single) {
      const last = Math.min(bottom, info?.rows ?? bottom);
      const cols = Array.from({ length: right - left + 1 }, (_, i) => left + i);
      const added = cols.map((col) => ({ row: last + 1, col, raw: `=SUMA(${rangeName({ top, left: col, bottom: last, right: col })})` }));
      await run({ type: "set", sheet, cells: added });
      return select(last + 1, left);
    }
    const { row, col } = active;
    const runLength = (values: api.Value[]) => values.length - 1 - values.findLastIndex((v) => typeof v !== "number");
    const above = row ? runLength((await api.table(sheet, { top: 0, bottom: row - 1, left: col, right: col })).map((r) => r[0])) : 0;
    const beside = col ? runLength((await api.table(sheet, { top: row, bottom: row, left: 0, right: col - 1 }))[0] ?? []) : 0;
    if (above) edit(`=SUMA(${rangeName({ top: row - above, bottom: row - 1, left: col, right: col })})`);
    else if (beside) edit(`=SUMA(${rangeName({ top: row, bottom: row, left: col - beside, right: col - 1 })})`);
    else edit("=SUMA(");
  }

  /** Sorts the table around the cursor by its column, leaving its header in place. */
  async function sort(descending: boolean) {
    const { col } = active;
    const range = await region();
    const [first] = await api.table(sheet, { ...range, bottom: range.top });
    const head = first?.every((v) => typeof v === "string" || v === null) && range.bottom > range.top;
    await run({ type: "sort", sheet, range: head ? { ...range, top: range.top + 1 } : range, col, descending });
  }

  // ---- Find

  let matches = $state.raw<{ row: number; col: number; raw: string }[]>([]);
  $effect(() => {
    void revision;
    const needle = find?.text.toLocaleLowerCase("es");
    if (!needle) return void (matches = []);
    const of = sheet;
    let latest = true;
    api.view(of, { top: 0, left: 0, bottom: MAX_ROWS - 1, right: MAX_COLS - 1 }).then((list) => {
      if (!latest) return;
      matches = list.filter((c) => [c.raw, display(c.value, c.format)].some((t) => t.toLocaleLowerCase("es").includes(needle)));
    }, toastError);
    return () => (latest = false);
  });
  function goToMatch(back: boolean) {
    const after = (m: { row: number; col: number }) => m.row - active.row || m.col - active.col;
    const next = back
      ? (matches.findLast((m) => after(m) < 0) ?? matches.at(-1))
      : (matches.find((m) => after(m) > 0) ?? matches[0]);
    if (!next) return;
    const { row, col } = next;
    active = corner = { row, col };
    reveal(next);
  }
  async function replaceMatches(all: boolean) {
    if (!find) return;
    const { text, by } = find;
    const pattern = new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const list = all ? matches : matches.filter((m) => m.row === active.row && m.col === active.col);
    const changed = list.map(({ row, col, raw }) => ({ row, col, raw: raw.replace(pattern, () => by) })).filter((c, i) => c.raw !== list[i].raw);
    if (changed.length) await run({ type: "set", sheet, cells: changed });
    if (!all) goToMatch(false);
    else toast(changed.length === 1 ? "1 celda cambiada" : `${changed.length} celdas cambiadas`);
  }
  function closeFind() {
    find = null;
    input?.focus({ preventScroll: true });
  }

  const escapeFind = (e: KeyboardEvent) => e.key === "Escape" && closeFind();

  // ---- Help with formulas

  const help = $derived(editing !== null && !pointing ? suggest(editing) : { typed: "", list: [] });
  const hint = $derived(editing !== null && !help.list.length ? enclosing(editing) : undefined);
  function accept(name: string) {
    if (editing === null) return;
    const text = `${editing.slice(0, editing.length - help.typed.length)}${name}(`;
    edit(text);
    tick().then(() => input?.focus({ preventScroll: true }));
  }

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

  function pasteCopied({ sheet: fromSheet, range: from }: { sheet: number; range: api.Range }) {
    run({ type: "copy", fromSheet, from, sheet, to: selection });
    corner = {
      row: Math.max(corner.row, active.row + from.bottom - from.top),
      col: Math.max(corner.col, active.col + from.right - from.left),
    };
  }

  function paste(e: ClipboardEvent) {
    if (editing !== null) return;
    e.preventDefault();
    const text = (e.clipboardData?.getData("text/plain") ?? "").replace(/\r\n?/g, "\n");
    if (copied && (text.trim() === copied.text.trim())) {
      return pasteCopied(copied);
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
      if (help.list.length && (key === "ArrowDown" || key === "ArrowUp")) {
        marked = (marked + (key === "ArrowDown" ? 1 : -1) + help.list.length) % help.list.length;
        return e.preventDefault();
      }
      if (help.list.length && key === "Tab") {
        accept(help.list[Math.min(marked, help.list.length - 1)].name);
        return e.preventDefault();
      }
      if (key === "Enter" && !e.altKey) enter(e.shiftKey ? -1 : 1);
      else if (key === "Tab") tab(e.shiftKey ? -1 : 1);
      else if (key === "Escape") cancel();
      else return;
      return e.preventDefault();
    }
    const actions: Record<string, () => void> = {
      ArrowUp: () => (mod ? jump(-1, 0, e.shiftKey) : move(-1, 0, e.shiftKey)),
      ArrowDown: () => (mod ? jump(1, 0, e.shiftKey) : move(1, 0, e.shiftKey)),
      ArrowLeft: () => (mod ? jump(0, -1, e.shiftKey) : move(0, -1, e.shiftKey)),
      ArrowRight: () => (mod ? jump(0, 1, e.shiftKey) : move(0, 1, e.shiftKey)),
      PageUp: () => (mod ? switchTo(Math.max(0, sheet - 1)) : move(-page, 0, e.shiftKey)),
      PageDown: () => (mod ? switchTo(Math.min((book?.sheets.length ?? 1) - 1, sheet + 1)) : move(page, 0, e.shiftKey)),
      Home: () => select(mod ? 0 : corner.row, 0, e.shiftKey),
      End: () => select(mod ? (info?.rows ?? 0) : corner.row, info?.cols ?? 0, e.shiftKey),
      Enter: () => enter(e.shiftKey ? -1 : 1),
      Tab: () => tab(e.shiftKey ? -1 : 1),
      F2: () => edit(current?.raw ?? ""),
      Delete: () => run({ type: "clear", sheet, range: selection }),
      Backspace: () => run({ type: "clear", sheet, range: selection }),
      Escape: () => (brush = null),
    };
    const shortcuts: Record<string, () => void> = {
      z: () => run({ type: e.shiftKey ? "redo" : "undo" }),
      y: () => run({ type: "redo" }),
      b: () => format({ bold: !current?.format.bold }),
      i: () => format({ italic: !current?.format.italic }),
      u: () => format({ underline: !current?.format.underline }),
      d: () => run({ type: "copy", fromSheet: sheet, from: { ...selection, bottom: selection.top }, sheet, to: selection }),
      r: () => run({ type: "copy", fromSheet: sheet, from: { ...selection, right: selection.left }, sheet, to: selection }),
      f: () => (find ??= { text: "", by: "" }),
      ";": () => run({ type: "set", sheet, cells: [{ ...active, raw: new Date().toLocaleDateString("es") }] }),
      "\\": () => run({ type: "clearFormat", sheet, range: selection }),
      c: () => copy(false),
      x: () => copy(true),
      a: () => {
        active = { row: 0, col: 0 };
        corner = { row: info?.rows ?? 0, col: info?.cols ?? 0 };
      },
    };
    // Digits and signs move with Shift on each keyboard, so these go by the place of the key.
    const byCode: Record<string, () => void> = {
      Digit1: () => format({ number: "number", decimals: null }),
      Digit3: () => format({ number: "date", decimals: null }),
      Digit4: () => format({ number: "currency", decimals: null }),
      Digit5: () => format({ number: "percent", decimals: null }),
      KeyL: toggleFilter,
    };
    const whole = selection.top === 0 && selection.bottom === MAX_ROWS - 1 ? "cols" : "rows";
    const at = whole === "cols" ? selection.left : selection.top;
    const count = whole === "cols" ? colCount : rowCount;
    let action = actions[key] ?? (mod && !e.altKey && !(e.shiftKey && byCode[e.code]) ? shortcuts[key] : undefined);
    if (mod && e.shiftKey) action ??= byCode[e.code];
    if (mod && key === "+") action = () => run({ type: whole, sheet, at, count });
    if (mod && key === "-") action = () => run({ type: whole, sheet, at, count: -count });
    if (e.altKey && (key === "=" || e.code === "Equal")) action = sum;
    if (key === " " && mod) {
      action = () => {
        active = { row: 0, col: selection.left };
        corner = { row: MAX_ROWS - 1, col: selection.right };
      };
    } else if (key === " " && e.shiftKey) {
      action = () => {
        active = { row: selection.top, col: 0 };
        corner = { row: selection.bottom, col: MAX_COLS - 1 };
      };
    }
    if (!action) return;
    e.preventDefault();
    action();
  }

  function cellAt(e: PointerEvent | MouseEvent) {
    const g = geometry as Geometry;
    const rect = (scroller as HTMLElement).getBoundingClientRect();
    // The part that stays in view does not scroll.
    let x = e.clientX - rect.left - HEAD;
    let y = e.clientY - rect.top - ROW_HEIGHT;
    if (x > fixedArea.width) x += scroller?.scrollLeft ?? 0;
    if (y > fixedArea.height) y += scroller?.scrollTop ?? 0;
    return { row: clamp(g.rowAt(g.indexAt(Math.max(0, y), extent.rows)), MAX_ROWS), col: g.colAt(Math.max(0, x), extent.cols) };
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
    track(
      e,
      (move) => {
        corner = cellAt(move);
      },
      paint,
    );
  }

  function selectWhole(e: PointerEvent, axis: "rows" | "cols", at: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    commit();
    const from = axis === "cols" ? { row: 0, col: at } : { row: at, col: 0 };
    if (!e.shiftKey) active = from;
    const to = (row: number, col: number) => (axis === "cols" ? { row: MAX_ROWS - 1, col } : { row, col: MAX_COLS - 1 });
    corner = to(at, at);
    track(
      e,
      (move) => {
        const { row, col } = cellAt(move);
        corner = to(row, col);
      },
      paint,
    );
  }

  /** Right click on the cells or on a header, which selects what it is on first. */
  function oncontextmenu(e: MouseEvent, axis?: "rows" | "cols", at = 0) {
    // Charts have their own menu.
    if ((e.target as Element).closest(".frame")) return;
    e.preventDefault();
    commit();
    const { row, col } = axis ? { row: axis === "rows" ? at : 0, col: axis === "cols" ? at : 0 } : cellAt(e);
    const covers = (r: api.Range) => (axis === "cols" || inSelection(row, r.top, r.bottom)) && (axis === "rows" || inSelection(col, r.left, r.right));
    const whole = axis === "rows" ? selection.right === MAX_COLS - 1 : axis === "cols" ? selection.bottom === MAX_ROWS - 1 : true;
    if (!covers(selection) || !whole) {
      active = { row, col };
      corner = { row: axis === "cols" ? MAX_ROWS - 1 : row, col: axis === "rows" ? MAX_COLS - 1 : col };
    }
    const clear = () => run({ type: "clear", sheet, range: selection });
    const items: ContextItem[] = [
      { label: "Cortar", keys: "Ctrl+X", onselect: () => copy(true) },
      { label: "Copiar", keys: "Ctrl+C", onselect: () => copy(false) },
      { label: "Pegar lo copiado aquí", disabled: !copied, onselect: () => copied && pasteCopied(copied) },
      "-",
    ];
    if (axis !== "cols") items.push(...rowActions.map((a) => ({ label: a.label(), onselect: a.run })));
    if (axis !== "rows") items.push(...colActions.map((a) => ({ label: a.label(), onselect: a.run })));
    items.push("-", { label: "Borrar contenido", keys: "Supr", onselect: clear });
    items.push({ label: "Borrar formato", keys: "Ctrl+\\", onselect: () => run({ type: "clearFormat", sheet, range: selection }) });
    if (axis === "cols") items.push("-", { label: "Ajustar el ancho al texto", onselect: () => fitCols(chosen("cols", at)) });
    if (axis === "rows") items.push("-", { label: "Ajustar la altura al texto", onselect: () => fitRows(selection.top, selection.bottom) });
    if (!axis) {
      items.push("-", { label: "Ordenar de menor a mayor", onselect: () => sort(false) }, { label: "Ordenar de mayor a menor", onselect: () => sort(true) });
    }
    menu = { x: e.clientX, y: e.clientY, items };
  }
  const rowActions = [
    { label: () => `Insertar ${plural(rowCount, "una fila", "filas")} encima`, run: () => run({ type: "rows", sheet, at: selection.top, count: rowCount }) },
    { label: () => `Insertar ${plural(rowCount, "una fila", "filas")} debajo`, run: () => run({ type: "rows", sheet, at: selection.bottom + 1, count: rowCount }) },
    { label: () => `Eliminar ${plural(rowCount, "la fila", "filas")}`, run: () => run({ type: "rows", sheet, at: selection.top, count: -rowCount }) },
  ];
  const colActions = [
    { label: () => `Insertar ${plural(colCount, "una columna", "columnas")} a la izquierda`, run: () => run({ type: "cols", sheet, at: selection.left, count: colCount }) },
    { label: () => `Insertar ${plural(colCount, "una columna", "columnas")} a la derecha`, run: () => run({ type: "cols", sheet, at: selection.right + 1, count: colCount }) },
    { label: () => `Eliminar ${plural(colCount, "la columna", "columnas")}`, run: () => run({ type: "cols", sheet, at: selection.left, count: -colCount }) },
  ];
  /** The selected rows or columns, if `at` is one of them and they are selected whole. */
  function chosen(axis: "rows" | "cols", at: number): number[] {
    const [from, to, whole] =
      axis === "rows"
        ? [selection.top, selection.bottom, selection.right === MAX_COLS - 1]
        : [selection.left, selection.right, selection.bottom === MAX_ROWS - 1];
    if (!whole || !inSelection(at, from, to) || to - from > 1000) return [at];
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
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

  function startResize(e: PointerEvent, axis: "widths" | "heights", at: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const wide = axis === "widths";
    const size = (wide ? geometry?.width(at) : geometry?.height(at)) ?? 0;
    track(
      e,
      (move) => {
        const by = wide ? move.clientX - e.clientX : move.clientY - e.clientY;
        resizing = { axis, at, size: Math.max(wide ? 30 : 16, size + by) };
      },
      async () => {
        if (resizing) {
          const next = Math.round(resizing.size);
          await run({ type: axis, sheet, sizes: chosen(wide ? "cols" : "rows", at).map((i) => [i, next]) });
        }
        resizing = null;
      },
    );
  }

  /** The block of filled cells around the active one. */
  async function region(): Promise<api.Range> {
    if (!single && selection.top !== selection.bottom) return { ...selection, bottom: Math.min(selection.bottom, info?.rows ?? 0) };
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

  const sheetActions = () => {
    const last = (book?.sheets.length ?? 1) - 1;
    const moveTo = async (to: number) => {
      const from = sheet;
      await commit();
      if (await run({ type: "moveSheet", sheet: from, to })) sheet = to;
    };
    return [
      { label: "Cambiar nombre", onselect: () => (renaming = true) },
      {
        label: "Duplicar hoja",
        onselect: async () => {
          await commit();
          if (await run({ type: "copySheet", sheet })) switchTo(sheet + 1);
        },
      },
      { label: "Mover a la izquierda", disabled: sheet === 0, onselect: () => moveTo(sheet - 1) },
      { label: "Mover a la derecha", disabled: sheet === last, onselect: () => moveTo(sheet + 1) },
      { label: "Eliminar hoja", disabled: last === 0, onselect: () => run({ type: "deleteSheet", sheet }) },
    ];
  };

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

{#snippet fixed()}
  <ToolButton label="Deshacer (Ctrl+Z)" icon={Undo2} disabled={!book?.canUndo} onclick={() => run({ type: "undo" })} />
  <ToolButton label="Rehacer (Ctrl+Y)" icon={Redo2} disabled={!book?.canRedo} onclick={() => run({ type: "redo" })} />
{/snippet}

{#snippet homeTools()}
  {const f = $derived(current?.format ?? {})}
  <select
    class="kind"
    aria-label="Formato de número"
    value={f.number === "currency" && f.currency ? `currency:${f.currency}` : (f.number ?? "general")}
    onchange={(e) => {
      const [number, currency = null] = e.currentTarget.value.split(":");
      format({ number: number as api.NumberFormat, decimals: null, currency });
    }}
  >
    <option value="general">General</option>
    <option value="number">Número</option>
    <option value="currency">Euros</option>
    <option value="currency:USD">Dólares</option>
    <option value="currency:GBP">Libras</option>
    <option value="currency:MXN">Pesos mexicanos</option>
    <option value="percent">Porcentaje</option>
    <option value="date">Fecha</option>
  </select>
  <ToolButton label="Menos decimales" icon={DecimalsArrowLeft} onclick={() => changeDecimals(-1)} />
  <ToolButton label="Más decimales" icon={DecimalsArrowRight} onclick={() => changeDecimals(1)} />
  <i></i>
  <select aria-label="Tamaño del texto" value={String(f.size ?? TEXT_SIZE)} onchange={(e) => formatText({ size: Number(e.currentTarget.value) })}>
    {#each [...new Set([9, 10, 11, 12, TEXT_SIZE, 14, 16, 18, 20, 24, 28, 36, 48, f.size ?? TEXT_SIZE])].sort((a, b) => a - b) as size (size)}
      <option value={String(size)}>{size}</option>
    {/each}
  </select>
  <ToolButton label="Negrita (Ctrl+B)" icon={Bold} pressed={!!f.bold} onclick={() => format({ bold: !f.bold })} />
  <ToolButton label="Cursiva (Ctrl+I)" icon={Italic} pressed={!!f.italic} onclick={() => format({ italic: !f.italic })} />
  <ToolButton label="Subrayado (Ctrl+U)" icon={Underline} pressed={!!f.underline} onclick={() => format({ underline: !f.underline })} />
  <ToolButton label="Tachado" icon={Strikethrough} pressed={!!f.strike} onclick={() => format({ strike: !f.strike })} />
  <ColorPicker label="Color del texto" icon={Baseline} none="Color automático" value={f.color ?? null} onchange={(color) => format({ color })} />
  <ColorPicker label="Color de fondo" icon={PaintBucket} none="Sin fondo" value={f.fill ?? null} onchange={(color) => format({ fill: color })} />
  <ToolButton label="Copiar formato" icon={Paintbrush} pressed={!!brush} onclick={() => (brush = brush ? null : f)} />
  <ToolButton label="Borrar formato (Ctrl+\)" icon={RemoveFormatting} onclick={() => run({ type: "clearFormat", sheet, range: selection })} />
  <i></i>
  <ToolButton label="Alinear a la izquierda" icon={AlignLeft} pressed={f.align === "left"} onclick={() => format({ align: f.align === "left" ? null : "left" })} />
  <ToolButton label="Centrar" icon={AlignCenter} pressed={f.align === "center"} onclick={() => format({ align: f.align === "center" ? null : "center" })} />
  <ToolButton label="Alinear a la derecha" icon={AlignRight} pressed={f.align === "right"} onclick={() => format({ align: f.align === "right" ? null : "right" })} />
  <ToolButton label="Ajustar el texto a la celda" icon={WrapText} pressed={!!f.wrap} onclick={() => formatText({ wrap: !f.wrap })} />
  <ToolButton
    label={merged ? "Separar celdas" : "Combinar celdas"}
    icon={TableCellsMerge}
    pressed={merged}
    disabled={!merged && single}
    onclick={() => run({ type: "merge", sheet, range: selection, join: !merged })}
  />
  <i></i>
  <Menu label="Bordes" items={borders.map((b) => ({ label: b.label, onselect: () => run({ type: "batch", edits: b.edits(selection) }) }))}>
    {#snippet trigger()}<Grid2x2 size={16} /><ChevronDown size={12} />{/snippet}
  </Menu>
  <Popover label="Dar formato de tabla">
    {#snippet trigger()}<Table2 size={16} />Tabla<ChevronDown size={12} />{/snippet}
    {#snippet children(close)}
      <div class="looks">
        {#each tableColors as { label, color } (color)}
          <button
            title={label}
            aria-label={label}
            style:--head={color}
            style:--stripe={mix("#ffffff", color, 0.12)}
            onclick={() => {
              close();
              styleTable(color);
            }}
          >
            {#each { length: 4 }}<span></span>{/each}
          </button>
        {/each}
      </div>
    {/snippet}
  </Popover>
{/snippet}

{#snippet insertTools()}
  <Menu
    label="Filas y columnas"
    items={[...rowActions, ...colActions].map((a) => ({ label: a.label(), onselect: a.run }))}
  >
    {#snippet trigger()}<Rows3 size={16} />Filas y columnas<ChevronDown size={12} />{/snippet}
  </Menu>
  <i></i>
  <ToolButton label="Insertar gráfico" icon={ChartColumn} onclick={newChart} />
  <i></i>
  <ToolButton label="Sumar (Alt+=)" icon={Sigma} onclick={sum} />
  <Popover label="Insertar función">
    {#snippet trigger()}<SquareFunction size={16} />Función<ChevronDown size={12} />{/snippet}
    {#snippet children(close)}
      <div class="functions">
        {#each functions as f (f.name)}
          <button
            onclick={() => {
              close();
              edit(`${editing?.startsWith("=") ? editing : "="}${f.name}(`);
              tick().then(() => input?.focus({ preventScroll: true }));
            }}><b>{f.name}</b>{f.help}</button
          >
        {/each}
      </div>
    {/snippet}
  </Popover>
{/snippet}

{#snippet dataTools()}
  <ToolButton label="Filtrar (Ctrl+Mayús+L)" icon={ListFilter} pressed={!!info?.filter} onclick={toggleFilter} />
  <ToolButton label="Ordenar de menor a mayor" icon={ArrowDownAZ} onclick={() => sort(false)} />
  <ToolButton label="Ordenar de mayor a menor" icon={ArrowUpAZ} onclick={() => sort(true)} />
  <i></i>
  <ToolButton label="Buscar y reemplazar (Ctrl+F)" icon={Search} pressed={!!find} onclick={() => (find ? closeFind() : (find = { text: "", by: "" }))} />
{/snippet}

{#snippet viewTools()}
  {const freeze = (rows: number, cols: number) => run({ type: "freeze", sheet, rows, cols })}
  <Menu
    label="Inmovilizar"
    items={[
      { label: "Primera fila", onselect: () => freeze(1, 0) },
      { label: "Primera columna", onselect: () => freeze(0, 1) },
      { label: "Primera fila y primera columna", onselect: () => freeze(1, 1) },
      { label: `Todo hasta ${cellName(active.row, active.col)}`, disabled: !active.row && !active.col, onselect: () => freeze(active.row, active.col) },
      { label: "Nada", disabled: !frozenRows && !frozenCols, onselect: () => freeze(0, 0) },
    ]}
  >
    {#snippet trigger()}<Snowflake size={16} />Inmovilizar<ChevronDown size={12} />{/snippet}
  </Menu>
  <i></i>
  <Button onclick={() => fitCols(upTo((info?.cols ?? 0) + 1))}>Ajustar columnas al texto</Button>
{/snippet}

{#snippet box(cell: api.Cell, left: number, top: number, width: number, height: number, over = false)}
  {const f = $derived(cell.format)}
  {const isError = $derived(cell.value !== null && typeof cell.value === "object")}
  {const lines = $derived(f.wrap || cell.raw.includes("\n"))}
  <div
    role="gridcell"
    class={["cell", { bold: f.bold, italic: f.italic, number: typeof cell.value === "number", error: isError, lines, wrap: f.wrap, over }]}
    style:left="{left}px"
    style:top="{top}px"
    style:width="{width}px"
    style:height="{height}px"
    style:line-height={lines ? undefined : `${height - 1}px`}
    style:font-size={f.size ? `${f.size}px` : undefined}
    style:text-align={f.align}
    style:text-decoration={[f.underline && "underline", f.strike && "line-through"].filter(Boolean).join(" ") || undefined}
    style:color={f.color ?? (f.fill ? inkOn(f.fill) : undefined)}
    style:background={f.fill}
    style:border-right-color={(f.borders ?? 0) & 2 ? "var(--text)" : undefined}
    style:border-bottom-color={(f.borders ?? 0) & 4 ? "var(--text)" : undefined}
    style:box-shadow={f.borders ? `inset ${f.borders & 8 ? 1 : 0}px ${f.borders & 1 ? 1 : 0}px var(--text)` : undefined}
    title={isError ? errors[(cell.value as { error: string }).error] : undefined}
  >{displayIn(width, cell)}</div>
{/snippet}

<!-- The cells where some rows and columns cross, with what is drawn over them. -->
{#snippet layer(g: Geometry, sheetInfo: api.SheetInfo, rows: number[], cols: number[])}
  {#each cols as col (col)}<span class="line" style:left="{g.x(col + 1) - 1}px"></span>{/each}
  {#each rows as row (row)}<span class="line across" style:top="{g.y(row + 1) - 1}px"></span>{/each}
  {#each rows as row (row)}
    {#each cols as col (col)}
      {const cell = $derived(cells.get(`${row}:${col}`))}
      {#if cell && !mergeAt(row, col)}
        {const width = $derived(spill(g, cell))}
        {@render box(cell, g.x(col), g.y(row), width, g.height(row), width > g.width(col))}
      {/if}
    {/each}
  {/each}
  {#each sheetInfo.merges as m (`${m.top}:${m.left}`)}
    {#if rows.length && cols.length && m.top <= rows[rows.length - 1] && m.bottom >= rows[0] && m.left <= cols[cols.length - 1] && m.right >= cols[0]}
      {const cell = $derived(cells.get(`${m.top}:${m.left}`) ?? { row: m.top, col: m.left, raw: "", value: null, format: {} })}
      {@render box(cell, g.x(m.left), g.y(m.top), g.x(m.right + 1) - g.x(m.left), g.y(m.bottom + 1) - g.y(m.top), true)}
    {/if}
  {/each}
  {#each matches.filter((m) => m.row >= rows[0] && m.row <= rows[rows.length - 1]) as m (`${m.row}:${m.col}`)}
    <div class="match" style={outline(g, { top: m.row, bottom: m.row, left: m.col, right: m.col })}></div>
  {/each}
  <div class="selection" style={outline(g, selection)}></div>
  {#if fill}<div class="selection fill" style={outline(g, fill)}></div>{/if}
  <div class="active" style={outline(g, activeArea)}></div>
  {#if editing === null && rows.includes(selection.bottom) && cols.includes(selection.right)}
    <span
      class="handle"
      role="presentation"
      title="Arrastra para rellenar"
      style:left="{g.x(selection.right + 1) - 4}px"
      style:top="{g.y(selection.bottom + 1) - 4}px"
      onpointerdown={startFill}
    ></span>
  {/if}
  {#if sheetInfo.filter && rows.includes(sheetInfo.filter.range.top)}
    {const range = $derived(sheetInfo.filter.range)}
    {#each cols.filter((c) => inSelection(c, range.left, range.right)) as col (col)}
      <div
        class="filter"
        role="presentation"
        style:left="{g.x(col + 1) - 24}px"
        style:top="{g.y(range.top) + 3}px"
        onpointerdown={(e) => e.stopPropagation()}
        ondblclick={(e) => e.stopPropagation()}
      >
        <FilterButton {sheet} filter={sheetInfo.filter} {col} onedit={run} />
      </div>
    {/each}
  {/if}
{/snippet}

{#snippet colHead(g: Geometry, col: number, offset: number)}
  <div
    class={["head", { on: inSelection(col, selection.left, selection.right) }]}
    style:left="{g.x(col) + offset}px"
    style:width="{g.width(col)}px"
    role="presentation"
    onpointerdown={(e) => selectWhole(e, "cols", col)}
    oncontextmenu={(e) => oncontextmenu(e, "cols", col)}
  >
    {columnName(col)}
    <span
      class="resize"
      role="presentation"
      onpointerdown={(e) => startResize(e, "widths", col)}
      ondblclick={() => fitCols(chosen("cols", col))}
    ></span>
  </div>
{/snippet}

{#snippet rowHead(g: Geometry, row: number)}
  <div
    class={["head", { on: inSelection(row, selection.top, selection.bottom), filtered: !!info?.filter?.columns.length }]}
    style:top="{g.y(row)}px"
    style:height="{g.height(row)}px"
    role="presentation"
    onpointerdown={(e) => selectWhole(e, "rows", row)}
    oncontextmenu={(e) => oncontextmenu(e, "rows", row)}
  >
    {row + 1}
    <span
      class="resize"
      role="presentation"
      onpointerdown={(e) => startResize(e, "heights", row)}
      ondblclick={() => {
        const rows = chosen("rows", row);
        fitRows(rows[0], rows[rows.length - 1]);
      }}
    ></span>
  </div>
{/snippet}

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
    {const pointer = { onpointerdown, oncontextmenu: (e: MouseEvent) => oncontextmenu(e), ondblclick: () => editing === null && edit(current?.raw ?? "") }}
    {const rows = $derived(visible.rows.filter((r) => r >= frozenRows))}
    {const cols = $derived(visible.cols.filter((c) => c >= frozenCols))}
    {const topRows = $derived(upTo(frozenRows).filter((r) => !geometry.isHidden(r)))}
    {const leftCols = $derived(upTo(frozenCols))}
    <Ribbon
      accent="var(--app-sheets)"
      {fixed}
      tabs={[
        { label: "Inicio", tools: homeTools },
        { label: "Insertar", tools: insertTools },
        { label: "Datos", tools: dataTools },
        { label: "Vista", tools: viewTools },
      ]}
    />

    {#if find}
      <form
        class="find"
        role="search"
        onsubmit={(e) => {
          e.preventDefault();
          goToMatch(false);
        }}
      >
        <input placeholder="Buscar" aria-label="Buscar" bind:value={find.text} onkeydown={escapeFind} {@attach (box) => box.focus()} />
        <span role="status">{find.text ? (matches.length === 1 ? "1 celda" : `${matches.length} celdas`) : ""}</span>
        <ToolButton label="Anterior" icon={ChevronUp} disabled={!matches.length} onclick={() => goToMatch(true)} />
        <ToolButton label="Siguiente" icon={ChevronDown} disabled={!matches.length} onclick={() => goToMatch(false)} />
        <input placeholder="Reemplazar por" aria-label="Reemplazar por" bind:value={find.by} onkeydown={escapeFind} />
        <Button disabled={!matches.length} onclick={() => replaceMatches(false)}>Reemplazar</Button>
        <Button disabled={!matches.length} onclick={() => replaceMatches(true)}>Todo</Button>
        <ToolButton label="Cerrar búsqueda" icon={X} onclick={closeFind} />
      </form>
    {/if}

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
        {oninput}
        {onkeydown}
      />
    </div>

    <div class={["grid", { painting: brush }]} bind:this={scroller}>
      <div class="canvas" style:width="{geometry.x(extent.cols) + HEAD}px">
        <div class="cols">
          <div class="fixed" style:width="{HEAD + fixedArea.width}px">
            <button class="corner" aria-label="Seleccionar todo" onclick={() => {
              active = { row: 0, col: 0 };
              corner = { row: MAX_ROWS - 1, col: MAX_COLS - 1 };
              input?.focus();
            }}></button>
            {#each leftCols as col (col)}{@render colHead(geometry, col, HEAD)}{/each}
          </div>
          {#each cols as col (col)}{@render colHead(geometry, col, HEAD)}{/each}
        </div>
        <div class="body" style:height="{geometry.y(geometry.rowAt(extent.rows))}px">
          {#if frozenRows}
            <div class="top">
              <div class="pane" {...pointer} role="none" style:width="{geometry.x(extent.cols)}px" style:height="{fixedArea.height}px">
                {@render layer(geometry, info, topRows, cols)}
              </div>
              <div class="fixed">
                <div class="heads" style:height="{fixedArea.height}px">
                  {#each topRows as row (row)}{@render rowHead(geometry, row)}{/each}
                </div>
                {#if frozenCols}
                  <div class="pane" {...pointer} role="none" style:width="{fixedArea.width}px" style:height="{fixedArea.height}px">
                    {@render layer(geometry, info, topRows, leftCols)}
                  </div>
                {/if}
              </div>
            </div>
          {/if}
          <div class="rows heads">
            {#each rows as row (row)}{@render rowHead(geometry, row)}{/each}
            {#if frozenCols}
              <div class="pane" {...pointer} role="none" style:width="{fixedArea.width}px" style:height="100%">
                {@render layer(geometry, info, rows, leftCols)}
              </div>
            {/if}
          </div>
          <div class="cells" {...pointer} role="grid" tabindex="-1" aria-label={info.name}>
            {@render layer(geometry, info, rows, cols)}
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
          <!-- Cells in the part that stays in view do not move with the rest. -->
          <div
            class={["editor", { above: active.row < frozenRows || active.col < frozenCols }]}
            style:left="{HEAD + geometry.x(active.col) + (active.col < frozenCols ? scroll.x : 0)}px"
            style:top="{geometry.y(active.row) + (active.row < frozenRows ? scroll.y : 0)}px"
          >
            <!-- Always focused, so that typing starts editing and accents and other scripts compose here. -->
            <textarea
              bind:this={input}
              class={{ editing: editing !== null }}
              aria-label="Celda {cellName(active.row, active.col)}"
              spellcheck="false"
              rows="1"
              value={editing ?? ""}
              style:width="{Math.max(geometry.x(activeArea.right + 1) - geometry.x(active.col), Math.min(640, textWidth(editing ?? "", current?.format ?? {}) + 24))}px"
              style:height="{Math.max(geometry.y(activeArea.bottom + 1) - geometry.y(active.row), 11 + 15 * (editing ?? "").split("\n").length)}px"
              {oninput}
              onpaste={paste}
              {onkeydown}
            ></textarea>
            {#if help.list.length}
              <ul role="listbox" aria-label="Funciones">
                {#each help.list as f, i (f.name)}
                  <li
                    role="option"
                    aria-selected={i === marked}
                    onpointerdown={(e) => {
                      e.preventDefault();
                      accept(f.name);
                    }}
                  >
                    <b>{f.name}</b>{f.help}
                  </li>
                {/each}
              </ul>
            {:else if hint}
              <p class="hint"><b>{hint.name}</b>({hint.args})</p>
            {/if}
          </div>
        </div>
      </div>
    </div>

    <footer>
      <div class="tabs" role="tablist" aria-label="Hojas">
        {#each book.sheets as s, i (i)}
          <button role="tab" aria-selected={i === sheet} onclick={() => switchTo(i)} ondblclick={() => (renaming = true)}
            oncontextmenu={async (e) => {
              e.preventDefault();
              const { clientX: x, clientY: y } = e;
              if (i !== sheet) await switchTo(i);
              menu = { x, y, items: sheetActions() };
            }}>{s.name}</button>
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
      <Menu label="Acciones de la hoja" items={sheetActions()} />
      {#if stats?.count}
        <p>
          Suma: <b>{display(stats.sum)}</b> Media: <b>{display(stats.sum / stats.count, { decimals: 2 })}</b> Números:
          <b>{stats.count}</b>
        </p>
      {/if}
    </footer>
  {/if}
</EditorFrame>

<ContextMenu bind:menu />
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
  .find {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 5px var(--space-3);
    border-bottom: 1px solid var(--border);
  }
  .find span {
    min-width: 72px;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }
  .find input {
    height: 28px;
    padding: 0 6px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-raised);
    font-size: var(--text-sm);
    color: inherit;
  }
  .kind {
    width: 100px;
  }
  .looks {
    display: grid;
    grid-template-columns: repeat(4, 60px);
    gap: 4px;
    padding: 4px;
  }
  .looks button {
    display: grid;
    gap: 2px;
    padding: 8px;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
  }
  .looks button:hover,
  .functions button:hover {
    background: var(--bg-hover);
  }
  .looks span {
    height: 8px;
    border-radius: 1px;
    background: var(--stripe);
  }
  .looks span:first-child {
    background: var(--head);
  }
  .looks span:nth-child(even) {
    background: light-dark(#ececea, #ffffff);
  }
  .functions {
    width: 380px;
    max-height: 360px;
    overflow-y: auto;
  }
  .functions button {
    width: 100%;
    padding: 6px var(--space-3);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    font-size: var(--text-xs);
    text-align: left;
    color: var(--text-muted);
  }
  .functions b,
  .editor b {
    margin-right: 8px;
    font-weight: 600;
    color: var(--text);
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
  .painting {
    cursor: copy;
  }
  /* Later layers cover earlier ones: cells, rows, the rows that stay in view, columns. */
  .cols {
    position: sticky;
    z-index: 5;
    top: 0;
    height: 26px;
    background: var(--bg-sidebar);
    border-bottom: 1px solid var(--border);
  }
  .fixed {
    position: sticky;
    z-index: 1;
    left: 0;
    width: 0;
  }
  .cols .fixed {
    height: 25px;
    background: var(--bg-sidebar);
  }
  .corner {
    display: block;
    width: 48px;
    height: 25px;
    border: 0;
    border-right: 1px solid var(--border);
    background: none;
  }
  .body {
    position: relative;
  }
  .top {
    position: sticky;
    z-index: 4;
    top: 26px;
    height: 0;
  }
  .heads {
    width: 48px;
    border-right: 1px solid var(--border);
    background: var(--bg-sidebar);
  }
  .rows {
    position: sticky;
    z-index: 3;
    left: 0;
    height: 100%;
  }
  .pane {
    position: absolute;
    top: 0;
    left: 48px;
    background: var(--bg);
    box-shadow: 0 0 0 1px var(--border-strong);
    overflow: hidden;
    cursor: cell;
  }
  .head {
    position: absolute;
    display: grid;
    place-items: center;
    font-size: var(--text-xs);
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
  .heads .head {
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
  }
  .cols .resize {
    top: 0;
    right: -4px;
    width: 8px;
    height: 100%;
    cursor: col-resize;
  }
  .heads .resize {
    bottom: -3px;
    left: 0;
    width: 100%;
    height: 6px;
    cursor: row-resize;
  }
  .cells {
    position: absolute;
    inset: 0 0 0 48px;
    overflow: hidden;
    outline: none;
    cursor: cell;
  }
  .painting .cells,
  .painting .pane {
    cursor: copy;
  }
  .line {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--border);
  }
  .across {
    right: 0;
    bottom: auto;
    left: 0;
    width: auto;
    height: 1px;
  }
  .cell {
    position: absolute;
    padding: 0 6px;
    border: solid var(--border);
    border-width: 0 1px 1px 0;
    font-size: var(--text-sm);
    white-space: pre;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* Hides the lines of the cells under it. */
  .over {
    background: var(--bg);
  }
  .lines {
    padding: 4px 6px;
    line-height: 1.35;
  }
  .wrap {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .match {
    position: absolute;
    background: color-mix(in srgb, #f2b600 32%, transparent);
    pointer-events: none;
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
  .editor {
    position: absolute;
    z-index: 2;
    pointer-events: none;
  }
  .above {
    z-index: 6;
  }
  .editor ul,
  .hint {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    width: max-content;
    max-width: 420px;
    margin: 0;
    padding: var(--space-1);
    border-radius: var(--radius-md);
    background: var(--bg-raised);
    box-shadow: var(--shadow-overlay);
    font-size: var(--text-xs);
    color: var(--text-muted);
    list-style: none;
    pointer-events: auto;
  }
  .editor li {
    padding: 5px 8px;
    border-radius: var(--radius-sm);
  }
  .editor li[aria-selected="true"] {
    background: var(--bg-active);
  }
  .editor .hint {
    padding: 5px 8px;
  }
  .hint b {
    margin: 0;
  }
  textarea {
    display: block;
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
