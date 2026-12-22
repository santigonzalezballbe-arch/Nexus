//! Built-in functions, with their English and Spanish names.

use std::cmp::Ordering;

use crate::calc::{Area, Context, Operand, compare};
use crate::date;
use crate::formula::Expr;
use crate::value::{ErrorKind, Value, parse_literal};

type Outcome = Result<Value, ErrorKind>;

/// Spanish names, as Excel shows them, and the English name each one stands for.
const SPANISH: &[(&str, &str)] = &[
    ("SUMA", "SUM"),
    ("PROMEDIO", "AVERAGE"),
    ("CONTAR", "COUNT"),
    ("CONTARA", "COUNTA"),
    ("CONTAR.BLANCO", "COUNTBLANK"),
    ("CONTAR.SI", "COUNTIF"),
    ("CONTAR.SI.CONJUNTO", "COUNTIFS"),
    ("SUMAR.SI", "SUMIF"),
    ("SUMAR.SI.CONJUNTO", "SUMIFS"),
    ("PROMEDIO.SI", "AVERAGEIF"),
    ("PRODUCTO", "PRODUCT"),
    ("SUMAPRODUCTO", "SUMPRODUCT"),
    ("MEDIANA", "MEDIAN"),
    ("DESVEST", "STDEV"),
    ("K.ESIMO.MAYOR", "LARGE"),
    ("K.ESIMO.MENOR", "SMALL"),
    ("JERARQUIA", "RANK"),
    ("SI", "IF"),
    ("SI.CONJUNTO", "IFS"),
    ("SI.ERROR", "IFERROR"),
    ("Y", "AND"),
    ("O", "OR"),
    ("NO", "NOT"),
    ("ESBLANCO", "ISBLANK"),
    ("ESNUMERO", "ISNUMBER"),
    ("ESTEXTO", "ISTEXT"),
    ("ESERROR", "ISERROR"),
    ("REDONDEAR", "ROUND"),
    ("REDONDEAR.MAS", "ROUNDUP"),
    ("REDONDEAR.MENOS", "ROUNDDOWN"),
    ("ENTERO", "INT"),
    ("RAIZ", "SQRT"),
    ("POTENCIA", "POWER"),
    ("RESIDUO", "MOD"),
    ("SENO", "SIN"),
    ("RCUAD", "SQRT"),
    ("LARGO", "LEN"),
    ("IZQUIERDA", "LEFT"),
    ("DERECHA", "RIGHT"),
    ("EXTRAE", "MID"),
    ("MAYUSC", "UPPER"),
    ("MINUSC", "LOWER"),
    ("ESPACIOS", "TRIM"),
    ("CONCATENAR", "CONCAT"),
    ("CONCATENATE", "CONCAT"),
    ("UNIRCADENAS", "TEXTJOIN"),
    ("SUSTITUIR", "SUBSTITUTE"),
    ("HALLAR", "SEARCH"),
    ("ENCONTRAR", "FIND"),
    ("VALOR", "VALUE"),
    ("BUSCARV", "VLOOKUP"),
    ("BUSCARH", "HLOOKUP"),
    ("BUSCARX", "XLOOKUP"),
    ("INDICE", "INDEX"),
    ("COINCIDIR", "MATCH"),
    ("FILA", "ROW"),
    ("COLUMNA", "COLUMN"),
    ("HOY", "TODAY"),
    ("AHORA", "NOW"),
    ("FECHA", "DATE"),
    ("AÑO", "YEAR"),
    ("MES", "MONTH"),
    ("DIA", "DAY"),
    ("DIASEM", "WEEKDAY"),
    ("DIAS", "DAYS"),
    ("FECHA.MES", "EDATE"),
    ("PAGO", "PMT"),
];

/// The English name of a function, given either name.
pub fn english(name: &str) -> &str {
    SPANISH.iter().find(|(es, _)| *es == name).map_or(name, |(_, en)| en)
}

