//! Spreadsheet model and formula engine of Nexus Sheets. No I/O and no UI.

mod calc;
mod date;
mod formula;
mod functions;
mod refs;
mod value;
mod workbook;

pub use formula::to_excel;
pub use value::{ErrorKind, Value};
pub use workbook::{
    Align, Cell, CellInput, CellView, Chart, ChartKind, Editor, Filter, Format, FormatPatch, NumberFormat,
    Range, Sheet, Workbook,
};

/// Same limits as Excel.
pub const MAX_ROWS: u32 = 1_048_576;
pub const MAX_COLS: u32 = 16_384;
