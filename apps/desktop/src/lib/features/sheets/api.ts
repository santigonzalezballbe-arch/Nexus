import { invoke } from "@tauri-apps/api/core";
import type { RecentItem } from "$lib/ipc";

export type Value = number | string | boolean | null | { error: string };
export type NumberFormat = "general" | "number" | "percent" | "currency" | "date";

export interface Format {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  /** Breaks long texts into lines. */
  wrap?: boolean;
  /** Text size in pixels. */
  size?: number | null;
  /** Sides with a line: 1 top, 2 right, 4 bottom, 8 left. */
  borders?: number;
  align?: "left" | "center" | "right" | null;
  color?: string | null;
  fill?: string | null;
  number?: NumberFormat;
  decimals?: number | null;
  /** ISO code. Euros if missing. */
  currency?: string | null;
}
/** Changes to a format. Missing properties stay as they are. */
export interface FormatPatch extends Omit<Format, "borders"> {
  bordersOn?: number;
  bordersOff?: number;
}

export interface Cell {
  row: number;
  col: number;
  /** What the user typed. */
  raw: string;
  value: Value;
  format: Format;
}

export interface Range {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

export type ChartKind = "column" | "bar" | "line" | "pie";
export interface Chart {
  /** 0 for a chart that is not in the sheet yet. */
  id: number;
  kind: ChartKind;
  title: string;
  range: Range;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Filter {
  range: Range;
  /** Allowed texts by column. */
  columns: [col: number, texts: string[]][];
}

export interface SheetInfo {
  name: string;
  widths: [col: number, width: number][];
  heights: [row: number, height: number][];
  merges: Range[];
  /** How many stay in view when scrolling. */
  frozen: [rows: number, cols: number];
  charts: Chart[];
  filter: Filter | null;
  hiddenRows: number[];
  /** Last used row and column. */
  rows: number;
  cols: number;
}

export interface Book {
  sheets: SheetInfo[];
  canUndo: boolean;
  canRedo: boolean;
  changed: boolean;
}

export type Edit =
  | { type: "set"; sheet: number; cells: { row: number; col: number; raw: string }[] }
  | { type: "clear"; sheet: number; range: Range }
  | { type: "format"; sheet: number; range: Range; format: FormatPatch }
  | { type: "clearFormat"; sheet: number; range: Range }
  | { type: "copy"; fromSheet: number; from: Range; sheet: number; to: Range }
  | { type: "widths" | "heights"; sheet: number; sizes: [at: number, size: number | null][] }
  | { type: "table"; sheet: number; range: Range; color: string; ink: string; stripe: string }
  | { type: "merge"; sheet: number; range: Range; join: boolean }
  | { type: "freeze"; sheet: number; rows: number; cols: number }
  /** Undone together. */
  | { type: "batch"; edits: Edit[] }
  | { type: "rows" | "cols"; sheet: number; at: number; count: number }
  | { type: "sort"; sheet: number; range: Range; col: number; descending: boolean }
  | { type: "filter"; sheet: number; filter: Filter | null }
  | { type: "putChart"; sheet: number; chart: Chart }
  | { type: "deleteChart"; sheet: number; id: number }
  | { type: "renameSheet"; sheet: number; name: string }
  | { type: "copySheet" | "deleteSheet"; sheet: number }
  | { type: "moveSheet"; sheet: number; to: number }
  | { type: "addSheet" | "undo" | "redo" };

export const openBook = (content: string) => invoke<Book>("sheet_open", { content });
export const serializeBook = () => invoke<string>("sheet_serialize");
export const view = (sheet: number, range: Range) => invoke<Cell[]>("sheet_view", { sheet, range });
export const table = (sheet: number, range: Range) => invoke<Value[][]>("sheet_table", { sheet, range });
export const filterOptions = (sheet: number, range: Range, col: number) =>
  invoke<string[]>("sheet_filter_options", { sheet, range, col });
export interface Built {
  content: string;
  /** The first sheet, its cells in the range that was asked for, and the data of its charts. */
  sheet: SheetInfo;
  cells: Cell[];
  tables: Value[][][];
}
/** Makes a workbook without touching the open one. */
export const buildBook = (edits: Edit[], shown: Range) => invoke<Built>("sheet_build", { edits, shown });
export const editBook = (edit: Edit) => invoke<Book>("sheet_edit", { edit });
export const importSheet = () => invoke<RecentItem | null>("sheet_import");
export const toExcel = async () => new Uint8Array(await invoke<number[]>("sheet_to_excel"));
/** Where Ctrl and an arrow go. */
export const edge = (sheet: number, row: number, col: number, down: number, right: number) =>
  invoke<[row: number, col: number]>("sheet_edge", { sheet, row, col, down, right });
