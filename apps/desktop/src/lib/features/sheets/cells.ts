import type { Format, Range, Value } from "./api";

export const MAX_ROWS = 1_048_576;
export const MAX_COLS = 16_384;

export function columnName(col: number): string {
  let name = "";
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

export const cellName = (row: number, col: number) => columnName(col) + (row + 1);

export function rangeName(r: Range): string {
  const start = cellName(r.top, r.left);
  return r.top === r.bottom && r.left === r.right ? start : `${start}:${cellName(r.bottom, r.right)}`;
}

/** Reads "B2" or "B2:D9". Returns null if it is neither. */
export function parseRange(text: string): Range | null {
  const match = /^\$?([A-Z]{1,3})\$?(\d{1,7})(?::\$?([A-Z]{1,3})\$?(\d{1,7}))?$/i.exec(text.trim());
  if (!match) return null;
  const col = (s: string) => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const [, c1, r1, c2 = c1, r2 = r1] = match;
  const rows = [Number(r1) - 1, Number(r2) - 1].sort((a, b) => a - b);
  const cols = [col(c1), col(c2)].sort((a, b) => a - b);
  if (rows[0] < 0 || rows[1] >= MAX_ROWS || cols[1] >= MAX_COLS) return null;
  return { top: rows[0], left: cols[0], bottom: rows[1], right: cols[1] };
}

const formats = new Map<string, Intl.NumberFormat>();
function formatNumber(n: number, options: Intl.NumberFormatOptions): string {
  const key = JSON.stringify(options);
  let format = formats.get(key);
  if (!format) formats.set(key, (format = new Intl.NumberFormat("es", options)));
  return format.format(n);
}

const DAY_MS = 86_400_000;
/** Days between 1899-12-30, where spreadsheet dates start, and 1970-01-01. */
const EPOCH = 25_569;
const dateFormat = new Intl.DateTimeFormat("es", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

export function display(value: Value, format: Format = {}): string {
  if (value === null) return "";
  if (typeof value === "boolean") return value ? "VERDADERO" : "FALSO";
  if (typeof value === "string") return value;
  if (typeof value === "object") return value.error;
  const fixed = (d: number) => ({ minimumFractionDigits: d, maximumFractionDigits: d });
  switch (format.number) {
    case "number":
      return formatNumber(value, { useGrouping: "always", ...fixed(format.decimals ?? 2) } as Intl.NumberFormatOptions);
    case "percent":
      return formatNumber(value, { style: "percent", ...fixed(format.decimals ?? 0) });
    case "currency":
      return formatNumber(value, { style: "currency", currency: format.currency ?? "EUR", ...fixed(format.decimals ?? 2) });
    case "date":
      return value >= 0 && value < 2_958_466 ? dateFormat.format((Math.floor(value) - EPOCH) * DAY_MS) : "########";
  }
  if (format.decimals != null) return formatNumber(value, { useGrouping: false, ...fixed(format.decimals) });
  if (value !== 0 && (Math.abs(value) >= 1e15 || Math.abs(value) < 1e-9)) {
    return formatNumber(value, { notation: "scientific", maximumFractionDigits: 6 });
  }
  return formatNumber(value, { useGrouping: false, maximumFractionDigits: 10 });
}

/** Splits text copied from a spreadsheet or a web page into rows of fields. */
export function parseTable(text: string): string[][] {
  const rows: string[][] = [[]];
  let field = "";
  let quoted = false;
  const clean = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (clean[i + 1] === '"') field += clean[++i];
      else quoted = false;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === "\t" || c === "\n") {
      rows[rows.length - 1].push(field);
      field = "";
      if (c === "\n") rows.push([]);
    } else field += c;
  }
  rows[rows.length - 1].push(field);
  return rows;
}

export function toTable(rows: string[][], separator = "\t"): string {
  const quote = (s: string) =>
    s.includes(separator) || /["\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  return rows.map((row) => row.map(quote).join(separator)).join("\n");
}