pub fn call(cx: &Context, name: &str, args: &[Expr]) -> Result<Operand, ErrorKind> {
    let name = english(name);
    // The only functions that can return cells instead of a value.
    match (name, args) {
        ("IF", [test, yes, rest @ ..]) if rest.len() <= 1 => {
            return match (cx.value(test)?.to_bool()?, rest) {
                (true, _) => cx.operand(yes),
                (false, [no]) => cx.operand(no),
                (false, _) => Ok(Operand::Value(Value::Bool(false))),
            };
        }
        ("INDEX", [area, row, col @ ..]) if col.len() <= 1 => return index(cx, area, row, col.first()),
        _ => {}
    }
    evaluate(cx, name, args).map(Operand::Value)
}

fn evaluate(cx: &Context, name: &str, args: &[Expr]) -> Outcome {
    let number = |i: usize| cx.number(&args[i]);
    let text = |i: usize| cx.text(&args[i]);
    let optional = |i: usize, default: f64| args.get(i).map_or(Ok(default), |a| cx.number(a));
    let n = |n: f64| Ok(Value::number(n));
    let b = |b: bool| Ok(Value::Bool(b));

    match (name, args.len()) {
        ("SUM", 1..) => n(numbers(cx, args)?.iter().sum()),
        ("PRODUCT", 1..) => n(numbers(cx, args)?.iter().product()),
        ("AVERAGE", 1..) => mean(&numbers(cx, args)?),
        ("MIN", 1..) => n(numbers(cx, args)?.into_iter().reduce(f64::min).unwrap_or(0.0)),
        ("MAX", 1..) => n(numbers(cx, args)?.into_iter().reduce(f64::max).unwrap_or(0.0)),
        ("COUNT", 1..) => {
            let mut count = 0;
            each(cx, args, |v, direct| {
                count += i32::from(matches!(v, Value::Number(_)) || direct && v.to_number().is_ok());
                Ok(())
            })?;
            n(f64::from(count))
        }
        ("COUNTA", 1..) => {
            let mut count = 0;
            each(cx, args, |v, _| {
                count += i32::from(*v != Value::Empty);
                Ok(())
            })?;
            n(f64::from(count))
        }
        ("COUNTBLANK", 1) => {
            let area = cx.area(&args[0])?;
            let filled =
                cx.values.cells(area).filter(|(_, v)| !matches!(v, Value::Text(t) if t.is_empty())).count();
            n(f64::from(area.rows()) * f64::from(area.cols()) - filled as f64)
        }
        ("MEDIAN", 1..) => {
            let v = sorted(cx, args)?;
            let mid = v.len() / 2;
            match v.len() {
                0 => Err(ErrorKind::Num),
                len if len % 2 == 0 => n((v[mid - 1] + v[mid]) / 2.0),
                _ => n(v[mid]),
            }
        }
        ("VAR", 1..) => variance(&numbers(cx, args)?),
        ("STDEV", 1..) => n(variance(&numbers(cx, args)?)?.to_number()?.sqrt()),
        ("LARGE" | "SMALL", 2) => {
            let mut v = sorted(cx, &args[..1])?;
            if name == "LARGE" {
                v.reverse();
            }
            let k = number(1)?;
            if k < 1.0 {
                Err(ErrorKind::Num)
            } else {
                v.get(k as usize - 1).map_or(Err(ErrorKind::Num), |v| n(*v))
            }
        }
        ("RANK", 2 | 3) => {
            let (x, ascending) = (number(0)?, optional(2, 0.0)? != 0.0);
            let v = numbers(cx, &args[1..2])?;
            if !v.contains(&x) {
                return Err(ErrorKind::Na);
            }
            n(1.0 + v.iter().filter(|v| if ascending { **v < x } else { **v > x }).count() as f64)
        }
        ("SUMPRODUCT", 1..) => {
            let areas = args.iter().map(|a| cx.area(a)).collect::<Result<Vec<_>, _>>()?;
            let first = areas[0];
            if areas.iter().any(|a| (a.rows(), a.cols()) != (first.rows(), first.cols())) {
                return Err(ErrorKind::Value);
            }
            let mut sum = 0.0;
            for ((r, c), _) in cx.values.cells(first) {
                let mut product = 1.0;
                for a in &areas {
                    product *= match cx.values.get(a.sheet, a.top + r - first.top, a.left + c - first.left) {
                        Value::Number(n) => *n,
                        Value::Error(e) => return Err(*e),
                        _ => 0.0,
                    };
                }
                sum += product;
            }
            n(sum)
        }
        ("COUNTIF", 2) | ("COUNTIFS", 2..) => n(matching(cx, args)?.len() as f64),
        ("SUMIF" | "AVERAGEIF", 2 | 3) => {
            let base = cx.area(&args[0])?;
            let target = args.get(2).map_or(Ok(base), |a| cx.area(a))?;
            conditional(cx, target, &matching(cx, &args[..2])?, name == "AVERAGEIF")
        }
        ("SUMIFS" | "AVERAGEIFS", 3..) => {
            conditional(cx, cx.area(&args[0])?, &matching(cx, &args[1..])?, name == "AVERAGEIFS")
        }

        ("IFS", 2..) if args.len() % 2 == 0 => {
            for pair in args.chunks(2) {
                if cx.value(&pair[0])?.to_bool()? {
                    return cx.value(&pair[1]);
                }
            }
            Err(ErrorKind::Na)
        }
        ("IFERROR", 2) => cx.value(&args[0]).or_else(|_| cx.value(&args[1])),
        ("AND" | "OR", 1..) => {
            let mut all = true;
            let mut any = false;
            each(cx, args, |v, direct| {
                if direct || matches!(v, Value::Bool(_) | Value::Number(_)) {
                    let v = v.to_bool()?;
                    all &= v;
                    any |= v;
                }
                Ok(())
            })?;
            b(if name == "AND" { all } else { any })
        }
        ("NOT", 1) => b(!cx.value(&args[0])?.to_bool()?),
        ("ISBLANK", 1) => b(cx.value(&args[0]) == Ok(Value::Empty)),
        ("ISNUMBER", 1) => b(matches!(cx.value(&args[0]), Ok(Value::Number(_)))),
        ("ISTEXT", 1) => b(matches!(cx.value(&args[0]), Ok(Value::Text(_)))),
        ("ISERROR", 1) => b(cx.value(&args[0]).is_err()),

        ("ROUND", 1 | 2) => n(rounded(number(0)?, optional(1, 0.0)?, f64::round)),
        ("ROUNDUP", 1 | 2) => n(rounded(number(0)?, optional(1, 0.0)?, |x| x.abs().ceil().copysign(x))),
        ("ROUNDDOWN", 1 | 2) => n(rounded(number(0)?, optional(1, 0.0)?, f64::trunc)),
        ("INT", 1) => n(number(0)?.floor()),
        ("ABS", 1) => n(number(0)?.abs()),
        ("SQRT", 1) => n(number(0)?.sqrt()),
        ("POWER", 2) => n(number(0)?.powf(number(1)?)),
        ("EXP", 1) => n(number(0)?.exp()),
        ("LN", 1) => n(number(0)?.ln()),
        ("LOG10", 1) => n(number(0)?.log10()),
        ("LOG", 1 | 2) => n(number(0)?.ln() / optional(1, 10.0)?.ln()),
        ("SIN", 1) => n(number(0)?.sin()),
        ("COS", 1) => n(number(0)?.cos()),
        ("TAN", 1) => n(number(0)?.tan()),
        ("PI", 0) => n(std::f64::consts::PI),
        ("MOD", 2) => match (number(0)?, number(1)?) {
            (_, 0.0) => Err(ErrorKind::Div0),
            // The result takes the sign of the divisor.
            (x, d) => n(x - d * (x / d).floor()),
        },
        ("PMT", 3 | 4) => {
            let (rate, periods, present, future) = (number(0)?, number(1)?, number(2)?, optional(3, 0.0)?);
            if periods == 0.0 {
                return Err(ErrorKind::Div0);
            }
            if rate == 0.0 {
                return n(-(present + future) / periods);
            }
            let growth = (1.0 + rate).powf(periods);
            n(-rate * (present * growth + future) / (growth - 1.0))
        }

        ("LEN", 1) => n(text(0)?.chars().count() as f64),
        ("LEFT" | "RIGHT", 1 | 2) => {
            let (text, count) = (text(0)?, count(optional(1, 1.0)?)?);
            let skip = if name == "LEFT" { 0 } else { text.chars().count().saturating_sub(count) };
            Ok(Value::Text(text.chars().skip(skip).take(count).collect()))
        }
        ("MID", 3) => {
            let start = count(number(1)? - 1.0)?;
            Ok(Value::Text(text(0)?.chars().skip(start).take(count(number(2)?)?).collect()))
        }
        ("UPPER", 1) => Ok(Value::Text(text(0)?.to_uppercase())),
        ("LOWER", 1) => Ok(Value::Text(text(0)?.to_lowercase())),
        ("TRIM", 1) => Ok(Value::Text(text(0)?.split_whitespace().collect::<Vec<_>>().join(" "))),
        ("CONCAT", 1..) => Ok(Value::Text(texts(cx, args)?.concat())),
        ("TEXTJOIN", 3..) => {
            let skip_empty = cx.value(&args[1])?.to_bool()?;
            let mut parts = texts(cx, &args[2..])?;
            parts.retain(|p| !skip_empty || !p.is_empty());
            Ok(Value::Text(parts.join(&text(0)?)))
        }
        ("SUBSTITUTE", 3) => {
            let old = text(1)?;
            Ok(Value::Text(if old.is_empty() { text(0)? } else { text(0)?.replace(&old, &text(2)?) }))
        }
        ("FIND" | "SEARCH", 2 | 3) => {
            let (mut needle, mut hay) = (text(0)?, text(1)?);
            if name == "SEARCH" {
                (needle, hay) = (needle.to_lowercase(), hay.to_lowercase());
            }
            let skip = count(optional(2, 1.0)? - 1.0)?;
            let from = hay.char_indices().nth(skip).map_or(hay.len(), |(i, _)| i);
            let at = hay[from..].find(&needle).ok_or(ErrorKind::Value)?;
            n((hay[..from + at].chars().count() + 1) as f64)
        }
        ("VALUE", 1) => n(number(0)?),

        ("VLOOKUP" | "HLOOKUP", 3 | 4) => {
            let area = cx.area(&args[1])?;
            let vertical = name == "VLOOKUP";
            let offset = number(2)?;
            if offset < 1.0 || offset > f64::from(if vertical { area.cols() } else { area.rows() }) {
                return Err(ErrorKind::Ref);
            }
            let offset = offset as u32 - 1;
            let keys =
                if vertical { Area { right: area.left, ..area } } else { Area { bottom: area.top, ..area } };
            let approximate = args.get(3).map_or(Ok(true), |a| cx.value(a)?.to_bool())?;
            let at = position(cx, &cx.value(&args[0])?, keys, i32::from(approximate))?;
            let (r, c) = if vertical { (at, offset) } else { (offset, at) };
            cell(cx, area, r, c)
        }
        ("MATCH", 2 | 3) => {
            let order = optional(2, 1.0)?;
            let order = if order == 0.0 { 0 } else { order.signum() as i32 };
            n(f64::from(position(cx, &cx.value(&args[0])?, cx.area(&args[1])?, order)?) + 1.0)
        }
        ("XLOOKUP", 3 | 4) => {
            let (keys, results) = (cx.area(&args[1])?, cx.area(&args[2])?);
            match (position(cx, &cx.value(&args[0])?, keys, 0), args.get(3)) {
                (Ok(at), _) if results.cols() == 1 => cell(cx, results, at, 0),
                (Ok(at), _) => cell(cx, results, 0, at),
                (Err(ErrorKind::Na), Some(default)) => cx.value(default),
                (Err(e), _) => Err(e),
            }
        }
        ("ROW", 0) => n(f64::from(cx.row) + 1.0),
        ("COLUMN", 0) => n(f64::from(cx.col) + 1.0),
        ("ROW", 1) => n(f64::from(cx.area(&args[0])?.top) + 1.0),
        ("COLUMN", 1) => n(f64::from(cx.area(&args[0])?.left) + 1.0),

        ("TODAY", 0) => n(cx.now.floor()),
        ("NOW", 0) => n(cx.now),
        ("DATE", 3) => serial(number(0)?, number(1)?, number(2)?),
        ("YEAR", 1) => n(date::from_serial(day(number(0)?)?).0 as f64),
        ("MONTH", 1) => n(date::from_serial(day(number(0)?)?).1 as f64),
        ("DAY", 1) => n(date::from_serial(day(number(0)?)?).2 as f64),
        ("WEEKDAY", 1 | 2) => {
            let sunday_based = (day(number(0)?)? as i64 - 1).rem_euclid(7);
            n(match optional(1, 1.0)? as i64 {
                1 => sunday_based + 1,
                2 => (sunday_based + 6) % 7 + 1,
                3 => (sunday_based + 6) % 7,
                _ => return Err(ErrorKind::Num),
            } as f64)
        }
        ("DAYS", 2) => n(number(0)?.floor() - number(1)?.floor()),
        ("EDATE", 2) => {
            let (y, m, d) = date::from_serial(day(number(0)?)?);
            let month = m as f64 + number(1)?.trunc();
            // The 31st becomes the last day of shorter months.
            let last = serial(y as f64, month + 1.0, 0.0)?.to_number()?;
            n(serial(y as f64, month, d as f64)?.to_number()?.min(last))
        }
        // A known name with the wrong number of arguments also ends here.
        _ if is_known(name) => Err(ErrorKind::Value),
        _ => Err(ErrorKind::Name),
    }
}

