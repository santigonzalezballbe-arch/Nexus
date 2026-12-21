//! References such as `A1`, `$B$2:C9`, `A:A` and `'Hoja 2'!A1`, and how they change when cells move.

use crate::{MAX_COLS, MAX_ROWS};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Point {
    pub row: u32,
    pub col: u32,
    pub row_fixed: bool,
    pub col_fixed: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Reference {
    /// None means the sheet that contains the formula.
    pub sheet: Option<String>,
    pub start: Point,
    pub end: Option<Point>,
    /// `A:C`, which covers every row.
    pub whole_columns: bool,
}

impl Reference {
    /// First row, first column, last row and last column.
    pub fn bounds(&self) -> (u32, u32, u32, u32) {
        let (a, b) = (self.start, self.end.unwrap_or(self.start));
        (a.row.min(b.row), a.col.min(b.col), a.row.max(b.row), a.col.max(b.col))
    }
}

pub fn column_name(mut col: u32) -> String {
    let mut name = Vec::new();
    loop {
        name.push(b'A' + (col % 26) as u8);
        if col < 26 {
            break;
        }
        col = col / 26 - 1;
    }
    name.iter().rev().map(|b| *b as char).collect()
}

/// Characters of a formula that are not inside a string.
pub fn outside_strings(source: &str) -> impl Iterator<Item = (usize, char)> {
    let mut inside = false;
    source.char_indices().filter(move |(_, c)| {
        if *c == '"' {
            inside = !inside;
        }
        !inside && *c != '"'
    })
}

/// Reads a reference that starts exactly at `at`. Returns it with its length in bytes.
pub fn scan(source: &str, at: usize) -> Option<(Reference, usize)> {
    let is_word = |c: char| c.is_alphanumeric() || c == '_' || c == '.';
    // The middle of a longer name, as in the A1 of `DATA1`, is not a reference.
    if source[..at].chars().next_back().is_some_and(|c| is_word(c) || c == '$') {
        return None;
    }
    let mut i = at;
    let mut sheet = None;
    if source[at..].starts_with('\'') {
        let mut name = String::new();
        let mut chars = source[at + 1..].char_indices().peekable();
        loop {
            match chars.next()? {
                (_, '\'') if chars.next_if(|(_, c)| *c == '\'').is_some() => name.push('\''),
                (end, '\'') => {
                    i = at + 1 + end + 1;
                    break;
                }
                (_, c) => name.push(c),
            }
        }
        i += source[i..].starts_with('!').then_some(1)?;
        sheet = Some(name);
    } else {
        let len = source[at..].find(|c| !is_word(c)).unwrap_or(source.len() - at);
        if len > 0 && source[at + len..].starts_with('!') {
            sheet = Some(source[at..at + len].to_owned());
            i = at + len + 1;
        }
    }

    let (start, row, len) = scan_point(&source[i..])?;
    i += len;
    let tail = source[i..].strip_prefix(':').and_then(scan_point);
    let (end, whole_columns) = match (row, tail) {
        (true, Some((end, true, len))) => {
            i += 1 + len;
            (Some(end), false)
        }
        (false, Some((end, false, len))) => {
            i += 1 + len;
            (Some(Point { row: MAX_ROWS - 1, ..end }), true)
        }
        (true, _) => (None, false),
        (false, _) => return None,
    };
    // `LOG10(` is a function, and `A1B` is a name.
    if source[i..].starts_with(|c| is_word(c) || c == '(' || c == '!') {
        return None;
    }
    Some((Reference { sheet, start, end, whole_columns }, i - at))
}

/// Reads `$A$1`, or `$A` alone. The boolean says whether there was a row.
fn scan_point(source: &str) -> Option<(Point, bool, usize)> {
    let bytes = source.as_bytes();
    let mut i = 0;
    let dollar = |i: &mut usize| {
        let found = bytes.get(*i) == Some(&b'$');
        *i += usize::from(found);
        found
    };
    let col_fixed = dollar(&mut i);
    let letters = bytes[i..].iter().take_while(|b| b.is_ascii_alphabetic()).count();
    if !(1..=3).contains(&letters) {
        return None;
    }
    let col =
        bytes[i..i + letters].iter().fold(0, |n, b| n * 26 + u32::from(b.to_ascii_uppercase() - b'A') + 1)
            - 1;
    i += letters;
    let after_column = i;
    let row_fixed = dollar(&mut i);
    let digits = bytes[i..].iter().take_while(|b| b.is_ascii_digit()).count();
    if col >= MAX_COLS {
        return None;
    }
    if digits == 0 {
        return Some((Point { row: 0, col, row_fixed: false, col_fixed }, false, after_column));
    }
    let row: u32 = source[i..i + digits].parse().ok().filter(|r| (1..=MAX_ROWS).contains(r))?;
    Some((Point { row: row - 1, col, row_fixed, col_fixed }, true, i + digits))
}

pub fn write(reference: &Reference) -> String {
    let mut out = String::new();
    if let Some(sheet) = &reference.sheet {
        let plain = sheet.chars().all(|c| c.is_alphanumeric() || c == '_')
            && sheet.starts_with(|c: char| c.is_alphabetic())
            && scan_point(sheet).is_none();
        out += &if plain { format!("{sheet}!") } else { format!("'{}'!", sheet.replace('\'', "''")) };
    }
    for (i, p) in [Some(&reference.start), reference.end.as_ref()].into_iter().flatten().enumerate() {
        out += if i > 0 { ":" } else { "" };
        out += if p.col_fixed { "$" } else { "" };
        out += &column_name(p.col);
        if !reference.whole_columns {
            out += if p.row_fixed { "$" } else { "" };
            out += &(p.row + 1).to_string();
        }
    }
    out
}

/// Rewrites every reference of a cell's text. `change` returns None when its cells are gone.
pub fn rewrite(raw: &str, mut change: impl FnMut(Reference) -> Option<Reference>) -> String {
    if !raw.starts_with('=') {
        return raw.to_owned();
    }
    let mut out = String::with_capacity(raw.len());
    let mut in_string = false;
    let mut i = 0;
    while let Some(c) = raw[i..].chars().next() {
        if c == '"' {
            in_string = !in_string;
        } else if !in_string && let Some((reference, len)) = scan(raw, i) {
            // Untouched references keep the text the user wrote.
            match change(reference.clone()) {
                Some(new) if new == reference => out += &raw[i..i + len],
                Some(new) => out += &write(&new),
                None => out += "#REF!",
            }
            i += len;
            continue;
        }
        out.push(c);
        i += c.len_utf8();
    }
    out
}

/// Moves relative references, as when a formula is copied to another cell.
pub fn translate(raw: &str, rows: i64, cols: i64) -> String {
    let shift = |v: u32, by: i64, max: u32| u32::try_from(i64::from(v) + by).ok().filter(|v| *v < max);
    rewrite(raw, |mut r| {
        for p in [Some(&mut r.start), r.end.as_mut()].into_iter().flatten() {
            if !p.row_fixed && !r.whole_columns {
                p.row = shift(p.row, rows, MAX_ROWS)?;
            }
            if !p.col_fixed {
                p.col = shift(p.col, cols, MAX_COLS)?;
            }
        }
        Some(r)
    })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Axis {
    Rows,
    Cols,
}

/// Where position `v` ends up after inserting (`count > 0`) or deleting (`count < 0`) at `at`.
pub fn shifted(v: u32, at: u32, count: i64, max: u32) -> Option<u32> {
    if v < at {
        return Some(v);
    }
    if count < 0 && i64::from(v) < i64::from(at) - count {
        return None;
    }
    u32::try_from(i64::from(v) + count).ok().filter(|v| *v < max)
}

/// Same for a span. Deleting part of it shrinks it. None if nothing is left.
pub fn shifted_span(first: u32, last: u32, at: u32, count: i64, max: u32) -> Option<(u32, u32)> {
    if count >= 0 {
        return Some((shifted(first, at, count, max)?, shifted(last, at, count, max).unwrap_or(max - 1)));
    }
    let end = at + count.unsigned_abs() as u32;
    let new_first = shifted(first, at, count, max).unwrap_or(at);
    let new_last = if last < at || last >= end { shifted(last, at, count, max)? } else { at.checked_sub(1)? };
    (new_first <= new_last).then_some((new_first, new_last))
}

/// Updates a reference after rows or columns were inserted or deleted in the sheet it points to.
pub fn shift(mut r: Reference, axis: Axis, at: u32, count: i64) -> Option<Reference> {
    if axis == Axis::Rows && r.whole_columns {
        return Some(r);
    }
    let get = |p: &Point| if axis == Axis::Rows { p.row } else { p.col };
    let set = |p: &mut Point, v| *(if axis == Axis::Rows { &mut p.row } else { &mut p.col }) = v;
    let max = if axis == Axis::Rows { MAX_ROWS } else { MAX_COLS };
    match &mut r.end {
        None => {
            let v = shifted(get(&r.start), at, count, max)?;
            set(&mut r.start, v);
        }
        Some(end) => {
            let swap = get(&r.start) > get(end);
            let (low, high) = if swap { (end, &mut r.start) } else { (&mut r.start, end) };
            let (first, last) = shifted_span(get(low), get(high), at, count, max)?;
            set(low, first);
            set(high, last);
        }
    }
    Some(r)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn column_names() {
        for (col, name) in [(0, "A"), (25, "Z"), (26, "AA"), (701, "ZZ"), (702, "AAA"), (16_383, "XFD")] {
            assert_eq!(column_name(col), name);
            assert_eq!(scan(&format!("{name}1"), 0).unwrap().0.start.col, col);
        }
        assert!(scan("XFE1", 0).is_none());
    }

    #[test]
    fn translate_moves_only_relative_parts() {
        assert_eq!(translate("=A1+$A1+A$1+$A$1", 1, 1), "=B2+$A2+B$1+$A$1");
        assert_eq!(translate("=SUM(A1:B2)&\"A1\"", 2, 0), "=SUM(A3:B4)&\"A1\"");
        assert_eq!(translate("=A1", -1, 0), "=#REF!");
        assert_eq!(translate("=SUM(A:A)", 5, 1), "=SUM(B:B)");
        assert_eq!(translate("='Mi hoja'!a1*LOG10(DATA1)", 1, 0), "='Mi hoja'!A2*LOG10(DATA1)");
        assert_eq!(translate("A1", 1, 1), "A1");
    }

    #[test]
    fn insert_and_delete() {
        let run = |raw, axis, at, n| rewrite(raw, |r| shift(r, axis, at, n));
        assert_eq!(run("=A1+A3", Axis::Rows, 1, 2), "=A1+A5");
        assert_eq!(run("=A1+$A$3", Axis::Rows, 2, -1), "=A1+#REF!");
        assert_eq!(run("=SUM(A1:A5)", Axis::Rows, 1, -2), "=SUM(A1:A3)");
        assert_eq!(run("=SUM(A2:A5)", Axis::Rows, 0, -3), "=SUM(A1:A2)");
        assert_eq!(run("=SUM(A2:A3)", Axis::Rows, 0, -3), "=SUM(#REF!)");
        assert_eq!(run("=SUM(A1:A5)", Axis::Rows, 3, -9), "=SUM(A1:A3)");
        assert_eq!(run("=SUM(A1:A5)", Axis::Rows, 2, 1), "=SUM(A1:A6)");
        assert_eq!(run("=B1+SUM(A:C)", Axis::Cols, 0, 1), "=C1+SUM(B:D)");
    }
}
