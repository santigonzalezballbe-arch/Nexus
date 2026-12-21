//! Computes the value of every cell.

use std::collections::{BTreeMap, HashMap};
use std::sync::Arc;

use crate::formula::{self, Expr, Op};
use crate::functions;
use crate::refs::Reference;
use crate::value::{ErrorKind, Value, parse_literal};
use crate::workbook::Workbook;

type Position = (u32, u32);
type Key = (usize, u32, u32);

/// A block of cells of one sheet, inclusive.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Area {
    pub sheet: usize,
    pub top: u32,
    pub left: u32,
    pub bottom: u32,
    pub right: u32,
}

impl Area {
    pub fn rows(&self) -> u32 {
        self.bottom - self.top + 1
    }

    pub fn cols(&self) -> u32 {
        self.right - self.left + 1
    }
}

#[derive(Debug, Clone)]
pub enum Operand {
    Value(Value),
    Area(Area),
}

/// Values of a workbook, plus the parsed formulas so that later runs skip parsing.
#[derive(Default)]
pub struct Values {
    sheets: Vec<BTreeMap<Position, Value>>,
    parsed: HashMap<String, Arc<Result<Expr, ErrorKind>>>,
}

static EMPTY: Value = Value::Empty;

impl Values {
    pub fn get(&self, sheet: usize, row: u32, col: u32) -> &Value {
        self.sheets.get(sheet).and_then(|s| s.get(&(row, col))).unwrap_or(&EMPTY)
    }

    /// Non-empty cells of an area, row by row.
    pub fn cells(&self, a: Area) -> impl Iterator<Item = (Position, &Value)> {
        self.sheets[a.sheet]
            .range((a.top, a.left)..=(a.bottom, a.right))
            .filter(move |((_, c), _)| (a.left..=a.right).contains(c))
            .map(|(p, v)| (*p, v))
    }

    /// Recomputes everything. `now` is the local date and time as a serial number.
    pub fn recalculate(&mut self, book: &Workbook, now: f64) {
        let mut formulas: BTreeMap<Key, Arc<Result<Expr, ErrorKind>>> = BTreeMap::new();
        let mut parsed = HashMap::new();
        self.sheets.clear();
        for (s, sheet) in book.sheets.iter().enumerate() {
            let mut values = BTreeMap::new();
            for (&(r, c), cell) in &sheet.cells {
                if let Some(source) = cell.raw.strip_prefix('=').filter(|s| !s.is_empty()) {
                    let expr = parsed.entry(source.to_owned()).or_insert_with(|| {
                        self.parsed.remove(source).unwrap_or_else(|| Arc::new(formula::parse(source)))
                    });
                    formulas.insert((s, r, c), expr.clone());
                } else if !cell.raw.is_empty() {
                    values.insert((r, c), parse_literal(&cell.raw).0);
                }
            }
            self.sheets.push(values);
        }
        self.parsed = parsed;

        #[derive(PartialEq)]
        enum State {
            Waiting,
            Done,
        }
        let mut states: HashMap<Key, State> = HashMap::new();
        // An explicit stack: a column of running totals is a chain thousands of cells long.
        for &start in formulas.keys() {
            let mut stack = vec![start];
            while let Some(&key) = stack.last() {
                let (s, r, c) = key;
                let expr = &formulas[&key];
                let value = match (states.get(&key), &**expr) {
                    (Some(State::Done), _) => {
                        stack.pop();
                        continue;
                    }
                    (_, Err(e)) => Value::Error(*e),
                    (Some(State::Waiting), Ok(expr)) => {
                        let context = Context { book, values: self, sheet: s, row: r, col: c, now };
                        context.value(expr).unwrap_or_else(Value::Error)
                    }
                    (None, Ok(expr)) => {
                        states.insert(key, State::Waiting);
                        let mut needed = Vec::new();
                        dependencies(book, s, expr, &mut |a| {
                            let range =
                                formulas.range((a.sheet, a.top, a.left)..=(a.sheet, a.bottom, a.right));
                            needed
                                .extend(range.map(|(k, _)| *k).filter(|k| (a.left..=a.right).contains(&k.2)));
                        });
                        let mut circular = false;
                        for dependency in needed {
                            match states.get(&dependency) {
                                Some(State::Done) => {}
                                None => stack.push(dependency),
                                Some(State::Waiting) => {
                                    circular = true;
                                    // Every cell that is waiting since then is part of the loop.
                                    let from = stack.iter().position(|k| *k == dependency).unwrap_or(0);
                                    for k in stack[from..].to_vec() {
                                        if states.get(&k) == Some(&State::Waiting) {
                                            states.insert(k, State::Done);
                                            let error = Value::Error(ErrorKind::Circular);
                                            self.sheets[k.0].insert((k.1, k.2), error);
                                        }
                                    }
                                }
                            }
                        }
                        debug_assert!(!circular || states[&key] == State::Done);
                        continue;
                    }
                };
                self.sheets[s].insert((r, c), value);
                states.insert(key, State::Done);
                stack.pop();
            }
        }
    }
}

fn area(book: &Workbook, sheet: usize, r: &Reference) -> Result<Area, ErrorKind> {
    let sheet = match &r.sheet {
        Some(name) => book.find_sheet(name).ok_or(ErrorKind::Ref)?,
        None => sheet,
    };
    let (top, left, bottom, right) = r.bounds();
    Ok(Area { sheet, top, left, bottom, right })
}