fn is_known(name: &str) -> bool {
    const SAME_IN_SPANISH: &[&str] =
        &["MIN", "MAX", "ABS", "PI", "EXP", "LN", "LOG", "LOG10", "COS", "TAN", "VAR", "AVERAGEIFS"];
    SAME_IN_SPANISH.contains(&name) || SPANISH.iter().any(|(_, en)| *en == name)
}

/// Visits every value of the arguments. The flag tells values written in the formula from cells.
fn each(
    cx: &Context,
    args: &[Expr],
    mut visit: impl FnMut(&Value, bool) -> Result<(), ErrorKind>,
) -> Result<(), ErrorKind> {
    for arg in args {
        match cx.operand(arg)? {
            Operand::Value(Value::Error(e)) => return Err(e),
            Operand::Value(v) => visit(&v, true)?,
            Operand::Area(a) => cx.values.cells(a).try_for_each(|(_, v)| visit(v, false))?,
        }
    }
    Ok(())
}

/// Numbers in the arguments. Text and booleans count only when written in the formula.
fn numbers(cx: &Context, args: &[Expr]) -> Result<Vec<f64>, ErrorKind> {
    let mut out = Vec::new();
    each(cx, args, |v, direct| {
        match v {
            Value::Number(n) => out.push(*n),
            Value::Error(e) => return Err(*e),
            v if direct => out.push(v.to_number()?),
            _ => {}
        }
        Ok(())
    })?;
    Ok(out)
}

