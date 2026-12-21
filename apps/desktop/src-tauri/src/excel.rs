//! Reads and writes the spreadsheet files of other programs.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Arc;

use calamine::{Data, Reader, open_workbook_auto};
use nexus_core::{Align, Cell, ChartKind, Editor, Format, NumberFormat, Sheet, Value, Workbook, to_excel};
use rust_xlsxwriter as xlsx;

use crate::error::Error;

pub fn read(path: &Path) -> Result<Workbook, Error> {
    let extension = path.extension().and_then(|e| e.to_str()).unwrap_or_default().to_lowercase();
    if extension == "csv" || extension == "tsv" {
        let bytes = std::fs::read(path)?;
        // Older Spanish spreadsheets save CSV as Latin-1.
        let text =
            String::from_utf8(bytes).unwrap_or_else(|e| e.into_bytes().iter().map(|b| *b as char).collect());
        let cells = parse_csv(text.trim_start_matches('\u{feff}'), (extension == "tsv").then_some('\t'));
        let sheet = Sheet { name: "Hoja 1".into(), cells, ..Sheet::default() };
        return Ok(Workbook { sheets: vec![Arc::new(sheet)] });
    }

    let mut source = open_workbook_auto(path).map_err(|_| Error::UnsupportedFile)?;
    let mut sheets = Vec::new();
    for name in source.sheet_names() {
        let Ok(values) = source.worksheet_range(&name) else { continue };
        let mut cells = BTreeMap::new();
        let (top, left) = values.start().unwrap_or_default();
        for (r, c, value) in values.used_cells() {
            let mut format = Format::default();
            let raw = match value {
                Data::Empty | Data::Error(_) => continue,
                Data::Int(n) => n.to_string(),
                Data::Float(n) => n.to_string(),
                Data::Bool(b) => if *b { "VERDADERO" } else { "FALSO" }.to_owned(),
                Data::DateTime(d) => {
                    format.number = NumberFormat::Date;
                    d.as_f64().to_string()
                }
                Data::String(s) => literal(s),
                Data::DateTimeIso(s) | Data::DurationIso(s) => s.split('T').next().unwrap_or(s).to_owned(),
            };
            cells.insert((top + r as u32, left + c as u32), Cell { raw, format });
        }
        if let Ok(formulas) = source.worksheet_formula(&name) {
            let (top, left) = formulas.start().unwrap_or_default();
            for (r, c, formula) in formulas.used_cells().filter(|(_, _, f)| !f.is_empty()) {
                let cell: &mut Cell = cells.entry((top + r as u32, left + c as u32)).or_default();
                cell.raw = format!("={}", formula.trim_start_matches('='));
            }
        }
        cells.retain(|(r, c), _| *r < nexus_core::MAX_ROWS && *c < nexus_core::MAX_COLS);
        sheets.push(Arc::new(Sheet { name, cells, ..Sheet::default() }));
    }
    if sheets.is_empty() { Err(Error::UnsupportedFile) } else { Ok(Workbook { sheets }) }
}

/// Marks text that would otherwise be read back as something else.
fn literal(text: &str) -> String {
    let ambiguous = text.starts_with(['=', '\'']) || Cell { raw: text.into(), ..Cell::default() }.is_number();
    if ambiguous { format!("'{text}") } else { text.to_owned() }
}

/// Without a given separator, uses whichever of `;`, `,` and tab the first line has most of.
fn parse_csv(text: &str, separator: Option<char>) -> BTreeMap<(u32, u32), Cell> {
    let first = text.lines().next().unwrap_or_default();
    let separator = separator.unwrap_or_else(|| {
        [',', '\t', ';'].into_iter().max_by_key(|s| first.matches(*s).count()).unwrap_or(',')
    });
    let mut cells = BTreeMap::new();
    let (mut row, mut col) = (0, 0);
    let mut field = String::new();
    let mut quoted = false;
    let mut chars = text.chars().peekable();
    let mut store = |row: u32, col: u32, field: &mut String| {
        let raw = std::mem::take(field);
        if !raw.is_empty() && row < nexus_core::MAX_ROWS && col < nexus_core::MAX_COLS {
            // A formula in a CSV is text: running it could surprise whoever opens the file.
            let raw = if raw.starts_with('=') { format!("'{raw}") } else { raw };
            cells.insert((row, col), Cell { raw, ..Cell::default() });
        }
    };
    while let Some(c) = chars.next() {
        match c {
            '"' if quoted && chars.next_if_eq(&'"').is_some() => field.push('"'),
            '"' if quoted || field.is_empty() => quoted = !quoted,
            c if quoted => field.push(c),
            c if c == separator => {
                store(row, col, &mut field);
                col += 1;
            }
            '\r' => {}
            '\n' => {
                store(row, col, &mut field);
                (row, col) = (row + 1, 0);
            }
            c => field.push(c),
        }
    }
    store(row, col, &mut field);
    cells
}

