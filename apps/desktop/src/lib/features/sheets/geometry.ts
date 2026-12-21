import type { SheetInfo } from "./api";

export const ROW_HEIGHT = 26;
export const COL_WIDTH = 100;

/** Number of items lower than `value` in a sorted list. */
function countBelow(sorted: number[], value: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (sorted[mid] < value) low = mid + 1;
    else high = mid;
  }
  return low;
}

/** Turns rows and columns into pixels and back, with custom sizes and filtered rows. */
export class Geometry {
  #widths: Map<number, number>;
  #heights: Map<number, number>;
  #hidden: number[];

  constructor(sheet: SheetInfo) {
    this.#widths = new Map(sheet.widths);
    this.#heights = new Map(sheet.heights);
    this.#hidden = sheet.hiddenRows;
  }

  width(col: number) {
    return this.#widths.get(col) ?? COL_WIDTH;
  }

  x(col: number) {
    let x = col * COL_WIDTH;
    for (const [c, w] of this.#widths) if (c < col) x += w - COL_WIDTH;
    return x;
  }

  colAt(x: number, count: number) {
    let low = 0;
    let high = count - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (this.x(mid) <= x) low = mid;
      else high = mid - 1;
    }
    return low;
  }

  /** Position of a row among the visible ones. */
  index(row: number) {
    return row - countBelow(this.#hidden, row);
  }

  height(row: number) {
    return this.isHidden(row) ? 0 : (this.#heights.get(row) ?? ROW_HEIGHT);
  }

  y(row: number) {
    let y = this.index(row) * ROW_HEIGHT;
    for (const [r, h] of this.#heights) if (r < row && !this.isHidden(r)) y += h - ROW_HEIGHT;
    return y;
  }

  /** Position among the visible rows of the one at a height. */
  indexAt(y: number, count: number) {
    let low = 0;
    let high = count - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (this.y(this.rowAt(mid)) <= y) low = mid;
      else high = mid - 1;
    }
    return low;
  }

  isHidden(row: number) {
    return this.#hidden[countBelow(this.#hidden, row)] === row;
  }

  /** The row shown at a position. */
  rowAt(index: number) {
    let low = 0;
    let high = this.#hidden.length;
    // The k-th hidden row has (hidden[k] - k) visible rows above it.
    while (low < high) {
      const mid = (low + high) >> 1;
      if (this.#hidden[mid] - mid <= index) low = mid + 1;
      else high = mid;
    }
    return Math.max(0, index) + low;
  }
}