fn sorted(cx: &Context, args: &[Expr]) -> Result<Vec<f64>, ErrorKind> {
    let mut v = numbers(cx, args)?;
    v.sort_by(f64::total_cmp);
    Ok(v)
}

fn texts(cx: &Context, args: &[Expr]) -> Result<Vec<String>, ErrorKind> {
    let mut out = Vec::new();
    each(cx, args, |v, _| {
        out.push(v.to_text()?);
        Ok(())
    })?;
    Ok(out)
}

fn mean(v: &[f64]) -> Outcome {
    if v.is_empty() {
        Err(ErrorKind::Div0)
    } else {
        Ok(Value::number(v.iter().sum::<f64>() / v.len() as f64))
    }
}

fn variance(v: &[f64]) -> Outcome {
    if v.len() < 2 {
        return Err(ErrorKind::Div0);
    }
    let mean = v.iter().sum::<f64>() / v.len() as f64;
    Ok(Value::number(v.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / (v.len() - 1) as f64))
}

fn rounded(x: f64, digits: f64, round: fn(f64) -> f64) -> f64 {
    let scale = 10f64.powi(digits.clamp(-300.0, 300.0) as i32);
    // Without this, 1.005 rounds down because it is stored as 1.00499…
    let scaled = crate::value::round15(x * scale);
    if scaled.is_finite() { round(scaled) / scale } else { x }
}

