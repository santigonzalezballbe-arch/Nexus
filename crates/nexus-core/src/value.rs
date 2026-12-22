use serde::{Serialize, Serializer};

use crate::date;
use crate::workbook::NumberFormat;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErrorKind {
    Div0,
    Value,
    Ref,
    Name,
    Na,
    Num,
    Circular,
    Syntax,
}

impl ErrorKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Div0 => "#DIV/0!",
            Self::Value => "#VALUE!",
            Self::Ref => "#REF!",
            Self::Name => "#NAME?",
            Self::Na => "#N/A",
            Self::Num => "#NUM!",
            Self::Circular => "#CIRC!",
            Self::Syntax => "#ERROR!",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Default)]
pub enum Value {
    #[default]
    Empty,
    Number(f64),
    Text(String),
    Bool(bool),
    Error(ErrorKind),
}

impl Value {
    /// Infinities and NaN never reach a cell.
    pub fn number(n: f64) -> Self {
        if n.is_finite() { Self::Number(n) } else { Self::Error(ErrorKind::Num) }
    }

    pub fn to_number(&self) -> Result<f64, ErrorKind> {
        match self {
            Self::Empty => Ok(0.0),
            Self::Number(n) => Ok(*n),
            Self::Bool(b) => Ok(f64::from(*b)),
            Self::Text(t) => parse_number(t).map(|(n, _)| n).ok_or(ErrorKind::Value),
            Self::Error(e) => Err(*e),
        }
    }

    pub fn to_bool(&self) -> Result<bool, ErrorKind> {
        match self {
            Self::Text(t) => parse_bool(t).ok_or(ErrorKind::Value),
            other => Ok(other.to_number()? != 0.0),
        }
    }

    pub fn to_text(&self) -> Result<String, ErrorKind> {
        Ok(match self {
            Self::Empty => String::new(),
            Self::Number(n) => number_text(*n),
            Self::Text(t) => t.clone(),
            Self::Bool(b) => if *b { "VERDADERO" } else { "FALSO" }.to_owned(),
            Self::Error(e) => return Err(*e),
        })
    }
}

/// JSON for the UI: number, string, boolean, null, or `{"error": "#REF!"}`.
impl Serialize for Value {
    fn serialize<S: Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        match self {
            Self::Empty => s.serialize_none(),
            Self::Number(n) => s.serialize_f64(*n),
            Self::Text(t) => s.serialize_str(t),
            Self::Bool(b) => s.serialize_bool(*b),
            Self::Error(e) => s.collect_map([("error", e.as_str())]),
        }
    }
}

/// Rounds to 15 significant digits, so 0.1+0.2 reads as 0.3.
pub fn round15(n: f64) -> f64 {
    format!("{n:.14e}").parse().unwrap_or(n)
}

fn number_text(n: f64) -> String {
    let n = round15(n);
    if n != 0.0 && !(1e-9..1e15).contains(&n.abs()) { format!("{n:E}") } else { n.to_string() }
}

fn parse_bool(text: &str) -> Option<bool> {
    match text.to_uppercase().as_str() {
        "TRUE" | "VERDADERO" => Some(true),
        "FALSE" | "FALSO" => Some(false),
        _ => None,
    }
}

/// Reads what a person types as a number, with the format it implies.
///
/// A lone comma or a lone dot is the decimal mark. With both, the last one is, and the other
/// groups thousands. Repeated marks group thousands.
pub fn parse_number(text: &str) -> Option<(f64, NumberFormat)> {
    let text = text.trim();
    if let Some(serial) = date::parse(text) {
        return Some((serial, NumberFormat::Date));
    }
    let (body, format) = if let Some(rest) = text.strip_suffix('%') {
        (rest, NumberFormat::Percent)
    } else if let Some(rest) = text.strip_suffix('€').or_else(|| text.strip_prefix('€')) {
        (rest, NumberFormat::Currency)
    } else {
        (text, NumberFormat::General)
    };
    let body = body.trim();
    let (mantissa, exponent) = match body.find(['e', 'E']) {
        Some(at) => (&body[..at], &body[at..]),
        None => (body, ""),
    };
    if !mantissa.contains(|c: char| c.is_ascii_digit()) {
        return None;
    }
    let decimal = match (mantissa.rfind(','), mantissa.rfind('.')) {
        (Some(c), Some(d)) => Some(c.max(d)),
        (Some(i), None) | (None, Some(i)) => {
            let mark = mantissa.as_bytes()[i];
            (mantissa.bytes().filter(|b| *b == mark).count() == 1).then_some(i)
        }
        (None, None) => None,
    };
    let groups_end = decimal.unwrap_or(mantissa.len());
    let integer = mantissa[..groups_end].trim_start_matches(['-', '+']);
    if integer.contains([',', '.']) {
        let mut groups = integer.split([',', '.']);
        let first = groups.next()?.len();
        if !(1..=3).contains(&first) || groups.any(|g| g.len() != 3) {
            return None;
        }
    }
    let mut plain: String = mantissa[..groups_end].chars().filter(|c| !matches!(c, ',' | '.')).collect();
    if let Some(i) = decimal {
        plain.push('.');
        plain.push_str(&mantissa[i + 1..]);
    }
    plain.push_str(exponent);
    // `parse` also takes words such as "inf".
    if plain.contains(|c: char| c.is_alphabetic() && !matches!(c, 'e' | 'E')) {
        return None;
    }
    let n: f64 = plain.parse().ok().filter(|n: &f64| n.is_finite())?;
    Some((if format == NumberFormat::Percent { n / 100.0 } else { n }, format))
}

/// The value of a cell that is not a formula. A leading apostrophe forces text.
pub fn parse_literal(raw: &str) -> (Value, NumberFormat) {
    if raw.is_empty() {
        return (Value::Empty, NumberFormat::General);
    }
    if let Some(text) = raw.strip_prefix('\'') {
        return (Value::Text(text.to_owned()), NumberFormat::General);
    }
    if let Some((n, format)) = parse_number(raw) {
        return (Value::Number(n), format);
    }
    let value = parse_bool(raw).map_or_else(|| Value::Text(raw.to_owned()), Value::Bool);
    (value, NumberFormat::General)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_numbers_as_people_type_them() {
        let n = |t| parse_number(t).map(|p| p.0);
        assert_eq!(n("3,5"), Some(3.5));
        assert_eq!(n("3.5"), Some(3.5));
        assert_eq!(n("1.234,56"), Some(1234.56));
        assert_eq!(n("1,234.56"), Some(1234.56));
        assert_eq!(n("-1.234.567"), Some(-1_234_567.0));
        assert_eq!(n(" 12 %"), Some(0.12));
        assert_eq!(n("1e3"), Some(1000.0));
        assert_eq!(parse_number("12,5 €"), Some((12.5, NumberFormat::Currency)));
        for bad in ["", "-", "inf", "nan", "1.2.3", "12a", "1,23,4", "e5", "€", "1 2", "1e999"] {
            assert_eq!(n(bad), None, "{bad}");
        }
    }

    #[test]
    fn number_text_hides_float_noise() {
        assert_eq!(number_text(0.1 + 0.2), "0.3");
        assert_eq!(number_text(-1234567.0), "-1234567");
        assert_eq!(number_text(1e20), "1E20");
    }
}
