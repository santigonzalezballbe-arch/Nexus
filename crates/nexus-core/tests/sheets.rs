use nexus_core::{
    CellInput, Chart, ChartKind, Editor, ErrorKind, Filter, Format, FormatPatch, Range, Value, Workbook,
};

const NOW: f64 = 46_377.75; // 2026-12-21 18:00

fn editor() -> Editor {
    Editor::new(Workbook::new(), || NOW)
}

/// "B3" to (row, col), for single-letter columns.
fn at(name: &str) -> (u32, u32) {
    (name[1..].parse::<u32>().unwrap() - 1, u32::from(name.as_bytes()[0] - b'A'))
}

fn range(a: &str, b: &str) -> Range {
    let ((top, left), (bottom, right)) = (at(a), at(b));
    Range { top, left, bottom, right }
}

fn set(e: &mut Editor, sheet: usize, cells: &[(&str, &str)]) {
    let input =
        |(name, raw): &(&str, &str)| CellInput { row: at(name).0, col: at(name).1, raw: (*raw).into() };
    e.set_cells(sheet, cells.iter().map(input).collect());
}

fn value(e: &Editor, sheet: usize, name: &str) -> Value {
    e.table(sheet, range(name, name)).first().map_or(Value::Empty, |r| r[0].clone())
}

fn raw(e: &Editor, sheet: usize, name: &str) -> String {
    e.view(sheet, range(name, name)).first().map_or(String::new(), |c| c.raw.clone())
}

fn n(x: f64) -> Value {
    Value::Number(x)
}

fn t(x: &str) -> Value {
    Value::Text(x.into())
}

#[track_caller]
fn check(cells: &[(&str, &str)], cases: &[(&str, Value)]) {
    let mut e = editor();
    set(&mut e, 0, cells);
    for (formula, expected) in cases {
        set(&mut e, 0, &[("Z99", formula)]);
        match (value(&e, 0, "Z99"), expected) {
            (Value::Number(a), Value::Number(b)) => assert!((a - b).abs() < 1e-9, "{formula}: {a} != {b}"),
            (a, b) => assert_eq!(a, *b, "{formula}"),
        }
    }
}

#[test]
fn arithmetic_and_errors() {
    use ErrorKind::{Div0, Name, Num, Ref, Syntax};
    let err = Value::Error;
    check(
        &[("A1", "10"), ("A2", "3,5"), ("A3", "hola")],
        &[
            ("=1+2*3^2", n(19.0)),
            ("=-2^2", n(4.0)),
            ("=(A1+A2)/A2%", n(13.5 / 0.035)),
            ("=2--1", n(3.0)),
            ("=A1&\" \"&A3&\"\"\"\"", t("10 hola\"")),
            ("=0,1+0,2=0,3", Value::Bool(true)),
            ("=A3>A1", Value::Bool(true)),
            ("=\"HOLA\"=A3", Value::Bool(true)),
            ("=B1=0", Value::Bool(true)),
            ("=1/0", err(Div0)),
            ("=A3+1", err(ErrorKind::Value)),
            ("=NADA(1)", err(Name)),
            ("=NADA", err(Name)),
            ("=1+", err(Syntax)),
            ("=Otra!A1", err(Ref)),
            ("=10^400", err(Num)),
            ("=SUM()", err(ErrorKind::Value)),
        ],
    );
}