/// A length or position given as a number.
fn count(n: f64) -> Result<usize, ErrorKind> {
    if n < 0.0 { Err(ErrorKind::Value) } else { Ok(n as usize) }
}

/// Checks that a serial number is a date that can be split into year, month and day.
fn day(serial: f64) -> Result<f64, ErrorKind> {
    if (0.0..2_958_466.0).contains(&serial) { Ok(serial) } else { Err(ErrorKind::Num) }
}

fn serial(y: f64, m: f64, d: f64) -> Outcome {
    if [y, m, d].iter().any(|v| v.abs() > 1e6) {
        return Err(ErrorKind::Num);
    }
    Ok(Value::Number(date::to_serial(y as i64, m as i64, d as i64)))
}

fn cell(cx: &Context, area: Area, row: u32, col: u32) -> Outcome {
    if row >= area.rows() || col >= area.cols() {
        return Err(ErrorKind::Ref);
    }
    match cx.values.get(area.sheet, area.top + row, area.left + col) {
        Value::Error(e) => Err(*e),
        v => Ok(v.clone()),
    }
}

fn index(cx: &Context, area: &Expr, row: &Expr, col: Option<&Expr>) -> Result<Operand, ErrorKind> {
    let area = cx.area(area)?;
    let (mut row, mut col) = (cx.number(row)?, col.map(|c| cx.number(c)).transpose()?);
    // With one index, a single row is read along its columns.
    if col.is_none() && area.rows() == 1 {
        (row, col) = (1.0, Some(row));
    }
    let span = |n: f64, first: u32, len: u32| match n {
        0.0 => Ok((first, first + len - 1)),
        n if n >= 1.0 && n < f64::from(len) + 1.0 => Ok((first + n as u32 - 1, first + n as u32 - 1)),
        _ => Err(ErrorKind::Ref),
    };
    let (top, bottom) = span(row, area.top, area.rows())?;
    let (left, right) =
        span(col.unwrap_or(if area.cols() == 1 { 1.0 } else { 0.0 }), area.left, area.cols())?;
    Ok(Operand::Area(Area { top, bottom, left, right, ..area }))
}

