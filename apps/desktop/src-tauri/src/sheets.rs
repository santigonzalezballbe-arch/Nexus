//! Commands for Nexus Sheets. The open workbook lives here, and the webview asks for what it shows.

use std::sync::Mutex;

use nexus_core::{CellInput, CellView, Chart, Editor, Filter, FormatPatch, Range, Value, Workbook};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

use crate::db::Db;
use crate::error::Error;
use crate::files::{self, RecentItem};
use crate::{excel, library};

/// Only one document is open at a time.
#[derive(Default)]
pub struct OpenSheet(Mutex<Option<Editor>>);

/// Contents of a .nxsheet file.
#[derive(Serialize, Deserialize)]
struct SheetFile {
    format: String,
    version: u32,
    #[serde(flatten)]
    book: Workbook,
}

pub fn serialize(book: Workbook) -> Result<String, Error> {
    let file = SheetFile { format: "nexus-sheet".into(), version: 1, book };
    serde_json::to_string(&file).map_err(|_| Error::UnsupportedFile)
}

/// What the UI needs besides the cells.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SheetInfo {
    name: String,
    widths: Vec<(u32, u32)>,
    heights: Vec<(u32, u32)>,
    merges: Vec<Range>,
    /// Rows and columns that stay in view.
    frozen: (u32, u32),
    charts: Vec<Chart>,
    filter: Option<Filter>,
    hidden_rows: Vec<u32>,
    rows: u32,
    cols: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BookInfo {
    sheets: Vec<SheetInfo>,
    can_undo: bool,
    can_redo: bool,
    /// Whether the last edit changed anything.
    changed: bool,
}

fn info(editor: &Editor, changed: bool) -> BookInfo {
    let sheets = editor.book().sheets.iter().enumerate().map(|(i, s)| {
        let (rows, cols) = editor.used(i);
        SheetInfo {
            name: s.name.clone(),
            widths: s.widths.iter().map(|(c, w)| (*c, *w)).collect(),
            heights: s.heights.iter().map(|(r, h)| (*r, *h)).collect(),
            merges: s.merges.clone(),
            frozen: s.frozen,
            charts: s.charts.clone(),
            filter: s.filter.clone(),
            hidden_rows: editor.hidden_rows(i),
            rows,
            cols,
        }
    });
    BookInfo { sheets: sheets.collect(), can_undo: editor.can_undo(), can_redo: editor.can_redo(), changed }
}

/// Every edit the UI can make. Each one is a single undo step.
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Edit {
    Set { sheet: usize, cells: Vec<CellInput> },
    Clear { sheet: usize, range: Range },
    Format { sheet: usize, range: Range, format: FormatPatch },
    Copy { from_sheet: usize, from: Range, sheet: usize, to: Range },
    ClearFormat { sheet: usize, range: Range },
    /// Sizes in pixels, or null for the default one.
    Widths { sheet: usize, sizes: Vec<(u32, Option<u32>)> },
    Heights { sheet: usize, sizes: Vec<(u32, Option<u32>)> },
    Table { sheet: usize, range: Range, color: String, ink: String, stripe: String },
    Merge { sheet: usize, range: Range, join: bool },
    Freeze { sheet: usize, rows: u32, cols: u32 },
    Batch { edits: Vec<Edit> },
    Rows { sheet: usize, at: u32, count: i64 },
    Cols { sheet: usize, at: u32, count: i64 },
    Sort { sheet: usize, range: Range, col: u32, descending: bool },
    Filter { sheet: usize, filter: Option<Filter> },
    PutChart { sheet: usize, chart: Chart },
    DeleteChart { sheet: usize, id: u32 },
    AddSheet,
    CopySheet { sheet: usize },
    MoveSheet { sheet: usize, to: usize },
    RenameSheet { sheet: usize, name: String },
    DeleteSheet { sheet: usize },
    Undo,
    Redo,
}

/// Local date and time as a spreadsheet serial number.
fn now() -> f64 {
    let elapsed = chrono::Local::now().naive_local() - chrono::DateTime::UNIX_EPOCH.naive_utc();
    25_569.0 + elapsed.num_seconds() as f64 / 86_400.0
}

fn with<T>(open: &OpenSheet, action: impl FnOnce(&mut Editor) -> T) -> Result<T, Error> {
    open.0.lock().unwrap().as_mut().map(action).ok_or(Error::Missing)
}

/// Opens the text of a .nxsheet file. A new file is empty.
#[tauri::command(async)]
pub fn sheet_open(open: State<'_, OpenSheet>, content: String) -> Result<BookInfo, Error> {
    let book = if content.trim().is_empty() {
        Workbook::new()
    } else {
        let file: SheetFile = serde_json::from_str(&content).map_err(|_| Error::UnsupportedFile)?;
        if file.format != "nexus-sheet" || file.version != 1 {
            return Err(Error::UnsupportedFile);
        }
        file.book
    };
    let editor = Editor::new(book, now);
    let result = info(&editor, false);
    *open.0.lock().unwrap() = Some(editor);
    Ok(result)
}

#[tauri::command(async)]
pub fn sheet_serialize(open: State<'_, OpenSheet>) -> Result<String, Error> {
    with(&open, |e| serialize(e.book().clone()))?
}

#[tauri::command(async)]
pub fn sheet_view(open: State<'_, OpenSheet>, sheet: usize, range: Range) -> Result<Vec<CellView>, Error> {
    with(&open, |e| e.view(sheet, range))
}