pub fn write(editor: &Editor) -> Result<Vec<u8>, Error> {
    let mut book = xlsx::Workbook::new();
    let names = excel_names(editor);
    for (index, sheet) in editor.book().sheets.iter().enumerate() {
        let out = book.add_worksheet();
        out.set_name(&names[index])?;
        for (col, width) in &sheet.widths {
            out.set_column_width_pixels(*col as u16, *width)?;
        }
        for (row, height) in &sheet.heights {
            out.set_row_height_pixels(*row, *height)?;
        }
        if sheet.frozen != (0, 0) {
            out.set_freeze_panes(sheet.frozen.0, sheet.frozen.1 as u16)?;
        }
        for m in &sheet.merges {
            out.merge_range(m.top, m.left as u16, m.bottom, m.right as u16, "", &xlsx::Format::new())?;
        }
        if let Some(filter) = sheet.filter.as_ref().filter(|f| f.columns.is_empty()) {
            let r = filter.range;
            out.autofilter(r.top, r.left as u16, r.bottom, r.right as u16)?;
        }
        let (rows, cols) = editor.used(index);
        let all = nexus_core::Range { top: 0, left: 0, bottom: rows, right: cols };
        for cell in editor.view(index, all) {
            let (row, col) = (cell.row, cell.col as u16);
            let format = excel_format(&cell.format);
            // Excel refers to sheets by name, so formulas keep working only if no name changed.
            let same_names = names.iter().zip(&editor.book().sheets).all(|(a, b)| *a == b.name);
            if let Some(formula) = to_excel(&cell.raw).filter(|_| same_names || !cell.raw.contains('!')) {
                let result = cell.value.to_text().unwrap_or_default();
                out.write_formula_with_format(
                    row,
                    col,
                    xlsx::Formula::new(formula).set_result(result),
                    &format,
                )?;
                continue;
            }
            match cell.value {
                Value::Empty => out.write_blank(row, col, &format)?,
                Value::Number(n) => out.write_number_with_format(row, col, n, &format)?,
                Value::Text(t) => out.write_string_with_format(row, col, t, &format)?,
                Value::Bool(b) => out.write_boolean_with_format(row, col, b, &format)?,
                Value::Error(e) => out.write_string_with_format(row, col, e.as_str(), &format)?,
            };
        }
        for chart in &sheet.charts {
            let r = chart.range;
            let mut out_chart = xlsx::Chart::new(match chart.kind {
                ChartKind::Column => xlsx::ChartType::Column,
                ChartKind::Bar => xlsx::ChartType::Bar,
                ChartKind::Line => xlsx::ChartType::Line,
                ChartKind::Pie => xlsx::ChartType::Pie,
            });
            let name = names[index].as_str();
            for col in r.left + 1..=r.right {
                out_chart
                    .add_series()
                    .set_name((name, r.top, col as u16))
                    .set_categories((name, r.top + 1, r.left as u16, r.bottom, r.left as u16))
                    .set_values((name, r.top + 1, col as u16, r.bottom, col as u16));
            }
            out_chart.title().set_name(&chart.title);
            out_chart.set_width(chart.width as u32).set_height(chart.height as u32);
            out.insert_chart_with_offset(0, 0, &out_chart, chart.x as u32, chart.y as u32)?;
        }
    }
    Ok(book.save_to_buffer()?)
}