/// Index of a value in a single row or column. `order` is 0 for an exact match, 1 for the last
/// value that is not greater in an ascending list, and -1 for the opposite.
fn position(cx: &Context, wanted: &Value, area: Area, order: i32) -> Result<u32, ErrorKind> {
    if area.rows() > 1 && area.cols() > 1 {
        return Err(ErrorKind::Na);
    }
    let pattern = match wanted {
        Value::Text(t) if order == 0 => Some(t.to_lowercase()),
        _ => None,
    };
    let mut best = None;
    for ((r, c), v) in cx.values.cells(area) {
        let at = (r - area.top) + (c - area.left);
        let same_type = std::mem::discriminant(v) == std::mem::discriminant(wanted)
            || (*wanted == Value::Empty && matches!(v, Value::Number(_)));
        if !same_type {
            continue;
        }
        let order_here = compare(v, wanted);
        match (&pattern, v) {
            (Some(p), Value::Text(t)) if wildcard(p, &t.to_lowercase()) => return Ok(at),
            _ if order == 0 && order_here == Ordering::Equal => return Ok(at),
            _ if order > 0 && order_here != Ordering::Greater => best = Some(at),
            _ if order < 0 && order_here != Ordering::Less => best = Some(at),
            _ if order == 0 => {}
            _ => break,
        }
    }
    best.ok_or(ErrorKind::Na)
}

/// `*` stands for any text and `?` for any character.
fn wildcard(pattern: &str, text: &str) -> bool {
    let (p, t): (Vec<char>, Vec<char>) = (pattern.chars().collect(), text.chars().collect());
    let (mut i, mut j) = (0, 0);
    let mut star = None;
    while j < t.len() {
        if i < p.len() && p[i] == '*' {
            star = Some((i, j));
            i += 1;
        } else if i < p.len() && (p[i] == '?' || p[i] == t[j]) {
            i += 1;
            j += 1;
        } else if let Some((si, sj)) = star {
            star = Some((si, sj + 1));
            i = si + 1;
            j = sj + 1;
        } else {
            return false;
        }
    }
    p[i..].iter().all(|c| *c == '*')
}

