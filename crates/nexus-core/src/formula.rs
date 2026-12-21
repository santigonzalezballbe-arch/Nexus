//! Turns formula text into a tree.
//!
//! Arguments are separated by `;` or `,`. A comma between digits is a decimal mark when the
//! formula also uses `;`, or when it is outside any parentheses, as people type it in Spanish.

use crate::functions;
use crate::refs::{self, Reference};
use crate::value::ErrorKind;

#[derive(Debug, Clone, PartialEq)]
pub enum Expr {
    Number(f64),
    Text(String),
    Bool(bool),
    Error(ErrorKind),
    Ref(Reference),
    Negate(Box<Expr>),
    Percent(Box<Expr>),
    Binary(Op, Box<Expr>, Box<Expr>),
    Call(String, Vec<Expr>),
    /// An argument left blank, as in `IF(A1;;1)`.
    Missing,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Op {
    Add,
    Sub,
    Mul,
    Div,
    Pow,
    Concat,
    Eq,
    Ne,
    Lt,
    Le,
    Gt,
    Ge,
}

#[derive(Debug, Clone, PartialEq)]
enum Token {
    Number(f64),
    Text(String),
    Error(ErrorKind),
    Ref(Reference),
    Name(String),
    Op(Op),
    Percent,
    Open,
    Close,
    Separator,
}

/// Deeper formulas are rejected instead of risking a stack overflow.
const MAX_DEPTH: u32 = 100;

/// Parses the text after the `=`.
pub fn parse(source: &str) -> Result<Expr, ErrorKind> {
    let mut parser = Parser { tokens: tokenize(source)?, at: 0, depth: 0 };
    let expr = parser.binary(0)?;
    if parser.at == parser.tokens.len() { Ok(expr) } else { Err(ErrorKind::Syntax) }
}

fn tokenize(source: &str) -> Result<Vec<Token>, ErrorKind> {
    let bytes = source.as_bytes();
    let semicolons = refs::outside_strings(source).any(|(_, c)| c == ';');
    let mut tokens = Vec::new();
    let mut depth = 0;
    let mut i = 0;
    while let Some(c) = source[i..].chars().next() {
        if let Some((reference, len)) = refs::scan(source, i) {
            tokens.push(Token::Ref(reference));
            i += len;
            continue;
        }
        let two = source.get(i..i + 2).unwrap_or_default();
        let (token, len) = match c {
            _ if c.is_whitespace() => {
                i += c.len_utf8();
                continue;
            }
            '0'..='9' | '.' => {
                let digits = |from: usize| bytes[from..].iter().take_while(|b| b.is_ascii_digit()).count();
                let mut end = i + digits(i);
                let mut number = source[i..end].to_owned();
                let comma =
                    (semicolons || depth == 0) && bytes.get(end) == Some(&b',') && digits(end + 1) > 0;
                if bytes.get(end) == Some(&b'.') || comma {
                    let fraction = digits(end + 1);
                    number.push('.');
                    number.push_str(&source[end + 1..end + 1 + fraction]);
                    end += 1 + fraction;
                }
                if matches!(bytes.get(end), Some(b'e' | b'E')) {
                    let sign = usize::from(matches!(bytes.get(end + 1), Some(b'+' | b'-')));
                    let exponent = digits(end + 1 + sign);
                    if exponent > 0 {
                        number.push_str(&source[end..end + 1 + sign + exponent]);
                        end += 1 + sign + exponent;
                    }
                }
                (Token::Number(number.parse().map_err(|_| ErrorKind::Syntax)?), end - i)
            }
            '"' => {
                let mut text = String::new();
                let mut chars = source[i + 1..].char_indices().peekable();
                loop {
                    match chars.next() {
                        Some((_, '"')) if chars.next_if(|(_, c)| *c == '"').is_some() => text.push('"'),
                        Some((at, '"')) => break (Token::Text(text), at + 2),
                        Some((_, c)) => text.push(c),
                        None => return Err(ErrorKind::Syntax),
                    }
                }
            }
            '#' if source[i..].starts_with("#REF!") => (Token::Error(ErrorKind::Ref), 5),
            '#' if source[i..].starts_with("#N/A") => (Token::Error(ErrorKind::Na), 4),
            '(' => {
                depth += 1;
                (Token::Open, 1)
            }
            ')' => {
                depth -= 1;
                (Token::Close, 1)
            }
            ';' | ',' => (Token::Separator, 1),
            '%' => (Token::Percent, 1),
            '+' => (Token::Op(Op::Add), 1),
            '-' => (Token::Op(Op::Sub), 1),
            '*' => (Token::Op(Op::Mul), 1),
            '/' => (Token::Op(Op::Div), 1),
            '^' => (Token::Op(Op::Pow), 1),
            '&' => (Token::Op(Op::Concat), 1),
            '=' => (Token::Op(Op::Eq), 1),
            '<' if two == "<>" => (Token::Op(Op::Ne), 2),
            '<' if two == "<=" => (Token::Op(Op::Le), 2),
            '>' if two == ">=" => (Token::Op(Op::Ge), 2),
            '<' => (Token::Op(Op::Lt), 1),
            '>' => (Token::Op(Op::Gt), 1),
            _ if c.is_alphabetic() => {
                let is_part = |c: char| c.is_alphanumeric() || matches!(c, '.' | '_');
                let len = source[i..].find(|c| !is_part(c)).unwrap_or(source.len() - i);
                (Token::Name(source[i..i + len].to_uppercase()), len)
            }
            _ => return Err(ErrorKind::Syntax),
        };
        tokens.push(token);
        i += len;
    }
    Ok(tokens)
}

/// Rewrites a cell's formula the way Excel stores it: English names and `,` between arguments.
/// None if it is not a valid formula.
pub fn to_excel(raw: &str) -> Option<String> {
    let source = raw.strip_prefix('=')?;
    parse(source).ok()?;
    let mut out = String::from("=");
    for token in tokenize(source).ok()? {
        out += &match token {
            Token::Number(n) => n.to_string(),
            Token::Text(t) => format!("\"{}\"", t.replace('"', "\"\"")),
            Token::Error(e) => e.as_str().to_owned(),
            Token::Ref(r) => refs::write(&r),
            Token::Name(name) => match name.as_str() {
                "VERDADERO" => "TRUE".to_owned(),
                "FALSO" => "FALSE".to_owned(),
                name => functions::english(name).to_owned(),
            },
            Token::Percent => "%".to_owned(),
            Token::Open => "(".to_owned(),
            Token::Close => ")".to_owned(),
            Token::Separator => ",".to_owned(),
            Token::Op(op) => match op {
                Op::Add => "+",
                Op::Sub => "-",
                Op::Mul => "*",
                Op::Div => "/",
                Op::Pow => "^",
                Op::Concat => "&",
                Op::Eq => "=",
                Op::Ne => "<>",
                Op::Lt => "<",
                Op::Le => "<=",
                Op::Gt => ">",
                Op::Ge => ">=",
            }
            .to_owned(),
        };
    }
    Some(out)
}

struct Parser {
    tokens: Vec<Token>,
    at: usize,
    depth: u32,
}

impl Parser {
    fn peek(&self) -> Option<&Token> {
        self.tokens.get(self.at)
    }

