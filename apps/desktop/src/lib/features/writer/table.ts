import type { Editor } from "@tiptap/core";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { CellSelection, moveTableColumn, moveTableRow, selectedRect, TableMap, type TableRect } from "@tiptap/pm/tables";
import { inkOn, mix } from "$lib/colors";

export type Borders = "grid" | "rows" | "none";
export interface TableLook {
  borders: Borders;
  striped: boolean;
  /** Color of the header and the stripes. Null uses gray. */
  color: string | null;
}

/** Attributes of a cell or a table that are only styles, so other programs can read them too. */
const cell = {
  background: {
    default: null,
    parseHTML: (e: HTMLElement) => e.getAttribute("data-background"),
    renderHTML: ({ background }: { background: string | null }) =>
      background && { "data-background": background, style: `background-color: ${background}; color: ${inkOn(background)}` },
  },
  valign: {
    default: null,
    parseHTML: (e: HTMLElement) => e.style.verticalAlign || null,
    renderHTML: ({ valign }: { valign: string | null }) => valign && { style: `vertical-align: ${valign}` },
  },
};

export const tableExtensions = [
  Table.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        borders: {
          default: "grid",
          parseHTML: (e) => e.getAttribute("data-borders") ?? "grid",
          renderHTML: ({ borders }) => ({ "data-borders": borders }),
        },
        striped: {
          default: false,
          parseHTML: (e) => e.hasAttribute("data-striped"),
          renderHTML: ({ striped }) => striped && { "data-striped": "" },
        },
        color: {
          default: null,
          parseHTML: (e) => e.getAttribute("data-color"),
          renderHTML: ({ color }) => color && { "data-color": color, style: tint(color) },
        },
      };
    },
  }).configure({ resizable: true }),
  TableRow,
  TableCell.extend({ addAttributes() { return { ...this.parent?.(), ...cell }; } }),
  TableHeader.extend({ addAttributes() { return { ...this.parent?.(), ...cell }; } }),
];

const tint = (color: string) =>
  `--table-head: ${color}; --table-head-ink: ${inkOn(color)}; --table-stripe: ${mix("#ffffff", color, 0.12)}; --table-stripe-ink: #1b1c1f`;

/** Styles that `tint` and the attributes above need, for the editor and for exported pages. */
export const tableCss = `
table { width: 100%; border-collapse: collapse }
td, th { padding: 6px 10px; border: 1px solid var(--table-line, #c9cbd0); text-align: left; vertical-align: top }
th { background: var(--table-head, #f3f3f1); color: var(--table-head-ink, inherit); font-weight: 600 }
table[data-borders="rows"] :is(td, th) { border-width: 1px 0 }
table[data-borders="none"] :is(td, th) { border-color: transparent }
table[data-striped] tr:nth-child(even) td { background: var(--table-stripe, #f3f3f1); color: var(--table-stripe-ink, inherit) }`;

export const looks: { label: string; look: TableLook }[] = [
  { label: "Cuadrícula", look: { borders: "grid", striped: false, color: null } },
  { label: "Líneas", look: { borders: "rows", striped: false, color: null } },
  { label: "Filas alternas", look: { borders: "none", striped: true, color: null } },
  ...[
    ["Azul", "#2a5fd0"],
    ["Verde", "#1f8a54"],
    ["Naranja", "#c2571a"],
    ["Violeta", "#6d4bc3"],
    ["Negro", "#1b1c1f"],
  ].map(([label, color]) => ({ label, look: { borders: "rows" as const, striped: true, color } })),
];

/** The table with the cursor, and the rows and columns selected in it. */
export function activeTable(editor: Editor): TableRect | null {
  return editor.isActive("table") ? selectedRect(editor.state) : null;
}

export function selectCells(editor: Editor, axis: "row" | "column", index: number) {
  const rect = activeTable(editor);
  if (!rect) return;
  const { map, tableStart } = rect;
  const at = (row: number, col: number) => editor.state.doc.resolve(tableStart + map.map[row * map.width + col]);
  const selection =
    axis === "row"
      ? CellSelection.rowSelection(at(index, 0), at(index, map.width - 1))
      : CellSelection.colSelection(at(0, index), at(map.height - 1, index));
  editor.view.dispatch(editor.state.tr.setSelection(selection));
  editor.view.focus();
}

export function moveCells(editor: Editor, axis: "row" | "column", from: number, to: number) {
  const move = axis === "row" ? moveTableRow : moveTableColumn;
  move({ from, to })(editor.state, editor.view.dispatch);
  editor.view.focus();
}

/** Adds a row or a column at the end, whatever cell has the cursor. */
export function grow(editor: Editor, axis: "row" | "column") {
  const rect = activeTable(editor);
  if (!rect) return;
  const { map, tableStart } = rect;
  const last = tableStart + map.map[map.map.length - 1] + 1;
  const chain = editor.chain().focus().setTextSelection(last);
  (axis === "row" ? chain.addRowAfter() : chain.addColumnAfter()).run();
}

/** Gives all columns the same width, by forgetting the ones that were dragged. */
export function evenColumns(editor: Editor) {
  const rect = activeTable(editor);
  if (!rect) return;
  const { tr } = editor.state;
  for (const pos of new Set(TableMap.get(rect.table).map)) {
    tr.setNodeAttribute(rect.tableStart + pos, "colwidth", null);
  }
  editor.view.dispatch(tr);
  editor.view.focus();
}

/** Sorts the rows below the header by the column with the cursor, numbers by value. */
export function sortRows(editor: Editor, descending: boolean) {
  const rect = activeTable(editor);
  if (!rect) return;
  const { table, tableStart, left } = rect;
  const rows = Array.from({ length: table.childCount }, (_, i) => table.child(i));
  const head = rows[0].firstChild?.type.name === "tableHeader" && rows[0].lastChild?.type.name === "tableHeader" ? 1 : 0;
  // "1.234,5 €" is a number too.
  const number = (text: string) => {
    const clean = text.replace(/[\s€$%]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
    return clean && Number.isFinite(Number(clean)) ? Number(clean) : null;
  };
  const text = (row: (typeof rows)[0]) => row.maybeChild(left)?.textContent.trim() ?? "";
  const body = rows.slice(head).sort((a, b) => {
    const [x, y] = [text(a), text(b)];
    const [n, m] = [number(x), number(y)];
    const order = n !== null && m !== null ? n - m : x.localeCompare(y, "es", { numeric: true });
    // Empty cells go last in both directions.
    if (!x || !y) return Number(!x) - Number(!y);
    return descending ? -order : order;
  });
  const sorted = [...rows.slice(0, head), ...body];
  const { tr } = editor.state;
  tr.replaceWith(tableStart, tableStart + table.content.size, sorted);
  editor.view.dispatch(tr);
  editor.chain().focus().setTextSelection(tableStart + 3).run();
}
/** Sorting would break cells that span several rows. */
export const canSort = (editor: Editor) => {
  const table = activeTable(editor)?.table;
  let plain = !!table;
  table?.descendants((node) => {
    if (node.attrs.rowspan > 1 || node.attrs.colspan > 1) plain = false;
    return node.type.name === "tableRow";
  });
  return plain;
};