#[test]
fn functions_work_in_both_languages() {
    let data = [
        ("A1", "Pera"),
        ("B1", "3"),
        ("C1", "2027-01-31"),
        ("A2", "Uva"),
        ("B2", "5"),
        ("C2", "x"),
        ("A3", "Pera"),
        ("B3", "4"),
        ("A4", "Melón"),
        ("B4", "1,5"),
    ];
    check(
        &data,
        &[
            ("=SUMA(B1:B4)", n(13.5)),
            ("=SUM(B:B)", n(13.5)),
            ("=PROMEDIO(B1:B4;6.5)", n(4.0)),
            ("=CONTAR(A1:C4)", n(5.0)),
            ("=COUNTA(A1:C4)", n(10.0)),
            ("=COUNTBLANK(A1:C4)", n(2.0)),
            ("=MAX(B1:B4)-MIN(B1:B4)", n(3.5)),
            ("=MEDIANA(B1:B4)", n(3.5)),
            ("=SUMAR.SI(A1:A4;\"pera\";B1:B4)", n(7.0)),
            ("=CONTAR.SI(B1:B4;\">=3\")", n(3.0)),
            ("=COUNTIF(A1:A4;\"*r*\")", n(2.0)),
            ("=COUNTIF(A1:A6;\"\")", n(2.0)),
            ("=COUNTIF(A1:A4;\"<>Pera\")", n(2.0)),
            ("=SUMIFS(B1:B4;A1:A4;\"Pera\";B1:B4;\">3\")", n(4.0)),
            ("=AVERAGEIF(A1:A4;\"Uva\";B1:B4)", n(5.0)),
            ("=SUMPRODUCT(B1:B2;B3:B4)", n(19.5)),
            ("=SI(B1>2;\"sí\";\"no\")", t("sí")),
            ("=IF(FALSO;1)", Value::Bool(false)),
            ("=SUM(IF(TRUE;B1:B2;B3))", n(8.0)),
            ("=SI.ERROR(1/0;\"mal\")", t("mal")),
            ("=IFS(B1=1;\"a\";B1=3;\"b\")", t("b")),
            ("=Y(B1=3;O(B2=1;B2=5);NO(FALSO))", Value::Bool(true)),
            ("=REDONDEAR(1,005;2)", n(1.01)),
            ("=ROUNDUP(-1.21;1)", n(-1.3)),
            ("=ROUND(1250;-2)", n(1300.0)),
            ("=MOD(-3;2)", n(1.0)),
            ("=BUSCARV(\"Uva\";A1:B4;2;FALSO)", n(5.0)),
            ("=VLOOKUP(\"Kiwi\";A1:B4;2;FALSE)", Value::Error(ErrorKind::Na)),
            ("=XLOOKUP(\"Kiwi\";A1:A4;B1:B4;0)", n(0.0)),
            ("=INDICE(B1:B4;COINCIDIR(\"Uva\";A1:A4;0))", n(5.0)),
            ("=SUM(INDEX(A1:B4;0;2))", n(13.5)),
            ("=MATCH(4;B1:B3;0)", n(3.0)),
            ("=LARGE(B1:B4;2)", n(4.0)),
            ("=RANK(B1;B1:B4)", n(3.0)),
            ("=LARGO(A4)", n(5.0)),
            ("=DERECHA(A4;2)&IZQUIERDA(A4;1)&EXTRAE(A4;2;2)", t("ónMel")),
            ("=UNIRCADENAS(\"-\";VERDADERO;A1:A6)", t("Pera-Uva-Pera-Melón")),
            ("=SUBSTITUTE(A1;\"e\";\"i\")", t("Pira")),
            ("=FIND(\"r\";A1)", n(3.0)),
            ("=HOY()", n(46_377.0)),
            ("=AÑO(C1)*100+MES(C1)", n(202_701.0)),
            ("=DAY(EDATE(C1;1))", n(28.0)),
            ("=WEEKDAY(TODAY();2)", n(1.0)),
            ("=DATE(2027;1;31)=C1", Value::Bool(true)),
            ("=ROW()+COLUMN(C1)", n(102.0)),
            ("=ROUND(PMT(0.01;12;1000);2)", n(-88.85)),
        ],
    );
}

#[test]
fn long_chains_and_cycles() {
    let mut e = editor();
    let mut cells = vec![CellInput { row: 0, col: 0, raw: "1".into() }];
    cells.extend((1..50_000).map(|row| CellInput { row, col: 0, raw: format!("=A{row}+1") }));
    e.set_cells(0, cells);
    assert_eq!(value(&e, 0, "A50000"), n(50_000.0));

    set(
        &mut e,
        0,
        &[("C1", "=C2"), ("C2", "=C3+1"), ("C3", "=C1"), ("C4", "=C1"), ("C5", "=C5"), ("C6", "=SUM(C6:C9)")],
    );
    for cell in ["C1", "C2", "C3", "C4", "C5", "C6"] {
        assert_eq!(value(&e, 0, cell), Value::Error(ErrorKind::Circular), "{cell}");
    }
    set(&mut e, 0, &[("C3", "7")]);
    assert_eq!(value(&e, 0, "C4"), n(8.0));
}

#[test]
fn undo_and_redo() {
    let mut e = editor();
    set(&mut e, 0, &[("A1", "1"), ("A2", "=A1*2")]);
    set(&mut e, 0, &[("A1", "5")]);
    assert_eq!(value(&e, 0, "A2"), n(10.0));
    assert!(e.undo());
    assert_eq!(value(&e, 0, "A2"), n(2.0));
    assert!(e.redo());
    assert_eq!(value(&e, 0, "A2"), n(10.0));
    set(&mut e, 0, &[("A1", "5")]);
    assert!(!e.can_redo());
    e.undo();
    assert_eq!(value(&e, 0, "A2"), n(2.0), "an edit that changes nothing is not an undo step");
}