fn dependencies(book: &Workbook, sheet: usize, expr: &Expr, found: &mut impl FnMut(Area)) {
    match expr {
        Expr::Ref(r) => {
            if let Ok(a) = area(book, sheet, r) {
                found(a);
            }
        }
        Expr::Negate(e) | Expr::Percent(e) => dependencies(book, sheet, e, found),
        Expr::Binary(_, a, b) => {
            dependencies(book, sheet, a, found);
            dependencies(book, sheet, b, found);
        }
        // These read only the position of their argument, never its value.
        Expr::Call(name, _) if matches!(name.as_str(), "ROW" | "COLUMN" | "FILA" | "COLUMNA") => {}
        Expr::Call(_, args) => args.iter().for_each(|a| dependencies(book, sheet, a, found)),
        Expr::Number(_) | Expr::Text(_) | Expr::Bool(_) | Expr::Error(_) | Expr::Missing => {}
    }
}

/// Where a formula is being evaluated.
pub struct Context<'a> {
    book: &'a Workbook,
    pub values: &'a Values,
    sheet: usize,
    pub row: u32,
    pub col: u32,
    pub now: f64,
}

impl Context<'_> {
    pub fn operand(&self, expr: &Expr) -> Result<Operand, ErrorKind> {
        Ok(Operand::Value(match expr {
            Expr::Ref(r) => return area(self.book, self.sheet, r).map(Operand::Area),
            Expr::Call(name, args) => return functions::call(self, name, args),
            Expr::Number(n) => Value::Number(*n),
            Expr::Text(t) => Value::Text(t.clone()),
            Expr::Bool(b) => Value::Bool(*b),
            Expr::Error(e) => return Err(*e),
            Expr::Missing => Value::Empty,
            Expr::Negate(e) => Value::Number(-self.number(e)?),
            Expr::Percent(e) => Value::Number(self.number(e)? / 100.0),
            Expr::Binary(op, a, b) => binary(*op, &self.value(a)?, &self.value(b)?)?,
        }))
    }

    /// A single value. Areas of one cell count; bigger ones do not.
    pub fn value(&self, expr: &Expr) -> Result<Value, ErrorKind> {
        let value = match self.operand(expr)? {
            Operand::Value(v) => v,
            Operand::Area(a) if a.rows() == 1 && a.cols() == 1 => {
                self.values.get(a.sheet, a.top, a.left).clone()
            }
            Operand::Area(_) => return Err(ErrorKind::Value),
        };
        if let Value::Error(e) = value { Err(e) } else { Ok(value) }
    }

    pub fn number(&self, expr: &Expr) -> Result<f64, ErrorKind> {
        self.value(expr)?.to_number()
    }

    pub fn text(&self, expr: &Expr) -> Result<String, ErrorKind> {
        self.value(expr)?.to_text()
    }

    pub fn area(&self, expr: &Expr) -> Result<Area, ErrorKind> {
        match self.operand(expr)? {
            Operand::Area(a) => Ok(a),
            Operand::Value(Value::Error(e)) => Err(e),
            Operand::Value(_) => Err(ErrorKind::Value),
        }
    }
}

fn binary(op: Op, a: &Value, b: &Value) -> Result<Value, ErrorKind> {
    use std::cmp::Ordering::{Equal, Greater, Less};
    let math = |f: fn(f64, f64) -> f64| Ok(Value::number(f(a.to_number()?, b.to_number()?)));
    let is = |orders: &[std::cmp::Ordering]| Ok(Value::Bool(orders.contains(&compare(a, b))));
    match op {
        Op::Add => math(|a, b| a + b),
        Op::Sub => math(|a, b| a - b),
        Op::Mul => math(|a, b| a * b),
        Op::Div if b.to_number()? == 0.0 => a.to_number().and(Err(ErrorKind::Div0)),
        Op::Div => math(|a, b| a / b),
        Op::Pow => math(f64::powf),
        Op::Concat => Ok(Value::Text(a.to_text()? + &b.to_text()?)),
        Op::Eq => is(&[Equal]),
        Op::Ne => is(&[Less, Greater]),
        Op::Lt => is(&[Less]),
        Op::Le => is(&[Less, Equal]),
        Op::Gt => is(&[Greater]),
        Op::Ge => is(&[Greater, Equal]),
    }
}

/// Excel's order: numbers, then text ignoring case, then booleans. An empty cell equals 0 and "".
pub fn compare(a: &Value, b: &Value) -> std::cmp::Ordering {
    let rank = |v: &Value| match v {
        Value::Empty | Value::Number(_) => 0,
        Value::Text(_) => 1,
        Value::Bool(_) => 2,
        Value::Error(_) => 3,
    };
    match (a, b) {
        (Value::Text(a), Value::Text(b)) => a.to_lowercase().cmp(&b.to_lowercase()),
        (Value::Empty, Value::Text(t)) => "".cmp(t.as_str()),
        (Value::Text(t), Value::Empty) => t.as_str().cmp(""),
        (Value::Empty, Value::Bool(b)) => false.cmp(b),
        (Value::Bool(b), Value::Empty) => b.cmp(&false),
        (Value::Bool(a), Value::Bool(b)) => a.cmp(b),
        _ if rank(a) == 0 && rank(b) == 0 => {
            let n = |v: &Value| crate::value::round15(v.to_number().unwrap_or(0.0));
            n(a).total_cmp(&n(b))
        }
        _ => rank(a).cmp(&rank(b)),
    }
}