/// Sheet names cut to Excel's rules: 31 characters, some of them forbidden, and no repeats.
fn excel_names(editor: &Editor) -> Vec<String> {
    let mut names: Vec<String> = Vec::new();
    for sheet in &editor.book().sheets {
        let clean: String =
            sheet.name.chars().map(|c| if r"[]:*?/\".contains(c) { '-' } else { c }).collect();
        let clean = clean.trim_matches('\'');
        let mut name: String = clean.chars().take(31).collect();
        for n in 2.. {
            if !name.is_empty() && !names.iter().any(|m| m.to_lowercase() == name.to_lowercase()) {
                break;
            }
            name = format!("{} {n}", clean.chars().take(26).collect::<String>());
        }
        names.push(name);
    }
    names
}

fn excel_format(format: &Format) -> xlsx::Format {
    let mut out = xlsx::Format::new();
    let decimals = |default: u8| match format.decimals.unwrap_or(default) {
        0 => String::new(),
        n => format!(".{}", "0".repeat(n.into())),
    };
    let number = match format.number {
        NumberFormat::General => format.decimals.map(|_| format!("0{}", decimals(0))),
        NumberFormat::Number => Some(format!("#,##0{}", decimals(2))),
        NumberFormat::Percent => Some(format!("0{}%", decimals(0))),
        NumberFormat::Currency => Some(match format.currency.as_deref() {
            None | Some("EUR") => format!("#,##0{} €", decimals(2)),
            // Excel reads the code in brackets as the currency.
            Some(code) => format!("[${code}] #,##0{}", decimals(2)),
        }),
        NumberFormat::Date => Some("dd/mm/yyyy".to_owned()),
    };
    if let Some(number) = number {
        out = out.set_num_format(number);
    }
    if format.bold {
        out = out.set_bold();
    }
    if format.italic {
        out = out.set_italic();
    }
    if format.underline {
        out = out.set_underline(xlsx::FormatUnderline::Single);
    }
    if format.strike {
        out = out.set_font_strikethrough();
    }
    if format.wrap {
        out = out.set_text_wrap();
    }
    if let Some(size) = format.size {
        out = out.set_font_size(f64::from(size) * 0.75);
    }
    let thin = xlsx::FormatBorder::Thin;
    if format.borders & 1 != 0 {
        out = out.set_border_top(thin);
    }
    if format.borders & 2 != 0 {
        out = out.set_border_right(thin);
    }
    if format.borders & 4 != 0 {
        out = out.set_border_bottom(thin);
    }
    if format.borders & 8 != 0 {
        out = out.set_border_left(thin);
    }
    if let Some(color) = &format.color {
        out = out.set_font_color(color.as_str());
    }
    if let Some(fill) = &format.fill {
        out = out.set_background_color(fill.as_str());
    }
    match format.align {
        Some(Align::Left) => out.set_align(xlsx::FormatAlign::Left),
        Some(Align::Center) => out.set_align(xlsx::FormatAlign::Center),
        Some(Align::Right) => out.set_align(xlsx::FormatAlign::Right),
        None => out,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use nexus_core::{CellInput, Range};

    #[test]
    fn excel_round_trip() {
        let mut editor = Editor::new(Workbook::new(), || 46_377.0);
        let input = |row, col, raw: &str| CellInput { row, col, raw: raw.into() };
        editor.set_cells(
            0,
            vec![
                input(0, 0, "Mes"),
                input(1, 0, "1,5"),
                input(2, 0, "2"),
                input(3, 0, "=SUMA(A2:A3)"),
                input(1, 1, "21/12/2026"),
                input(2, 1, "'007"),
            ],
        );
        editor.rename_sheet(0, "Año 2027");
        let chart = nexus_core::Chart {
            id: 0,
            kind: ChartKind::Line,
            title: "Ventas".into(),
            range: Range { top: 0, left: 0, bottom: 2, right: 1 },
            x: 10.0,
            y: 10.0,
            width: 300.0,
            height: 200.0,
        };
        editor.put_chart(0, chart);

        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.xlsx");
        std::fs::write(&path, write(&editor).unwrap()).unwrap();
        let book = read(&path).unwrap();
        assert_eq!(book.sheets[0].name, "Año 2027");
        let raw = |r, c| book.sheets[0].cells[&(r, c)].raw.clone();
        assert_eq!([raw(0, 0), raw(1, 0), raw(3, 0), raw(2, 1)], ["Mes", "1.5", "=SUM(A2:A3)", "'007"]);
        assert_eq!(book.sheets[0].cells[&(1, 1)].format.number, NumberFormat::Date);
        assert_eq!(raw(1, 1), "46377");
    }

    #[test]
    fn csv_quotes_and_separators() {
        let cells = parse_csv("a;\"b;\"\"c\"\"\nd\";1,5\r\n\r\n=1+1;x", None);
        let raw = |r, c| cells.get(&(r, c)).map(|c| c.raw.as_str());
        assert_eq!([raw(0, 0), raw(0, 1), raw(0, 2)], [Some("a"), Some("b;\"c\"\nd"), Some("1,5")]);
        assert_eq!([raw(1, 0), raw(2, 0), raw(2, 1)], [None, Some("'=1+1"), Some("x")]);
    }
}