#[test]
fn rows_and_columns_shift_everything() {
    let mut e = editor();
    set(&mut e, 0, &[("A1", "Mes"), ("A2", "1"), ("A3", "2"), ("B4", "=SUM(A2:A3)")]);
    e.add_sheet();
    set(&mut e, 1, &[("A1", "='Hoja 1'!B4+A2"), ("A2", "1")]);
    e.set_filter(0, Some(Filter { range: range("A1", "B3"), columns: [(0, vec!["2".into()])].into() }));
    let chart = |range| Chart {
        id: 0,
        kind: ChartKind::Bar,
        title: "".into(),
        range,
        x: 0.0,
        y: 0.0,
        width: 1.0,
        height: 1.0,
    };
    e.put_chart(0, chart(range("A1", "A3")));
    assert_eq!(e.hidden_rows(0), [1]);

    e.shift_rows(0, 2, 2);
    assert_eq!(raw(&e, 0, "B6"), "=SUM(A2:A5)");
    assert_eq!(raw(&e, 1, "A1"), "='Hoja 1'!B6+A2");
    assert_eq!(value(&e, 1, "A1"), n(4.0));
    e.shift_cols(0, 0, 1);
    assert_eq!(raw(&e, 0, "C6"), "=SUM(B2:B5)");
    let sheet = &e.book().sheets[0];
    assert_eq!(sheet.charts[0].range, range("B1", "B5"));
    assert_eq!(sheet.filter.as_ref().unwrap().columns.keys().copied().collect::<Vec<_>>(), [1]);

    e.rename_sheet(0, "Año 'x'");
    assert_eq!(raw(&e, 1, "A1"), "='Año ''x'''!C6+A2");
    assert_eq!(value(&e, 1, "A1"), n(4.0));
    assert!(!e.rename_sheet(1, "AÑO 'X'"));
    e.delete_sheet(0);
    assert_eq!(raw(&e, 0, "A1"), "=#REF!+A2");
    assert!(!e.delete_sheet(0));
}

#[test]
fn copy_repeats_and_sort_moves_formulas() {
    let mut e = editor();
    set(&mut e, 0, &[("A1", "3"), ("A2", ""), ("A3", "1"), ("A4", "2"), ("B1", "=A1*10")]);
    e.copy(0, range("B1", "B1"), 0, range("B1", "B4"));
    assert_eq!(raw(&e, 0, "B4"), "=A4*10");
    e.sort(0, range("A1", "B4"), 0, false);
    let column: Vec<Value> = e.table(0, range("A1", "A4")).into_iter().map(|r| r[0].clone()).collect();
    assert_eq!(column, [n(1.0), n(2.0), n(3.0), Value::Empty]);
    assert_eq!(value(&e, 0, "B1"), n(10.0));
    e.sort(0, range("A1", "B4"), 0, true);
    assert_eq!(value(&e, 0, "A1"), n(3.0));
}