/// Offsets of the cells that meet every (range, criterion) pair.
fn matching(cx: &Context, pairs: &[Expr]) -> Result<Vec<(u32, u32)>, ErrorKind> {
    if pairs.len() % 2 != 0 {
        return Err(ErrorKind::Value);
    }
    let tests = pairs
        .chunks(2)
        .map(|p| Ok((cx.area(&p[0])?, Criterion::new(cx.value(&p[1])?))))
        .collect::<Result<Vec<_>, ErrorKind>>()?;
    let first = tests[0].0;
    if tests.iter().any(|(a, _)| (a.rows(), a.cols()) != (first.rows(), first.cols())) {
        return Err(ErrorKind::Value);
    }
    let meets =
        |r: u32, c: u32| tests.iter().all(|(a, t)| t.test(cx.values.get(a.sheet, a.top + r, a.left + c)));
    // Empty cells are visited only if one could match, and never beyond the last used row.
    if tests.iter().all(|(_, t)| t.test(&Value::Empty)) {
        let last = |a: &Area| cx.values.cells(*a).map(|((r, _), _)| r - a.top + 1).max().unwrap_or(0);
        let whole = first.rows() == crate::MAX_ROWS;
        let rows = if whole { tests.iter().map(|(a, _)| last(a)).max().unwrap_or(0) } else { first.rows() };
        return Ok((0..rows)
            .flat_map(|r| (0..first.cols()).map(move |c| (r, c)))
            .filter(|p| meets(p.0, p.1))
            .collect());
    }
    let (base, _) =
        tests.iter().find(|(_, t)| !t.test(&Value::Empty)).expect("some test rejects empty cells");
    let offsets = cx.values.cells(*base).map(|((r, c), _)| (r - base.top, c - base.left));
    Ok(offsets.filter(|p| meets(p.0, p.1)).collect())
}

fn conditional(cx: &Context, target: Area, offsets: &[(u32, u32)], average: bool) -> Outcome {
    let mut found = Vec::new();
    for (r, c) in offsets {
        match cx.values.get(target.sheet, target.top + r, target.left + c) {
            Value::Number(n) => found.push(*n),
            Value::Error(e) => return Err(*e),
            _ => {}
        }
    }
    if average { mean(&found) } else { Ok(Value::number(found.iter().sum())) }
}

/// A condition such as `">=10"`, `"<>x"`, `"a*"` or a plain value.
struct Criterion {
    accept: &'static [Ordering],
    value: Value,
}

impl Criterion {
    fn new(value: Value) -> Self {
        use Ordering::{Equal, Greater, Less};
        let Value::Text(text) = value else { return Self { accept: &[Equal], value } };
        let operators: [(&str, &'static [Ordering]); 6] = [
            (">=", &[Greater, Equal]),
            ("<=", &[Less, Equal]),
            ("<>", &[Less, Greater]),
            (">", &[Greater]),
            ("<", &[Less]),
            ("=", &[Equal]),
        ];
        let (accept, rest) = operators
            .iter()
            .find_map(|(op, accept)| text.strip_prefix(op).map(|rest| (*accept, rest)))
            .unwrap_or((&[Equal], &text));
        Self { accept, value: parse_literal(rest).0 }
    }

    fn test(&self, v: &Value) -> bool {
        let negated = self.accept == [Ordering::Less, Ordering::Greater];
        let equality = negated || self.accept == [Ordering::Equal];
        if equality {
            let equal = match (&self.value, v) {
                (Value::Text(p), Value::Text(t)) => wildcard(&p.to_lowercase(), &t.to_lowercase()),
                (Value::Empty, v) => *v == Value::Empty,
                (a, b) => std::mem::discriminant(a) == std::mem::discriminant(b) && compare(a, b).is_eq(),
            };
            return equal != negated;
        }
        std::mem::discriminant(&self.value) == std::mem::discriminant(v)
            && self.accept.contains(&compare(v, &self.value))
    }
}