#[tauri::command(async)]
pub fn sheet_table(open: State<'_, OpenSheet>, sheet: usize, range: Range) -> Result<Vec<Vec<Value>>, Error> {
    with(&open, |e| e.table(sheet, range))
}

#[tauri::command(async)]
pub fn sheet_filter_options(
    open: State<'_, OpenSheet>,
    sheet: usize,
    range: Range,
    col: u32,
) -> Result<Vec<String>, Error> {
    with(&open, |e| e.filter_options(sheet, range, col))
}

/// Where Ctrl and an arrow go from a cell.
#[tauri::command(async)]
pub fn sheet_edge(
    open: State<'_, OpenSheet>,
    sheet: usize,
    row: u32,
    col: u32,
    down: i64,
    right: i64,
) -> Result<(u32, u32), Error> {
    with(&open, |e| e.edge(sheet, row, col, down, right))
}

#[tauri::command(async)]
pub fn sheet_edit(open: State<'_, OpenSheet>, edit: Edit) -> Result<BookInfo, Error> {
    with(&open, |e| {
        let changed = apply(e, edit);
        info(e, changed)
    })
}

/// Returns whether anything changed.
fn apply(e: &mut Editor, edit: Edit) -> bool {
    match edit {
        Edit::Set { sheet, cells } => e.set_cells(sheet, cells),
        Edit::Clear { sheet, range } => e.clear(sheet, range),
        Edit::Format { sheet, range, format } => e.format(sheet, range, &format),
        Edit::ClearFormat { sheet, range } => e.clear_format(sheet, range),
        Edit::Copy { from_sheet, from, sheet, to } => e.copy(from_sheet, from, sheet, to),
        Edit::Widths { sheet, sizes } => e.set_widths(sheet, &sizes),
        Edit::Heights { sheet, sizes } => e.set_heights(sheet, &sizes),
        Edit::Table { sheet, range, color, ink, stripe } => e.style_table(sheet, range, &color, &ink, &stripe),
        Edit::Merge { sheet, range, join } => e.merge(sheet, range, join),
        Edit::Freeze { sheet, rows, cols } => e.freeze(sheet, rows, cols),
        Edit::Rows { sheet, at, count } => e.shift_rows(sheet, at, count),
        Edit::Cols { sheet, at, count } => e.shift_cols(sheet, at, count),
        Edit::Sort { sheet, range, col, descending } => e.sort(sheet, range, col, descending),
        Edit::Filter { sheet, filter } => e.set_filter(sheet, filter),
        Edit::PutChart { sheet, chart } => e.put_chart(sheet, chart),
        Edit::DeleteChart { sheet, id } => e.delete_chart(sheet, id),
        Edit::AddSheet => e.add_sheet(),
        Edit::CopySheet { sheet } => e.copy_sheet(sheet),
        Edit::MoveSheet { sheet, to } => e.move_sheet(sheet, to),
        Edit::RenameSheet { sheet, name } => e.rename_sheet(sheet, &name),
        Edit::DeleteSheet { sheet } => e.delete_sheet(sheet),
        Edit::Batch { edits } => e.as_one(|e| edits.into_iter().for_each(|edit| {
            apply(e, edit);
        })),
        Edit::Undo => e.undo(),
        Edit::Redo => e.redo(),
    }
}

/// The beginning of a workbook that is not open, for the previews of the templates.
#[derive(Serialize)]
pub struct Built {
    content: String,
    sheet: SheetInfo,
    cells: Vec<CellView>,
    /// Data of each chart of the first sheet.
    tables: Vec<Vec<Vec<Value>>>,
}

/// Makes a workbook from edits, without touching the open one.
#[tauri::command(async)]
pub fn sheet_build(edits: Vec<Edit>, shown: Range) -> Result<Built, Error> {
    let mut editor = Editor::new(Workbook::new(), now);
    for edit in edits {
        apply(&mut editor, edit);
    }
    let sheet = info(&editor, false).sheets.swap_remove(0);
    let tables = sheet.charts.iter().map(|c| editor.table(0, c.range)).collect();
    Ok(Built { content: serialize(editor.book().clone())?, cells: editor.view(0, shown), tables, sheet })
}

/// Lets the user pick an Excel, OpenDocument or CSV file and makes a .nxsheet copy in the library.
#[tauri::command(async)]
pub fn sheet_import(
    app: AppHandle,
    db: State<'_, Db>,
    window: WebviewWindow,
) -> Result<Option<RecentItem>, Error> {
    let dialog = app.dialog().file().set_parent(&window);
    let dialog = dialog.add_filter("Hojas de cálculo", &["xlsx", "xls", "xlsb", "ods", "csv", "tsv"]);
    let Some(source) = dialog.blocking_pick_file().and_then(|p| p.into_path().ok()) else { return Ok(None) };
    let content = serialize(excel::read(&source)?)?;
    let name = source.file_stem().unwrap_or_default().to_string_lossy();
    let dir = files::library_dir(&app)?;
    let path = library::create_unique(&dir, library::NewItemKind::Sheet, &name)?;
    library::write_atomic(&path, content.as_bytes())?;
    files::remember(&db, &path).map(Some)
}

/// The open workbook as an .xlsx file.
#[tauri::command(async)]
pub fn sheet_to_excel(open: State<'_, OpenSheet>) -> Result<Vec<u8>, Error> {
    with(&open, |e| excel::write(e))?
}