#[test]
fn formats_and_files_round_trip() {
    let mut e = editor();
    set(&mut e, 0, &[("A1", "12%"), ("A2", "21/12/2026"), ("A3", "'007")]);
    assert_eq!(value(&e, 0, "A3"), t("007"));
    let patch: FormatPatch =
        serde_json::from_str(r##"{"bold":true,"color":"#c0392b","decimals":1}"##).unwrap();
    e.format(0, range("A1", "B1"), &patch);
    let patch: FormatPatch = serde_json::from_str(r#"{"color":null}"#).unwrap();
    e.format(0, range("A1", "A1"), &patch);
    e.set_widths(0, &[(1, Some(200))]);

    let json = serde_json::to_string(e.book()).unwrap();
    assert!(
        json.contains(r#"{"r":0,"c":0,"v":"12%","f":{"bold":true,"number":"percent","decimals":1}}"#),
        "{json}"
    );
    assert!(json.contains(r#"{"r":1,"c":0,"v":"21/12/2026","f":{"number":"date"}}"#), "{json}");
    let book: Workbook = serde_json::from_str(&json).unwrap();
    assert_eq!(&book, e.book());
}

#[test]
fn huge_requests_stay_bounded() {
    let mut e = editor();
    set(&mut e, 0, &[("A1", "1")]);
    let all = Range { top: 0, left: 0, bottom: u32::MAX, right: u32::MAX };
    let bold: FormatPatch = serde_json::from_str(r#"{"bold":true}"#).unwrap();
    e.format(0, all, &bold);
    assert_eq!(e.book().sheets[0].cells.len(), 1);
    assert!(!e.copy(0, range("A1", "A1"), 0, all));
    assert_eq!(e.table(0, all).len(), 1);
    assert_eq!(e.view(9, all).len(), 0);
}

#[test]
fn table_style_borders_and_batches() {
    let mut e = editor();
    set(&mut e, 0, &[("A1", "Mes"), ("A2", "Enero"), ("A3", "Febrero")]);
    let range = Range { top: 0, left: 0, bottom: 2, right: 1 };
    assert!(e.style_table(0, range, "#1f8a54", "#ffffff", "#e4f1ea"));
    let format = |e: &Editor, r, c| e.book().sheets[0].cells.get(&(r, c)).map(|c| c.format.clone()).unwrap_or_default();
    assert!(format(&e, 0, 1).bold);
    assert_eq!(format(&e, 2, 0).fill.as_deref(), Some("#e4f1ea"));
    assert_eq!(format(&e, 2, 1).borders, 4);

    let patch = |json: &str| serde_json::from_str::<FormatPatch>(json).unwrap();
    e.format(0, range, &patch(r#"{"bordersOn": 1, "bordersOff": 4, "underline": true, "size": 20}"#));
    let f = format(&e, 2, 0);
    assert_eq!((f.borders, f.underline, f.size, f.fill.is_some()), (1, true, Some(20), true));
    assert!(e.clear_format(0, range));
    assert_eq!(format(&e, 0, 0), Format::default());
    assert_eq!(e.book().sheets[0].cells.len(), 3);

    let before = e.book().clone();
    assert!(e.as_one(|e| {
        e.freeze(0, 1, 0);
        e.set_heights(0, &[(0, Some(60)), (1, Some(5))]);
    }));
    assert_eq!(e.book().sheets[0].heights.values().copied().collect::<Vec<_>>(), [60, 16]);
    assert!(e.undo());
    assert_eq!(*e.book(), before);
}

#[test]
fn merged_cells_keep_one_text_and_move() {
    let mut e = editor();
    set(&mut e, 0, &[("B2", "Título"), ("C2", "otro"), ("A9", "x")]);
    let range = Range { top: 1, left: 0, bottom: 1, right: 2 };
    assert!(e.merge(0, range, true));
    let raws: Vec<_> = e.view(0, range).into_iter().filter(|c| !c.raw.is_empty()).map(|c| (c.col, c.raw)).collect();
    assert_eq!(raws, [(0, "Título".to_owned())]);
    e.shift_rows(0, 0, 2);
    assert_eq!(e.book().sheets[0].merges, [Range { top: 3, bottom: 3, ..range }]);
    e.shift_cols(0, 1, -2);
    assert!(e.book().sheets[0].merges.is_empty());
}

#[test]
fn control_arrow_jumps_between_blocks() {
    let mut e = editor();
    set(&mut e, 0, &[("A1", "1"), ("A2", "2"), ("A3", "3"), ("A6", "6"), ("A7", "7"), ("D1", "x")]);
    assert_eq!(e.edge(0, 0, 0, 1, 0), (2, 0));
    assert_eq!(e.edge(0, 2, 0, 1, 0), (5, 0));
    assert_eq!(e.edge(0, 6, 0, 1, 0), (6, 0));
    assert_eq!(e.edge(0, 6, 0, -1, 0), (5, 0));
    assert_eq!(e.edge(0, 0, 0, 0, 1), (0, 3));
    assert_eq!(e.edge(0, 0, 3, 0, -1), (0, 0));
}

#[test]
fn sheets_are_copied_and_moved() {
    let mut e = editor();
    set(&mut e, 0, &[("A1", "2"), ("A2", "=A1*3")]);
    let name = e.book().sheets[0].name.clone();
    assert!(e.copy_sheet(0));
    set(&mut e, 1, &[("A1", "5")]);
    let result = |e: &Editor, sheet| e.view(sheet, Range { top: 1, left: 0, bottom: 1, right: 0 })[0].value.clone();
    assert_eq!(result(&e, 0), Value::Number(6.0));
    assert_eq!(result(&e, 1), Value::Number(15.0));
    assert!(e.move_sheet(1, 0));
    assert_eq!(e.book().sheets[0].name, format!("{name} (2)"));
    assert_eq!(e.book().sheets[1].name, name);
    assert!(!e.move_sheet(0, 2));
}
