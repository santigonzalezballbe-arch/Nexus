import { invoke } from "@tauri-apps/api/core";
import type { RecentItem } from "$lib/ipc";

export type Value = number | string | boolean | null | { error: string };
export type NumberFormat = "general" | "number" | "percent" | "currency" | "date";

export interface Format {
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right" | null;
  color?: string | null;
  fill?: string | null;
  number?: NumberFormat;
  decimals?: number | null;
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
  | { type: "format"; sheet: number; range: Range; format: Format }
  | { type: "copy"; fromSheet: number; from: Range; sheet: number; to: Range }
  | { type: "width"; sheet: number; col: number; width: number }
  | { type: "rows" | "cols"; sheet: number; at: number; count: number }
  | { type: "sort"; sheet: number; range: Range; col: number; descending: boolean }
  | { type: "filter"; sheet: number; filter: Filter | null }
  | { type: "putChart"; sheet: number; chart: Chart }
  | { type: "deleteChart"; sheet: number; id: number }
  | { type: "renameSheet"; sheet: number; name: string }
  | { type: "deleteSheet"; sheet: number }
  | { type: "addSheet" | "undo" | "redo" };

export const openBook = (content: string) => invoke<Book>("sheet_open", { content });
export const serializeBook = () => invoke<string>("sheet_serialize");
export const view = (sheet: number, range: Range) => invoke<Cell[]>("sheet_view", { sheet, range });
export const table = (sheet: number, range: Range) => invoke<Value[][]>("sheet_table", { sheet, range });
export const filterOptions = (sheet: number, range: Range, col: number) =>
  invoke<string[]>("sheet_filter_options", { sheet, range, col });
export const editBook = (edit: Edit) => invoke<Book>("sheet_edit", { edit });
export const importSheet = () => invoke<RecentItem | null>("sheet_import");
export const toExcel = async () => new Uint8Array(await invoke<number[]>("sheet_to_excel"));
