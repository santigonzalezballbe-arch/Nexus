//! The workbook that a file holds, and the editor that changes it with undo.

use std::collections::BTreeMap;
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use crate::calc::{Area, Values, compare};
use crate::refs::{self, Axis};
use crate::value::{Value, parse_literal};
use crate::{MAX_COLS, MAX_ROWS};

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct Workbook {
    pub sheets: Vec<Arc<Sheet>>,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Sheet {
    pub name: String,
    #[serde(with = "cell_list")]
    pub cells: BTreeMap<(u32, u32), Cell>,
    /// Widths in pixels of the columns that differ from the default.
    #[serde(with = "column_list")]
    pub widths: BTreeMap<u32, u32>,
    /// Same for the heights of rows.
    #[serde(with = "column_list", skip_serializing_if = "BTreeMap::is_empty")]
    pub heights: BTreeMap<u32, u32>,
    /// Blocks of cells shown as one. The content is in the first cell.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub merges: Vec<Range>,
    /// Rows and columns at the start that stay in view.
    #[serde(skip_serializing_if = "is_default")]
    pub frozen: (u32, u32),
    pub charts: Vec<Chart>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub filter: Option<Filter>,
}

#[derive(Debug, Clone, PartialEq, Default)]
pub struct Cell {
    /// Exactly what the user typed. Formulas start with `=`.
    pub raw: String,
    pub format: Format,
}

impl Cell {
    /// Whether the text, as typed, counts as a number or a date.
    pub fn is_number(&self) -> bool {
        matches!(parse_literal(&self.raw).0, Value::Number(_))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum NumberFormat {
    #[default]
    General,
    Number,
    Percent,
    Currency,
    Date,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Align {
    Left,
    Center,
    Right,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Format {
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub bold: bool,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub italic: bool,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub underline: bool,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub strike: bool,
    /// Breaks long texts into lines instead of cutting them.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub wrap: bool,
    /// Text size in pixels.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub size: Option<u8>,
    /// Sides with a line: 1 top, 2 right, 4 bottom, 8 left.
    #[serde(skip_serializing_if = "is_default")]
    pub borders: u8,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub align: Option<Align>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fill: Option<String>,
    #[serde(skip_serializing_if = "is_default")]
    pub number: NumberFormat,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub decimals: Option<u8>,
    /// ISO code for `NumberFormat::Currency`. Euros if missing.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub currency: Option<String>,
}

fn is_default<T: Default + PartialEq>(value: &T) -> bool {
    *value == T::default()
}

/// Properties to change. Missing ones stay as they are, and null clears the optional ones.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct FormatPatch {
    bold: Option<bool>,
    italic: Option<bool>,
    underline: Option<bool>,
    strike: Option<bool>,
    wrap: Option<bool>,
    #[serde(deserialize_with = "present")]
    size: Option<Option<u8>>,
    /// Sides to add and to remove.
    borders_on: u8,
    borders_off: u8,
    #[serde(deserialize_with = "present")]
    align: Option<Option<Align>>,
    #[serde(deserialize_with = "present")]
    color: Option<Option<String>>,
    #[serde(deserialize_with = "present")]
    fill: Option<Option<String>>,
    number: Option<NumberFormat>,
    #[serde(deserialize_with = "present")]
    decimals: Option<Option<u8>>,
    #[serde(deserialize_with = "present")]
    currency: Option<Option<String>>,
}

fn present<'de, D: serde::Deserializer<'de>, T: Deserialize<'de>>(
    d: D,
) -> Result<Option<Option<T>>, D::Error> {
    Option::deserialize(d).map(Some)
}

impl FormatPatch {
    fn apply(&self, format: &mut Format) {
        let p = self.clone();
        format.bold = p.bold.unwrap_or(format.bold);
        format.italic = p.italic.unwrap_or(format.italic);
        format.underline = p.underline.unwrap_or(format.underline);
        format.strike = p.strike.unwrap_or(format.strike);
        format.wrap = p.wrap.unwrap_or(format.wrap);
        format.borders = (format.borders & !p.borders_off) | (p.borders_on & 15);
        if let Some(v) = p.size {
            format.size = v.map(|s| s.clamp(6, 96));
        }
        if let Some(v) = p.currency {
            format.currency = v;
        }
        format.number = p.number.unwrap_or(format.number);
        if let Some(v) = p.align {
            format.align = v;
        }
        if let Some(v) = p.color {
            format.color = v;
        }
        if let Some(v) = p.fill {
            format.fill = v;
        }
        if let Some(v) = p.decimals {
            format.decimals = v.map(|d| d.min(10));
        }
    }
}

/// A block of cells, inclusive.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Range {
    pub top: u32,
    pub left: u32,
    pub bottom: u32,
    pub right: u32,
}

impl Range {
    fn overlaps(&self, other: &Self) -> bool {
        self.top <= other.bottom && other.top <= self.bottom && self.left <= other.right && other.left <= self.right
    }

    fn contains(&self, row: u32, col: u32) -> bool {
        (self.top..=self.bottom).contains(&row) && (self.left..=self.right).contains(&col)
    }

    /// Keeps ranges from the UI or from a file inside the sheet and in order.
    fn normalized(self) -> Self {
        let (top, bottom) = (self.top.min(self.bottom), self.top.max(self.bottom).min(MAX_ROWS - 1));
        let (left, right) = (self.left.min(self.right), self.left.max(self.right).min(MAX_COLS - 1));
        Self { top: top.min(bottom), left: left.min(right), bottom, right }
    }

    fn shifted(self, axis: Axis, at: u32, count: i64) -> Option<Self> {
        match axis {
            Axis::Rows => refs::shifted_span(self.top, self.bottom, at, count, MAX_ROWS)
                .map(|(top, bottom)| Self { top, bottom, ..self }),
            Axis::Cols => refs::shifted_span(self.left, self.right, at, count, MAX_COLS)
                .map(|(left, right)| Self { left, right, ..self }),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ChartKind {
    Column,
    Bar,
    Line,
    Pie,
}

/// The first row of the range names the series, and the first column names the categories.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Chart {
    pub id: u32,
    pub kind: ChartKind,
    pub title: String,
    pub range: Range,
    /// Position and size in pixels from the first cell.
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// Hides the rows of `range`, below its header, whose text is not among the allowed ones.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Filter {
    pub range: Range,
    #[serde(with = "column_list")]
    pub columns: BTreeMap<u32, Vec<String>>,
}

/// Cells are stored as a list, since JSON object keys can only be text.
mod cell_list {
    use super::{BTreeMap, Cell, Deserialize, Format, MAX_COLS, MAX_ROWS, Serialize, is_default};
    use serde::{Deserializer, Serializer};

    #[derive(Serialize, Deserialize)]
    struct Item {
        r: u32,
        c: u32,
        #[serde(default, skip_serializing_if = "String::is_empty")]
        v: String,
        #[serde(default, skip_serializing_if = "is_default")]
        f: Format,
    }

    pub fn serialize<S: Serializer>(cells: &BTreeMap<(u32, u32), Cell>, s: S) -> Result<S::Ok, S::Error> {
        s.collect_seq(cells.iter().map(|((r, c), cell)| Item {
            r: *r,
            c: *c,
            v: cell.raw.clone(),
            f: cell.format.clone(),
        }))
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<BTreeMap<(u32, u32), Cell>, D::Error> {
        let items = Vec::<Item>::deserialize(d)?.into_iter();
        let inside = items.filter(|i| i.r < MAX_ROWS && i.c < MAX_COLS);
        Ok(inside.map(|i| ((i.r, i.c), Cell { raw: i.v, format: i.f })).collect())
    }
}

/// Maps by column are stored as pairs, since numeric keys do not survive every use of serde.
mod column_list {
    use super::{BTreeMap, Deserialize, Serialize};
    use serde::{Deserializer, Serializer};

    pub fn serialize<S: Serializer, T: Serialize>(map: &BTreeMap<u32, T>, s: S) -> Result<S::Ok, S::Error> {
        s.collect_seq(map)
    }

    pub fn deserialize<'de, D: Deserializer<'de>, T: Deserialize<'de>>(d: D) -> Result<BTreeMap<u32, T>, D::Error> {
        Ok(Vec::<(u32, T)>::deserialize(d)?.into_iter().collect())
    }
}

impl Workbook {
    pub fn new() -> Self {
        Self { sheets: vec![Arc::new(Sheet { name: "Hoja 1".into(), ..Sheet::default() })] }
    }

    pub fn find_sheet(&self, name: &str) -> Option<usize> {
        let name = name.to_lowercase();
        self.sheets.iter().position(|s| s.name.to_lowercase() == name)
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct CellInput {
    pub row: u32,
    pub col: u32,
    pub raw: String,
}

/// A cell as the UI shows it.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct CellView {
    pub row: u32,
    pub col: u32,
    pub raw: String,
    pub value: Value,
    pub format: Format,
}

const MAX_UNDO: usize = 100;

/// An open workbook. Sheets are shared between undo steps until one of them changes.
pub struct Editor {
    book: Workbook,
    values: Values,
    undo: Vec<Workbook>,
    redo: Vec<Workbook>,
    now: fn() -> f64,
}

impl Editor {
    /// `now` returns the local date and time as a serial number.
    pub fn new(mut book: Workbook, now: fn() -> f64) -> Self {
        if book.sheets.is_empty() {
            book = Workbook::new();
        }
        let mut editor = Self { book, values: Values::default(), undo: Vec::new(), redo: Vec::new(), now };
        editor.recalculate();
        editor
    }

    pub fn book(&self) -> &Workbook {
        &self.book
    }

    pub fn can_undo(&self) -> bool {
        !self.undo.is_empty()
    }

    pub fn can_redo(&self) -> bool {
        !self.redo.is_empty()
    }

    fn recalculate(&mut self) {
        self.values.recalculate(&self.book, (self.now)());
    }

    /// Runs a change as one undo step. Returns false, and records nothing, if nothing changed.
    fn change(&mut self, change: impl FnOnce(&mut Workbook)) -> bool {
        let before = self.book.clone();
        change(&mut self.book);
        if self.book == before {
            return false;
        }
        if self.undo.len() == MAX_UNDO {
            self.undo.remove(0);
        }
        self.undo.push(before);
        self.redo.clear();
        self.recalculate();
        true
    }

    fn change_sheet(&mut self, sheet: usize, change: impl FnOnce(&mut Sheet)) -> bool {
        self.change(|book| {
            if let Some(sheet) = book.sheets.get_mut(sheet) {
                change(Arc::make_mut(sheet));
                sheet_cleanup(Arc::make_mut(sheet));
            }
        })
    }

    pub fn undo(&mut self) -> bool {
        let Some(book) = self.undo.pop() else { return false };
        self.redo.push(std::mem::replace(&mut self.book, book));
        self.recalculate();
        true
    }

    pub fn redo(&mut self) -> bool {
        let Some(book) = self.redo.pop() else { return false };
        self.undo.push(std::mem::replace(&mut self.book, book));
        self.recalculate();
        true
    }

    pub fn set_cells(&mut self, sheet: usize, inputs: Vec<CellInput>) -> bool {
        self.change_sheet(sheet, |s| {
            for input in inputs {
                if input.row >= MAX_ROWS || input.col >= MAX_COLS {
                    continue;
                }
                let cell = s.cells.entry((input.row, input.col)).or_default();
                // Typing 12% or a date in a plain cell also sets how it is shown.
                if cell.format.number == NumberFormat::General && !input.raw.starts_with('=') {
                    cell.format.number = parse_literal(&input.raw).1;
                }
                cell.raw = input.raw;
            }
        })
    }

    pub fn format(&mut self, sheet: usize, range: Range, patch: &FormatPatch) -> bool {
        let range = range.normalized();
        self.change_sheet(sheet, |s| {
            // Whole rows or columns format only the used part, so a click cannot create a million cells.
            let (rows, cols) = used(s);
            let huge =
                u64::from(range.bottom - range.top + 1) * u64::from(range.right - range.left + 1) > 200_000;
            let bottom = if huge { range.bottom.min(rows) } else { range.bottom };
            let right = if huge { range.right.min(cols) } else { range.right };
            for r in range.top..=bottom {
                for c in range.left..=right {
                    patch.apply(&mut s.cells.entry((r, c)).or_default().format);
                }
            }
        })
    }

    /// Empties the cells and keeps their format.
    pub fn clear(&mut self, sheet: usize, range: Range) -> bool {
        let range = range.normalized();
        self.change_sheet(sheet, |s| {
            for ((r, c), cell) in &mut s.cells {
                if range.contains(*r, *c) {
                    cell.raw.clear();
                }
            }
        })
    }

    /// Copies a block to another place, repeating it to fill `to`. Relative references move along.
    pub fn copy(&mut self, from_sheet: usize, from: Range, sheet: usize, to: Range) -> bool {
        let (from, to) = (from.normalized(), to.normalized());
        let Some(source) = self.book.sheets.get(from_sheet).cloned() else { return false };
        let (rows, cols) = (from.bottom - from.top + 1, from.right - from.left + 1);
        // The target is a whole number of copies, at least one.
        let height = ((to.bottom - to.top + 1) / rows).max(1) * rows;
        let width = ((to.right - to.left + 1) / cols).max(1) * cols;
        if u64::from(height) * u64::from(width) > 1_000_000 {
            return false;
        }
        self.change_sheet(sheet, |s| {
            for dr in 0..height.min(MAX_ROWS - to.top) {
                for dc in 0..width.min(MAX_COLS - to.left) {
                    let (sr, sc) = (from.top + dr % rows, from.left + dc % cols);
                    let (r, c) = (to.top + dr, to.left + dc);
                    let mut cell = source.cells.get(&(sr, sc)).cloned().unwrap_or_default();
                    let moved = |a: u32, b: u32| i64::from(a) - i64::from(b);
                    cell.raw = refs::translate(&cell.raw, moved(r, sr), moved(c, sc));
                    s.cells.insert((r, c), cell);
                }
            }
        })
    }

    /// Runs several edits that the user sees, and undoes, as one.
    pub fn as_one(&mut self, edits: impl FnOnce(&mut Self)) -> bool {
        let (before, undo, redo) = (self.book.clone(), self.undo.clone(), self.redo.clone());
        edits(self);
        self.undo = undo;
        if self.book == before {
            self.redo = redo;
            return false;
        }
        if self.undo.len() == MAX_UNDO {
            self.undo.remove(0);
        }
        self.undo.push(before);
        true
    }

    /// Formats of a block, back to plain cells.
    pub fn clear_format(&mut self, sheet: usize, range: Range) -> bool {
        let range = range.normalized();
        self.change_sheet(sheet, |s| {
            for ((r, c), cell) in &mut s.cells {
                if range.contains(*r, *c) {
                    cell.format = Format::default();
                }
            }
        })
    }

    /// Dresses a block as a table: a header in `color`, alternate rows in `stripe`, and lines between rows.
    pub fn style_table(&mut self, sheet: usize, range: Range, color: &str, ink: &str, stripe: &str) -> bool {
        let range = range.normalized();
        self.change_sheet(sheet, |s| {
            let bottom = range.bottom.min(used(s).0.max(range.top));
            for r in range.top..=bottom {
                for c in range.left..=range.right.min(range.left + 500) {
                    let format = &mut s.cells.entry((r, c)).or_default().format;
                    let head = r == range.top;
                    format.bold = head;
                    format.color = head.then(|| ink.to_owned());
                    format.fill = match (head, (r - range.top) % 2) {
                        (true, _) => Some(color.to_owned()),
                        (_, 0) => Some(stripe.to_owned()),
                        _ => None,
                    };
                    format.borders = if r == bottom { 4 } else { 0 };
                }
            }
        })
    }

    /// Joins a block into one cell, or separates the joined ones it touches.
    pub fn merge(&mut self, sheet: usize, range: Range, join: bool) -> bool {
        let range = range.normalized();
        self.change_sheet(sheet, |s| {
            s.merges.retain(|m| !m.overlaps(&range));
            if !join || (range.top == range.bottom && range.left == range.right) {
                return;
            }
            // Keeps the first text of the block, wherever it is.
            let inside = |(r, c): &(u32, u32)| range.contains(*r, *c);
            let first = s.cells.iter().find(|(at, cell)| inside(at) && !cell.raw.is_empty());
            let raw = first.map(|(_, cell)| cell.raw.clone());
            for (_, cell) in s.cells.iter_mut().filter(|(at, _)| inside(at)) {
                cell.raw.clear();
            }
            if let Some(raw) = raw {
                s.cells.entry((range.top, range.left)).or_default().raw = raw;
            }
            s.merges.push(range);
        })
    }

    pub fn freeze(&mut self, sheet: usize, rows: u32, cols: u32) -> bool {
        self.change_sheet(sheet, |s| s.frozen = (rows.min(50), cols.min(20)))
    }

    /// Sets the width of some columns. None goes back to the default.
    pub fn set_widths(&mut self, sheet: usize, cols: &[(u32, Option<u32>)]) -> bool {
        self.change_sheet(sheet, |s| set_sizes(&mut s.widths, cols, 30))
    }

    pub fn set_heights(&mut self, sheet: usize, rows: &[(u32, Option<u32>)]) -> bool {
        self.change_sheet(sheet, |s| set_sizes(&mut s.heights, rows, 16))
    }

    /// Where Ctrl and an arrow go: the end of a run of filled cells, or the start of the next one.
    pub fn edge(&self, sheet: usize, row: u32, col: u32, down: i64, right: i64) -> (u32, u32) {
        let (rows, cols) = self.used(sheet);
        let filled = |(r, c): (u32, u32)| *self.values.get(sheet, r, c) != Value::Empty;
        let next = |(r, c): (u32, u32)| {
            let r = u32::try_from(i64::from(r) + down).ok().filter(|r| *r < MAX_ROWS)?;
            let c = u32::try_from(i64::from(c) + right).ok().filter(|c| *c < MAX_COLS)?;
            Some((r, c))
        };
        let mut at = (row, col);
        let run = filled(at) && next(at).is_some_and(filled);
        while let Some(to) = next(at) {
            if run && !filled(to) {
                break;
            }
            if to.0 > rows && down > 0 || to.1 > cols && right > 0 {
                // Nothing further. Excel goes to the end of the sheet, which is rarely useful.
                break;
            }
            at = to;
            if !run && filled(at) {
                break;
            }
        }
        at
    }

    /// Inserts (`count > 0`) or deletes (`count < 0`) rows at `at`.
    pub fn shift_rows(&mut self, sheet: usize, at: u32, count: i64) -> bool {
        self.shift(sheet, Axis::Rows, at, count)
    }

    pub fn shift_cols(&mut self, sheet: usize, at: u32, count: i64) -> bool {
        self.shift(sheet, Axis::Cols, at, count)
    }

    fn shift(&mut self, sheet: usize, axis: Axis, at: u32, count: i64) -> bool {
        if count.unsigned_abs() > u64::from(MAX_ROWS) {
            return false;
        }
        self.change(|book| {
            let Some(name) = book.sheets.get(sheet).map(|s| s.name.to_lowercase()) else { return };
            for (i, s) in book.sheets.iter_mut().enumerate() {
                rewrite_formulas(s, |r| {
                    let here = r.sheet.as_ref().map_or(i == sheet, |n| n.to_lowercase() == name);
                    if here { refs::shift(r, axis, at, count) } else { Some(r) }
                });
            }
            let s = Arc::make_mut(&mut book.sheets[sheet]);
            s.cells = std::mem::take(&mut s.cells)
                .into_iter()
                .filter_map(|((r, c), cell)| {
                    let position = match axis {
                        Axis::Rows => (refs::shifted(r, at, count, MAX_ROWS)?, c),
                        Axis::Cols => (r, refs::shifted(c, at, count, MAX_COLS)?),
                    };
                    Some((position, cell))
                })
                .collect();
            s.charts
                .retain_mut(|chart| chart.range.shifted(axis, at, count).map(|r| chart.range = r).is_some());
            s.filter = s.filter.take().and_then(|f| f.shifted(axis, at, count));
            s.merges.retain_mut(|m| {
                let moved = m.shifted(axis, at, count);
                moved.map(|r| *m = r).is_some() && (m.top < m.bottom || m.left < m.right)
            });
            let (sizes, max) = match axis {
                Axis::Rows => (&mut s.heights, MAX_ROWS),
                Axis::Cols => (&mut s.widths, MAX_COLS),
            };
            *sizes = std::mem::take(sizes)
                .into_iter()
                .filter_map(|(i, size)| Some((refs::shifted(i, at, count, max)?, size)))
                .collect();
        })
    }

    /// Sorts the rows of a range by one of its columns. Empty cells go last, as in Excel.
    pub fn sort(&mut self, sheet: usize, range: Range, col: u32, descending: bool) -> bool {
        let range = range.normalized();
        let Some(source) = self.book.sheets.get(sheet).cloned() else { return false };
        let bottom = range.bottom.min(used(&source).0);
        if bottom < range.top {
            return false;
        }
        let mut order: Vec<u32> = (range.top..=bottom).collect();
        order.sort_by(|a, b| {
            let (x, y) = (self.values.get(sheet, *a, col), self.values.get(sheet, *b, col));
            match (x == &Value::Empty, y == &Value::Empty) {
                (false, false) if descending => compare(y, x),
                (false, false) => compare(x, y),
                (x, y) => x.cmp(&y),
            }
        });
        self.change_sheet(sheet, |s| {
            s.cells.retain(|(r, c), _| {
                !(range.top..=bottom).contains(r) || !(range.left..=range.right).contains(c)
            });
            for (row, from) in (range.top..).zip(order) {
                for (&(_, c), cell) in source.cells.range((from, range.left)..=(from, range.right)) {
                    let mut cell = cell.clone();
                    cell.raw = refs::translate(&cell.raw, i64::from(row) - i64::from(from), 0);
                    s.cells.insert((row, c), cell);
                }
            }
        })
    }

    pub fn set_filter(&mut self, sheet: usize, filter: Option<Filter>) -> bool {
        self.change_sheet(sheet, |s| {
            s.filter = filter.map(|f| Filter { range: f.range.normalized(), ..f });
        })
    }

    /// Adds a chart, or replaces the one with the same id. Id 0 asks for a new one.
    pub fn put_chart(&mut self, sheet: usize, mut chart: Chart) -> bool {
        chart.range = chart.range.normalized();
        self.change_sheet(sheet, |s| match s.charts.iter_mut().find(|c| c.id == chart.id && chart.id != 0) {
            Some(old) => *old = chart,
            None => {
                chart.id = s.charts.iter().map(|c| c.id).max().unwrap_or(0) + 1;
                s.charts.push(chart);
            }
        })
    }

    pub fn delete_chart(&mut self, sheet: usize, id: u32) -> bool {
        self.change_sheet(sheet, |s| s.charts.retain(|c| c.id != id))
    }

    /// Adds an empty sheet at the end.
    pub fn add_sheet(&mut self) -> bool {
        self.change(|book| {
            let name = (1..).map(|n| format!("Hoja {n}")).find(|n| book.find_sheet(n).is_none());
            book.sheets.push(Arc::new(Sheet { name: name.unwrap_or_default(), ..Sheet::default() }));
        })
    }

    /// Renames a sheet and the formulas that use it. Refuses empty and repeated names.
    pub fn rename_sheet(&mut self, sheet: usize, name: &str) -> bool {
        let name = name.trim();
        let taken = self.book.find_sheet(name).is_some_and(|i| i != sheet);
        if name.is_empty() || name.chars().count() > 60 || name.contains(['"', '!']) || taken {
            return false;
        }
        self.change(|book| {
            let Some(old) = book.sheets.get(sheet).map(|s| s.name.to_lowercase()) else { return };
            for s in &mut book.sheets {
                rewrite_formulas(s, |mut r| {
                    if r.sheet.as_ref().is_some_and(|n| n.to_lowercase() == old) {
                        r.sheet = Some(name.to_owned());
                    }
                    Some(r)
                });
            }
            Arc::make_mut(&mut book.sheets[sheet]).name = name.to_owned();
        })
    }

    /// Deletes a sheet, unless it is the only one.
    pub fn delete_sheet(&mut self, sheet: usize) -> bool {
        if self.book.sheets.len() < 2 || sheet >= self.book.sheets.len() {
            return false;
        }
        self.change(|book| {
            let gone = book.sheets.remove(sheet).name.to_lowercase();
            for s in &mut book.sheets {
                rewrite_formulas(s, |r| {
                    (!r.sheet.as_ref().is_some_and(|n| n.to_lowercase() == gone)).then_some(r)
                });
            }
        })
    }

    /// Puts a copy of a sheet after it. Its formulas about itself stay in the copy.
    pub fn copy_sheet(&mut self, sheet: usize) -> bool {
        let Some(original) = self.book.sheets.get(sheet) else { return false };
        let mut copy = Sheet::clone(original);
        let base: String = original.name.chars().take(50).collect();
        let name = (2..).map(|n| format!("{base} ({n})")).find(|n| self.book.find_sheet(n).is_none());
        copy.name = name.unwrap_or_default();
        self.change(|book| book.sheets.insert(sheet + 1, Arc::new(copy)))
    }

    pub fn move_sheet(&mut self, sheet: usize, to: usize) -> bool {
        let count = self.book.sheets.len();
        if sheet >= count || to >= count || sheet == to {
            return false;
        }
        self.change(|book| {
            let moved = book.sheets.remove(sheet);
            book.sheets.insert(to, moved);
        })
    }

    /// Filled or formatted cells of a block.
    pub fn view(&self, sheet: usize, range: Range) -> Vec<CellView> {
        let range = range.normalized();
        let Some(s) = self.book.sheets.get(sheet) else { return Vec::new() };
        s.cells
            .range((range.top, range.left)..=(range.bottom, range.right))
            .filter(|((r, c), _)| range.contains(*r, *c))
            .map(|(&(row, col), cell)| CellView {
                row,
                col,
                raw: cell.raw.clone(),
                value: self.values.get(sheet, row, col).clone(),
                format: cell.format.clone(),
            })
            .collect()
    }

    /// Last used row and column.
    pub fn used(&self, sheet: usize) -> (u32, u32) {
        self.book.sheets.get(sheet).map_or((0, 0), |s| used(s))
    }

    /// Text of a cell, as filters compare it.
    fn text(&self, sheet: usize, row: u32, col: u32) -> String {
        match self.values.get(sheet, row, col) {
            Value::Error(e) => e.as_str().to_owned(),
            v => v.to_text().unwrap_or_default(),
        }
    }

    /// Different texts in a column of the filtered range, in order, to choose from.
    pub fn filter_options(&self, sheet: usize, range: Range, col: u32) -> Vec<String> {
        let range = range.normalized();
        let mut rows: Vec<u32> = (range.top + 1..=range.bottom.min(self.used(sheet).0)).collect();
        rows.sort_by(|a, b| compare(self.values.get(sheet, *a, col), self.values.get(sheet, *b, col)));
        let mut options: Vec<String> = Vec::new();
        for row in rows {
            let text = self.text(sheet, row, col);
            if options.last() != Some(&text) && !options.contains(&text) {
                options.push(text);
            }
        }
        options
    }

    pub fn hidden_rows(&self, sheet: usize) -> Vec<u32> {
        let Some(filter) = self.book.sheets.get(sheet).and_then(|s| s.filter.as_ref()) else {
            return Vec::new();
        };
        let last = filter.range.bottom.min(self.used(sheet).0);
        (filter.range.top + 1..=last)
            .filter(|row| {
                filter.columns.iter().any(|(col, allowed)| !allowed.contains(&self.text(sheet, *row, *col)))
            })
            .collect()
    }

    /// Every value of a block, row by row, limited to the used part. For charts and copying.
    pub fn table(&self, sheet: usize, range: Range) -> Vec<Vec<Value>> {
        let range = range.normalized();
        if sheet >= self.book.sheets.len() {
            return Vec::new();
        }
        let (rows, cols) = self.used(sheet);
        let area = Area {
            sheet,
            top: range.top,
            left: range.left,
            bottom: range.bottom.min(rows),
            right: range.right.min(cols),
        };
        if area.bottom < area.top || area.right < area.left {
            return Vec::new();
        }
        let mut table = vec![vec![Value::Empty; area.cols() as usize]; area.rows() as usize];
        for ((r, c), v) in self.values.cells(area) {
            table[(r - area.top) as usize][(c - area.left) as usize] = v.clone();
        }
        table
    }
}

fn set_sizes(sizes: &mut BTreeMap<u32, u32>, changes: &[(u32, Option<u32>)], min: u32) {
    for (at, size) in changes {
        match size {
            Some(size) => sizes.insert(*at, (*size).clamp(min, 1000)),
            None => sizes.remove(at),
        };
    }
}

fn used(sheet: &Sheet) -> (u32, u32) {
    let rows = sheet.cells.keys().next_back().map_or(0, |k| k.0);
    (rows, sheet.cells.keys().map(|k| k.1).max().unwrap_or(0))
}

/// Drops cells that hold nothing, so that files stay small and sheets compare equal.
fn sheet_cleanup(sheet: &mut Sheet) {
    sheet.cells.retain(|_, cell| *cell != Cell::default());
}

fn rewrite_formulas(
    sheet: &mut Arc<Sheet>,
    mut change: impl FnMut(refs::Reference) -> Option<refs::Reference>,
) {
    // Copy the sheet only if some formula really changes.
    let changed: Vec<_> = sheet
        .cells
        .iter()
        .filter_map(|(at, cell)| {
            let raw = refs::rewrite(&cell.raw, &mut change);
            (raw != cell.raw).then_some((*at, raw))
        })
        .collect();
    if changed.is_empty() {
        return;
    }
    let sheet = Arc::make_mut(sheet);
    for (at, raw) in changed {
        if let Some(cell) = sheet.cells.get_mut(&at) {
            cell.raw = raw;
        }
    }
}

impl Filter {
    fn shifted(self, axis: Axis, at: u32, count: i64) -> Option<Self> {
        let range = self.range.shifted(axis, at, count)?;
        let columns = match axis {
            Axis::Rows => self.columns,
            Axis::Cols => self
                .columns
                .into_iter()
                .filter_map(|(c, v)| Some((refs::shifted(c, at, count, MAX_COLS)?, v)))
                .collect(),
        };
        // Without its header row there is nothing left to filter by.
        (axis == Axis::Cols || refs::shifted(self.range.top, at, count, MAX_ROWS).is_some())
            .then_some(Self { range, columns })
    }
}
