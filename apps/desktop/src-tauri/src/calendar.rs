//! Events, tasks and reminders. Times are local and have no time zone: 10:00 stays 10:00 when traveling.

use std::time::Duration;

use chrono::{Datelike, Days, Local, Months, NaiveDate, NaiveDateTime, TimeDelta, Weekday};
use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;

use crate::db::Db;
use crate::error::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Repeat {
    Daily,
    /// Monday to Friday.
    Weekdays,
    Weekly,
    Monthly,
    Yearly,
}

const REPEATS: [(Repeat, &str); 5] = [
    (Repeat::Daily, "daily"),
    (Repeat::Weekdays, "weekdays"),
    (Repeat::Weekly, "weekly"),
    (Repeat::Monthly, "monthly"),
    (Repeat::Yearly, "yearly"),
];

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Event {
    /// 0 for an event that is not saved yet.
    pub id: i64,
    pub title: String,
    pub all_day: bool,
    /// Of the first occurrence.
    pub start: NaiveDateTime,
    /// Not included. All-day events end at 00:00 of the next day.
    pub end: NaiveDateTime,
    pub repeat: Option<Repeat>,
    /// Last day the event can start on.
    pub until: Option<NaiveDate>,
    /// Minutes before the start.
    pub reminder: Option<i64>,
    pub color: u8,
    pub location: String,
    pub notes: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Occurrence {
    pub event: Event,
    pub start: NaiveDateTime,
    pub end: NaiveDateTime,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Task {
    /// 0 for a task that is not saved yet.
    pub id: i64,
    pub title: String,
    pub due: Option<NaiveDate>,
    pub done: bool,
    pub notes: String,
}

const DATE_TIME: &str = "%Y-%m-%dT%H:%M:%S";

fn text(row: &Row, name: &str) -> rusqlite::Result<String> {
    row.get(name)
}

fn date_time(row: &Row, name: &str) -> rusqlite::Result<NaiveDateTime> {
    NaiveDateTime::parse_from_str(&text(row, name)?, DATE_TIME)
        .map_err(|e| rusqlite::Error::FromSqlConversionFailure(0, rusqlite::types::Type::Text, Box::new(e)))
}

fn date(row: &Row, name: &str) -> rusqlite::Result<Option<NaiveDate>> {
    Ok(row.get::<_, Option<String>>(name)?.and_then(|s| s.parse().ok()))
}

fn event(row: &Row) -> rusqlite::Result<Event> {
    let repeat: Option<String> = row.get("repeat")?;
    Ok(Event {
        id: row.get("id")?,
        title: row.get("title")?,
        all_day: row.get("all_day")?,
        start: date_time(row, "starts")?,
        end: date_time(row, "ends")?,
        repeat: REPEATS.iter().find(|(_, name)| Some(*name) == repeat.as_deref()).map(|(r, _)| *r),
        until: date(row, "until")?,
        reminder: row.get("reminder")?,
        color: row.get("color")?,
        location: row.get("location")?,
        notes: row.get("notes")?,
    })
}

impl Event {
    /// Start of the n-th repetition, or None when that month does not have the day.
    fn nth(&self, n: u32) -> Option<NaiveDateTime> {
        let day = self.start.date();
        let months = |count: u32| day.checked_add_months(Months::new(count)).filter(|d| d.day() == day.day());
        let days = |count: u64| day.checked_add_days(Days::new(count));
        let date = match self.repeat? {
            Repeat::Daily => days(n.into()),
            Repeat::Weekdays => days(n.into()).filter(|d| !matches!(d.weekday(), Weekday::Sat | Weekday::Sun)),
            Repeat::Weekly => days(u64::from(n) * 7),
            Repeat::Monthly => months(n),
            Repeat::Yearly => months(n * 12),
        }?;
        Some(date.and_time(self.start.time()))
    }

    /// Starts of the occurrences that overlap the period, without looking at exceptions.
    fn starts(&self, from: NaiveDateTime, to: NaiveDateTime) -> Vec<NaiveDateTime> {
        let length = self.end - self.start;
        let overlaps = |start: NaiveDateTime| start < to && (start + length > from || start >= from);
        let Some(repeat) = self.repeat else {
            return if overlaps(self.start) { vec![self.start] } else { vec![] };
        };
        // Skips most of the repetitions before the period.
        let gap = (from - length - self.start).num_days().max(0);
        let step = match repeat {
            Repeat::Daily | Repeat::Weekdays => 1,
            Repeat::Weekly => 7,
            Repeat::Monthly => 31,
            Repeat::Yearly => 366,
        };
        let first = (gap / step - 1).max(0) as u32;
        let last_day = self.until.unwrap_or(NaiveDate::MAX).min(to.date());
        // A year in days bounds the longest period shown, plus the repetitions the estimate left behind.
        let limit = first.saturating_add(((to - from).num_days().max(0) / step + gap / step / 20 + length.num_days() / step + 8) as u32);
        (first..=limit).filter_map(|n| self.nth(n)).filter(|s| s.date() <= last_day && overlaps(*s)).collect()
    }
}

fn occurrences(conn: &Connection, from: NaiveDateTime, to: NaiveDateTime) -> rusqlite::Result<Vec<Occurrence>> {
    let mut skipped = conn.prepare_cached("SELECT 1 FROM event_exceptions WHERE event_id = ?1 AND day = ?2")?;
    let mut query = conn.prepare_cached(
        "SELECT * FROM events WHERE starts < ?2 AND (ends > ?1 OR starts >= ?1 OR repeat IS NOT NULL)",
    )?;
    let bounds = params![from.format(DATE_TIME).to_string(), to.format(DATE_TIME).to_string()];
    let events: Vec<Event> = query.query_map(bounds, event)?.collect::<Result<_, _>>()?;
    let mut found = Vec::new();
    for event in events {
        for start in event.starts(from, to) {
            if event.repeat.is_some() && skipped.exists(params![event.id, start.date().to_string()])? {
                continue;
            }
            let end = start + (event.end - event.start);
            found.push(Occurrence { event: event.clone(), start, end });
        }
    }
    // Longer events first, so that they get the first places in the calendar.
    found.sort_by_key(|o| (o.start, std::cmp::Reverse(o.end), o.event.id));
    Ok(found)
}

fn insert(conn: &Connection, e: &Event) -> rusqlite::Result<i64> {
    let id = (e.id != 0).then_some(e.id);
    conn.query_row(
        "INSERT INTO events (id, title, all_day, starts, ends, repeat, until, reminder, color, location, notes)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
         ON CONFLICT(id) DO UPDATE SET title = excluded.title, all_day = excluded.all_day, starts = excluded.starts,
           ends = excluded.ends, repeat = excluded.repeat, until = excluded.until, reminder = excluded.reminder,
           color = excluded.color, location = excluded.location, notes = excluded.notes
         RETURNING id",
        params![
            id,
            e.title,
            e.all_day,
            e.start.format(DATE_TIME).to_string(),
            e.end.format(DATE_TIME).to_string(),
            e.repeat.and_then(|r| REPEATS.iter().find(|(repeat, _)| *repeat == r)).map(|(_, name)| *name),
            e.until.map(|d| d.to_string()),
            e.reminder,
            e.color,
            e.location,
            e.notes,
        ],
        |r| r.get(0),
    )
}

fn skip(conn: &Connection, id: i64, day: NaiveDate) -> rusqlite::Result<()> {
    conn.execute("INSERT OR IGNORE INTO event_exceptions (event_id, day) VALUES (?1, ?2)", params![id, day.to_string()])?;
    Ok(())
}

/// Saves an event. With `only`, the occurrence of that day leaves its series and becomes this event.
fn save(conn: &mut Connection, mut event: Event, only: Option<NaiveDate>) -> Result<i64, Error> {
    if event.end < event.start {
        return Err(Error::EventEndsBeforeStart);
    }
    let tx = conn.transaction()?;
    if let Some(day) = only {
        skip(&tx, event.id, day)?;
        event = Event { id: 0, repeat: None, until: None, ..event };
    } else if event.id != 0 {
        // The days removed from a series move with it.
        let old: Option<String> =
            tx.query_row("SELECT starts FROM events WHERE id = ?1", [event.id], |r| r.get(0)).optional()?;
        let old = old.and_then(|s| NaiveDateTime::parse_from_str(&s, DATE_TIME).ok()).ok_or(Error::EventGone)?;
        let shift = (event.start.date() - old.date()).num_days();
        if shift != 0 {
            let days: Vec<String> = tx
                .prepare("SELECT day FROM event_exceptions WHERE event_id = ?1")?
                .query_map([event.id], |r| r.get(0))?
                .collect::<Result<_, _>>()?;
            tx.execute("DELETE FROM event_exceptions WHERE event_id = ?1", [event.id])?;
            for day in days.iter().filter_map(|d| d.parse::<NaiveDate>().ok()) {
                skip(&tx, event.id, day + TimeDelta::days(shift))?;
            }
        }
    }
    let id = insert(&tx, &event)?;
    tx.commit()?;
    Ok(id)
}

#[tauri::command(async)]
pub fn list_events(db: State<'_, Db>, from: NaiveDateTime, to: NaiveDateTime) -> Result<Vec<Occurrence>, Error> {
    Ok(occurrences(&db.0.lock().unwrap(), from, to)?)
}

#[tauri::command(async)]
pub fn save_event(db: State<'_, Db>, event: Event, only: Option<NaiveDate>) -> Result<i64, Error> {
    save(&mut db.0.lock().unwrap(), event, only)
}

/// Deletes an event, or with `only` just its occurrence of that day.
#[tauri::command(async)]
pub fn delete_event(db: State<'_, Db>, id: i64, only: Option<NaiveDate>) -> Result<(), Error> {
    let conn = db.0.lock().unwrap();
    match only {
        Some(day) => skip(&conn, id, day)?,
        None => {
            conn.execute("DELETE FROM events WHERE id = ?1", [id])?;
        }
    }
    Ok(())
}

/// Pending tasks, and the last ones that were done.
#[tauri::command(async)]
pub fn list_tasks(db: State<'_, Db>) -> Result<Vec<Task>, Error> {
    Ok(tasks(&db.0.lock().unwrap())?)
}

fn tasks(conn: &Connection) -> rusqlite::Result<Vec<Task>> {
    let mut query = conn.prepare_cached(
        "SELECT * FROM tasks WHERE done_at IS NULL
         UNION ALL SELECT * FROM (SELECT * FROM tasks WHERE done_at IS NOT NULL ORDER BY done_at DESC LIMIT 100)",
    )?;
    let mut list: Vec<Task> = query
        .query_map([], |r| {
            Ok(Task {
                id: r.get("id")?,
                title: r.get("title")?,
                due: date(r, "due")?,
                done: r.get::<_, Option<i64>>("done_at")?.is_some(),
                notes: r.get("notes")?,
            })
        })?
        .collect::<Result<_, _>>()?;
    // Stable, so that finished tasks stay with the latest first.
    list.sort_by_key(|t| if t.done { (true, None, 0) } else { (false, Some(t.due.unwrap_or(NaiveDate::MAX)), t.id) });
    Ok(list)
}

#[tauri::command(async)]
pub fn save_task(db: State<'_, Db>, task: Task) -> Result<i64, Error> {
    Ok(put_task(&db.0.lock().unwrap(), &task)?)
}

fn put_task(conn: &Connection, task: &Task) -> rusqlite::Result<i64> {
    conn.query_row(
        "INSERT INTO tasks (id, title, due, done_at, notes) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(id) DO UPDATE SET title = excluded.title, due = excluded.due, notes = excluded.notes,
           done_at = CASE WHEN excluded.done_at IS NULL THEN NULL ELSE coalesce(tasks.done_at, excluded.done_at) END
         RETURNING id",
        params![
            (task.id != 0).then_some(task.id),
            task.title,
            task.due.map(|d| d.to_string()),
            task.done.then(|| Local::now().timestamp_millis()),
            task.notes,
        ],
        |r| r.get(0),
    )
}

#[tauri::command(async)]
pub fn delete_task(db: State<'_, Db>, id: i64) -> Result<(), Error> {
    db.0.lock().unwrap().execute("DELETE FROM tasks WHERE id = ?1", [id])?;
    Ok(())
}

/// Occurrences whose reminder was due after `since` and until `now`, and that have not ended.
fn due(conn: &Connection, since: NaiveDateTime, now: NaiveDateTime) -> rusqlite::Result<Vec<Occurrence>> {
    let longest: Option<i64> = conn.query_row("SELECT max(reminder) FROM events", [], |r| r.get(0))?;
    let Some(longest) = longest else { return Ok(vec![]) };
    let horizon = now + TimeDelta::minutes(longest) + TimeDelta::seconds(1);
    let mut list = occurrences(conn, since, horizon)?;
    list.retain(|o| {
        o.event.reminder.is_some_and(|minutes| {
            let at = o.start - TimeDelta::minutes(minutes);
            at > since && at <= now && (o.end > now || o.start >= now)
        })
    });
    Ok(list)
}

const CHECKED: &str = "reminders_checked";

fn check_reminders(app: &AppHandle) -> Result<(), Error> {
    let db = app.state::<Db>();
    let now = Local::now().naive_local();
    // After the app was closed, it also tells about what is still going on.
    let last = db.get_setting(CHECKED)?.and_then(|s| NaiveDateTime::parse_from_str(&s, DATE_TIME).ok());
    let since = last.unwrap_or(now).clamp(now - TimeDelta::days(31), now);
    let found = due(&db.0.lock().unwrap(), since, now)?;
    db.set_setting(CHECKED, &now.format(DATE_TIME).to_string())?;
    for o in found {
        let when = if o.event.all_day {
            format!("{}, todo el día", o.start.format("%d/%m"))
        } else if o.start.date() == now.date() {
            o.start.format("Hoy, %H:%M").to_string()
        } else {
            o.start.format("%d/%m, %H:%M").to_string()
        };
        let body = if o.event.location.is_empty() { when.clone() } else { format!("{when} · {}", o.event.location) };
        // First in the window, because the system may be slow or have notifications turned off.
        let title = o.event.title.clone();
        app.emit("reminder", (when, o))?;
        let _ = app.notification().builder().title(title).body(body).show();
    }
    Ok(())
}

/// Checks the reminders in the background while the app is open.
pub fn start_reminders(app: AppHandle) {
    std::thread::spawn(move || {
        loop {
            // The page needs a moment to start listening.
            std::thread::sleep(Duration::from_secs(5));
            if let Err(e) = check_reminders(&app) {
                eprintln!("reminders: {e}");
            }
            std::thread::sleep(Duration::from_secs(10));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn conn() -> Connection {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        crate::db::migrate(&mut conn).unwrap();
        conn
    }
    fn at(text: &str) -> NaiveDateTime {
        NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M").unwrap()
    }
    fn meeting(start: &str, end: &str, repeat: Option<Repeat>) -> Event {
        Event {
            id: 0,
            title: "Reunión".into(),
            all_day: false,
            start: at(start),
            end: at(end),
            repeat,
            until: None,
            reminder: None,
            color: 0,
            location: String::new(),
            notes: String::new(),
        }
    }
    fn days(conn: &Connection, from: &str, to: &str) -> Vec<String> {
        let list = occurrences(conn, at(from), at(to)).unwrap();
        list.iter().map(|o| o.start.format("%m-%d").to_string()).collect()
    }

    #[test]
    fn single_events_show_while_they_last() {
        let mut c = conn();
        save(&mut c, meeting("2026-12-21 22:00", "2026-12-22 02:00", None), None).unwrap();
        assert_eq!(days(&c, "2026-12-22 00:00", "2026-12-23 00:00"), ["12-21"]);
        assert!(days(&c, "2026-12-22 02:00", "2026-12-23 00:00").is_empty());
        assert!(days(&c, "2026-12-20 00:00", "2026-12-21 22:00").is_empty());
    }

    #[test]
    fn repeats() {
        let starts = |start: &str, repeat, from: &str, to: &str| -> Vec<String> {
            let e = meeting(start, start, Some(repeat));
            e.starts(at(from), at(to)).iter().map(|d| d.format("%Y-%m-%d").to_string()).collect()
        };
        assert_eq!(
            starts("2020-01-06 09:00", Repeat::Weekly, "2026-12-14 00:00", "2026-12-28 00:00"),
            ["2026-12-14", "2026-12-21"]
        );
        // Friday to Tuesday.
        assert_eq!(
            starts("2026-12-01 09:00", Repeat::Weekdays, "2026-12-18 00:00", "2026-12-23 00:00"),
            ["2026-12-18", "2026-12-21", "2026-12-22"]
        );
        // Months without a 31st are skipped.
        assert_eq!(
            starts("2026-01-31 09:00", Repeat::Monthly, "2026-02-01 00:00", "2026-06-01 00:00"),
            ["2026-03-31", "2026-05-31"]
        );
        assert_eq!(starts("1960-03-05 00:00", Repeat::Yearly, "2026-03-01 00:00", "2026-04-01 00:00"), ["2026-03-05"]);
        assert_eq!(starts("2024-02-29 00:00", Repeat::Yearly, "2025-01-01 00:00", "2029-01-01 00:00"), ["2028-02-29"]);
        assert_eq!(starts("1990-01-01 08:00", Repeat::Daily, "2026-12-21 00:00", "2026-12-22 00:00"), ["2026-12-21"]);
        assert_eq!(starts("1990-01-15 08:00", Repeat::Monthly, "2026-12-01 00:00", "2027-01-01 00:00"), ["2026-12-15"]);
        assert!(starts("2026-12-21 09:00", Repeat::Daily, "2026-12-01 00:00", "2026-12-20 00:00").is_empty());
    }

    #[test]
    fn a_series_ends_and_loses_days() {
        let mut c = conn();
        let e = Event { until: "2026-12-05".parse().ok(), ..meeting("2026-12-01 09:00", "2026-12-01 10:00", Some(Repeat::Daily)) };
        let id = save(&mut c, e.clone(), None).unwrap();
        skip(&c, id, "2026-12-03".parse().unwrap()).unwrap();
        let month = ("2026-12-01 00:00", "2027-01-01 00:00");
        assert_eq!(days(&c, month.0, month.1), ["12-01", "12-02", "12-04", "12-05"]);

        // Only one day changes.
        let moved = Event { id, ..meeting("2026-12-20 09:00", "2026-12-20 10:00", Some(Repeat::Daily)) };
        save(&mut c, moved, "2026-12-02".parse().ok()).unwrap();
        assert_eq!(days(&c, month.0, month.1), ["12-01", "12-04", "12-05", "12-20"]);

        // The whole series moves one day, with the days it had lost.
        let later = Event {
            id,
            start: at("2026-12-02 09:00"),
            end: at("2026-12-02 10:00"),
            until: "2026-12-06".parse().ok(),
            ..e
        };
        save(&mut c, later, None).unwrap();
        assert_eq!(days(&c, month.0, month.1), ["12-02", "12-05", "12-06", "12-20"]);

        c.execute("DELETE FROM events WHERE id = ?1", [id]).unwrap();
        let left: i64 = c.query_row("SELECT count(*) FROM event_exceptions", [], |r| r.get(0)).unwrap();
        assert_eq!(left, 0);
    }

    #[test]
    fn rejects_an_end_before_the_start() {
        let e = meeting("2026-12-21 10:00", "2026-12-21 09:00", None);
        assert!(matches!(save(&mut conn(), e, None), Err(Error::EventEndsBeforeStart)));
    }

    #[test]
    fn reminders_are_due_once() {
        let mut c = conn();
        let e = Event { reminder: Some(10), ..meeting("2026-12-21 10:00", "2026-12-21 11:00", Some(Repeat::Weekly)) };
        save(&mut c, e, None).unwrap();
        let count = |since: &str, now: &str| due(&c, at(since), at(now)).unwrap().len();
        assert_eq!(count("2026-12-21 09:48", "2026-12-21 09:49"), 0);
        assert_eq!(count("2026-12-21 09:49", "2026-12-21 09:50"), 1);
        assert_eq!(count("2026-12-21 09:50", "2026-12-21 09:51"), 0);
        // The app was closed: still useful during the event, not after it.
        assert_eq!(count("2026-12-20 00:00", "2026-12-21 10:30"), 1);
        assert_eq!(count("2026-12-20 00:00", "2026-12-21 11:30"), 0);
        assert_eq!(count("2026-12-28 09:00", "2026-12-28 09:50"), 1);
    }

    #[test]
    fn tasks_by_date_then_done() {
        let c = conn();
        let task = |title: &str, due: Option<&str>| Task {
            id: 0,
            title: title.into(),
            due: due.map(|d| d.parse().unwrap()),
            done: false,
            notes: String::new(),
        };
        put_task(&c, &task("sin fecha", None)).unwrap();
        put_task(&c, &task("tarde", Some("2026-12-30"))).unwrap();
        let id = put_task(&c, &task("pronto", Some("2026-12-22"))).unwrap();
        let titles = |c: &Connection| tasks(c).unwrap().into_iter().map(|t| t.title).collect::<Vec<_>>();
        assert_eq!(titles(&c), ["pronto", "tarde", "sin fecha"]);
        put_task(&c, &Task { id, done: true, ..task("pronto", None) }).unwrap();
        assert_eq!(titles(&c), ["tarde", "sin fecha", "pronto"]);
    }
}