    fn eat(&mut self, token: &Token) -> bool {
        let found = self.peek() == Some(token);
        self.at += usize::from(found);
        found
    }

    fn binary(&mut self, min: u8) -> Result<Expr, ErrorKind> {
        self.depth += 1;
        if self.depth > MAX_DEPTH {
            return Err(ErrorKind::Syntax);
        }
        let mut left = self.unary()?;
        // Left-deep chains such as 1+1+1 nest the tree without nesting calls here.
        let mut links = 0;
        while let Some(&Token::Op(op)) = self.peek() {
            let power = match op {
                Op::Eq | Op::Ne | Op::Lt | Op::Le | Op::Gt | Op::Ge => 1,
                Op::Concat => 2,
                Op::Add | Op::Sub => 3,
                Op::Mul | Op::Div => 4,
                Op::Pow => 5,
            };
            if power <= min {
                break;
            }
            links += 1;
            if links > 1000 {
                return Err(ErrorKind::Syntax);
            }
            self.at += 1;
            left = Expr::Binary(op, Box::new(left), Box::new(self.binary(power)?));
        }
        self.depth -= 1;
        Ok(left)
    }

    /// As in Excel, the sign binds tighter than `^`: -2^2 is 4.
    fn unary(&mut self) -> Result<Expr, ErrorKind> {
        let mut negate = false;
        loop {
            if self.eat(&Token::Op(Op::Sub)) {
                negate = !negate;
            } else if !self.eat(&Token::Op(Op::Add)) {
                break;
            }
        }
        let mut expr = self.primary()?;
        while self.eat(&Token::Percent) {
            expr = Expr::Percent(Box::new(expr));
        }
        Ok(if negate { Expr::Negate(Box::new(expr)) } else { expr })
    }

