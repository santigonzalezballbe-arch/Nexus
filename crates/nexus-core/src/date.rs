//! Dates are day numbers counted from 1899-12-30, as in Excel. The fraction is the time of day.

/// Days from 1970-01-01 to a civil date. Algorithm by Howard Hinnant.
fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    era * 146_097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719_468
}

const EPOCH: i64 = 25_569;

/// Months and days outside their usual range roll over, as in Excel's DATE.
pub fn to_serial(year: i64, month: i64, day: i64) -> f64 {
    let year = year + (month - 1).div_euclid(12);
    let month = (month - 1).rem_euclid(12) + 1;
    (days_from_civil(year, month, 1) + day - 1 + EPOCH) as f64
}

pub fn from_serial(serial: f64) -> (i64, i64, i64) {
    let z = serial.floor() as i64 - EPOCH + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    (yoe + era * 400 + i64::from(month <= 2), month, doy - (153 * mp + 2) / 5 + 1)
}

/// Reads 2027-01-31, 31/1/2027 and 31-1-2027. Rejects dates that do not exist.
pub fn parse(text: &str) -> Option<f64> {
    let separator = if text.contains('/') { '/' } else { '-' };
    let parts: Vec<&str> = text.split(separator).collect();
    let [a, b, c] = parts[..] else { return None };
    if !parts.iter().all(|p| !p.is_empty() && p.len() <= 4 && p.bytes().all(|b| b.is_ascii_digit())) {
        return None;
    }
    let (y, m, d) = if a.len() == 4 { (a, b, c) } else { (c, b, a) };
    if y.len() != 4 {
        return None;
    }
    let date = (y.parse().ok()?, m.parse().ok()?, d.parse().ok()?);
    let serial = to_serial(date.0, date.1, date.2);
    (from_serial(serial) == date).then_some(serial)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_excel() {
        assert_eq!(to_serial(2026, 12, 21), 46_377.0);
        assert_eq!(to_serial(1900, 3, 1), 61.0);
        assert_eq!(from_serial(46_377.9), (2026, 12, 21));
        assert_eq!(to_serial(2027, 14, 1), to_serial(2028, 2, 1));
        assert_eq!(to_serial(2028, 3, 0), to_serial(2028, 2, 29));
        for serial in 1..80_000 {
            let (y, m, d) = from_serial(serial as f64);
            assert_eq!(to_serial(y, m, d), serial as f64);
        }
    }

    #[test]
    fn parses_only_real_dates() {
        assert_eq!(parse("2026-12-21"), Some(46_377.0));
        assert_eq!(parse("21/12/2026"), Some(46_377.0));
        for bad in ["31/2/2027", "1/2", "12-34-56", "2027-13-01", "a/b/2027", "1/1/27", "//2027"] {
            assert_eq!(parse(bad), None, "{bad}");
        }
    }
}