    fn primary(&mut self) -> Result<Expr, ErrorKind> {
        let token = self.peek().cloned().ok_or(ErrorKind::Syntax)?;
        self.at += 1;
        Ok(match token {
            Token::Number(n) => Expr::Number(n),
            Token::Text(t) => Expr::Text(t),
            Token::Error(e) => Expr::Error(e),
            Token::Ref(r) => Expr::Ref(r),
            Token::Open => {
                let expr = self.binary(0)?;
                if !self.eat(&Token::Close) {
                    return Err(ErrorKind::Syntax);
                }
                expr
            }
            Token::Name(name) if self.eat(&Token::Open) => Expr::Call(name, self.arguments()?),
            Token::Name(name) => match name.as_str() {
                "TRUE" | "VERDADERO" => Expr::Bool(true),
                "FALSE" | "FALSO" => Expr::Bool(false),
                _ => Expr::Error(ErrorKind::Name),
            },
            _ => return Err(ErrorKind::Syntax),
        })
    }

    fn arguments(&mut self) -> Result<Vec<Expr>, ErrorKind> {
        let mut args = Vec::new();
        if self.eat(&Token::Close) {
            return Ok(args);
        }
        loop {
            args.push(match self.peek() {
                Some(Token::Separator | Token::Close) => Expr::Missing,
                _ => self.binary(0)?,
            });
            if self.eat(&Token::Close) {
                return Ok(args);
            }
            if !self.eat(&Token::Separator) {
                return Err(ErrorKind::Syntax);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_bad_syntax_without_panicking() {
        for bad in ["", "1+", "(1", "1)", "SUM(1", "\"a", "1 2", "SUM(1 2)", "ñ!", "@", "'x'!", "*2", "é€"]
        {
            assert!(parse(bad).is_err(), "{bad}");
        }
        assert!(parse(&"(".repeat(100_000)).is_err());
        assert!(parse(&format!("1{}", "+1".repeat(100_000))).is_err());
        assert!(parse(&format!("1{}", "+1".repeat(500))).is_ok());
    }

    #[test]
    fn commas_are_decimals_only_when_that_is_clear() {
        assert_eq!(parse("3,5"), Ok(Expr::Number(3.5)));
        let call = |args| Ok(Expr::Call("SUM".into(), args));
        assert_eq!(parse("sum(3,5)"), call(vec![Expr::Number(3.0), Expr::Number(5.0)]));
        assert_eq!(parse("SUM(3,5;1)"), call(vec![Expr::Number(3.5), Expr::Number(1.0)]));
    }

    #[test]
    fn excel_gets_english_names_and_commas() {
        let convert = |raw| to_excel(raw).unwrap();
        assert_eq!(
            convert("=SI(a1>=1,5;SUMA('Mi hoja'!$B$1:C2);\"a \"\"b\"\"\")"),
            "=IF(A1>=1.5,SUM('Mi hoja'!$B$1:C2),\"a \"\"b\"\"\")"
        );
        assert_eq!(convert("=verdadero&contar.si(A:A;\">2\")"), "=TRUE&COUNTIF(A:A,\">2\")");
        assert_eq!(to_excel("=1+"), None);
        assert_eq!(to_excel("hola"), None);
    }
}
