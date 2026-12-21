use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use rusqlite::backup::Backup;
use rusqlite::{Connection, OpenFlags, OptionalExtension, params};

use crate::error::Error;

/// Ordered schema migrations. Index + 1 == PRAGMA user_version after applying.
const MIGRATIONS: &[&str] = &[
    // v1: key/value settings (theme, last opened app, ...)
    "CREATE TABLE settings (
        key   TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
     ) STRICT;",
    // v2: files and folders created or opened from the app
    "CREATE TABLE recent_items (
        id      INTEGER PRIMARY KEY,
        path    TEXT NOT NULL UNIQUE,
        used_at INTEGER NOT NULL -- milliseconds since the Unix epoch
     ) STRICT;
     CREATE INDEX recent_items_used_at ON recent_items (used_at DESC);",
    // v3: folders the user added to Files, besides the library folder
    "CREATE TABLE workspaces (
        id   INTEGER PRIMARY KEY,
        path TEXT NOT NULL UNIQUE
     ) STRICT;",
    // v4: calendar. Dates and times are local ISO 8601 text without a time zone
    "CREATE TABLE events (
        id       INTEGER PRIMARY KEY,
        title    TEXT NOT NULL,
        all_day  INTEGER NOT NULL,
        starts   TEXT NOT NULL,
        ends     TEXT NOT NULL, -- not included
        repeat   TEXT CHECK (repeat IN ('daily', 'weekdays', 'weekly', 'monthly', 'yearly')),
        until    TEXT,
        reminder INTEGER, -- minutes before the start
        color    INTEGER NOT NULL,
        location TEXT NOT NULL,
        notes    TEXT NOT NULL
     ) STRICT;
     CREATE INDEX events_starts ON events (starts);
     CREATE TABLE event_exceptions ( -- days a repeated event does not happen
        event_id INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
        day      TEXT NOT NULL,
        PRIMARY KEY (event_id, day)
     ) STRICT, WITHOUT ROWID;
     CREATE TABLE tasks (
        id      INTEGER PRIMARY KEY,
        title   TEXT NOT NULL,
        due     TEXT,
        done_at INTEGER, -- milliseconds since the Unix epoch
        notes   TEXT NOT NULL
     ) STRICT;",
    // v5: proposals of the AI that the user accepted or discarded
    "CREATE TABLE ai_feedback (
        id          INTEGER PRIMARY KEY,
        instruction TEXT NOT NULL,
        result      TEXT NOT NULL, -- start of the text that the AI proposed
        liked       INTEGER NOT NULL,
        reason      TEXT NOT NULL
     ) STRICT;",
];

/// Older entries are dropped, so the list and its table stay small.
const MAX_RECENTS: u32 = 50;
/// All of them go with each request to the AI, so only the newest are kept.
const MAX_FEEDBACK: u32 = 20;

#[derive(Debug, PartialEq, serde::Serialize)]
pub struct Feedback {
    pub instruction: String,
    pub result: String,
    pub liked: bool,
    pub reason: String,
}

pub struct RecentRow {
    pub id: i64,
    pub path: PathBuf,
    pub used_at: i64,
}

pub struct Db(pub Mutex<Connection>);

impl Db {
    pub fn open(path: &Path) -> Result<Self, Error> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let mut conn = Connection::open(path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        migrate(&mut conn)?;
        Ok(Db(Mutex::new(conn)))
    }

    pub fn get_setting(&self, key: &str) -> Result<Option<String>, Error> {
        let conn = self.0.lock().unwrap();
        Ok(conn.query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| r.get(0)).optional()?)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), Error> {
        let conn = self.0.lock().unwrap();
        conn.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value,
               updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')",
            params![key, value],
        )?;
        Ok(())
    }

    pub fn delete_setting(&self, key: &str) -> Result<(), Error> {
        self.0.lock().unwrap().execute("DELETE FROM settings WHERE key = ?1", [key])?;
        Ok(())
    }

    pub fn add_feedback(&self, f: &Feedback) -> Result<(), Error> {
        let start = |text: &str| text.trim().chars().take(300).collect::<String>();
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction()?;
        tx.execute(
            "INSERT INTO ai_feedback (instruction, result, liked, reason) VALUES (?1, ?2, ?3, ?4)",
            params![start(&f.instruction), start(&f.result), f.liked, start(&f.reason)],
        )?;
        tx.execute(
            "DELETE FROM ai_feedback WHERE id NOT IN (SELECT id FROM ai_feedback ORDER BY id DESC LIMIT ?1)",
            [MAX_FEEDBACK],
        )?;
        Ok(tx.commit()?)
    }

    /// Newest first.
    pub fn feedback(&self) -> Result<Vec<Feedback>, Error> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn.prepare("SELECT instruction, result, liked, reason FROM ai_feedback ORDER BY id DESC")?;
        let rows = stmt.query_map([], |r| {
            Ok(Feedback { instruction: r.get(0)?, result: r.get(1)?, liked: r.get(2)?, reason: r.get(3)? })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn clear_feedback(&self) -> Result<(), Error> {
        self.0.lock().unwrap().execute("DELETE FROM ai_feedback", [])?;
        Ok(())
    }

    /// Writes a consistent copy of the whole database to `path`, replacing it.
    pub fn backup_to(&self, path: &Path) -> Result<(), Error> {
        let tmp = path.with_extension("tmp");
        let _ = std::fs::remove_file(&tmp);
        let target = tmp.to_str().ok_or(Error::UnsupportedPath)?;
        self.0.lock().unwrap().execute("VACUUM INTO ?1", [target])?;
        Ok(std::fs::rename(&tmp, path)?)
    }

    /// Replaces all data with the backup at `path`, after checking that it is a Nexus database.
    pub fn restore_from(&self, path: &Path) -> Result<(), Error> {
        let source = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let valid = || -> rusqlite::Result<bool> {
            let version: u32 = source.pragma_query_value(None, "user_version", |r| r.get(0))?;
            let check: String = source.query_row("PRAGMA quick_check", [], |r| r.get(0))?;
            Ok((1..=MIGRATIONS.len() as u32).contains(&version)
                && check == "ok"
                && source.table_exists(None, "settings")?)
        };
        if !valid().unwrap_or(false) {
            return Err(Error::InvalidBackup);
        }
        let mut conn = self.0.lock().unwrap();
        Backup::new(&source, &mut conn)?.run_to_completion(100, Duration::ZERO, None)?;
        migrate(&mut conn)?;
        Ok(())
    }

    /// Adds a folder and returns its id. Adding it twice returns the same id.
    pub fn add_workspace(&self, path: &Path) -> Result<i64, Error> {
        let text = path.to_str().ok_or(Error::UnsupportedPath)?;
        Ok(self.0.lock().unwrap().query_row(
            "INSERT INTO workspaces (path) VALUES (?1)
             ON CONFLICT(path) DO UPDATE SET path = excluded.path RETURNING id",
            [text],
            |r| r.get(0),
        )?)
    }

    pub fn workspaces(&self) -> Result<Vec<(i64, PathBuf)>, Error> {
        let conn = self.0.lock().unwrap();
        let mut stmt = conn.prepare("SELECT id, path FROM workspaces ORDER BY id")?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get::<_, String>(1)?.into())))?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    /// Forgets the folder. Its files are not touched.
    pub fn remove_workspace(&self, id: i64) -> Result<(), Error> {
        self.0.lock().unwrap().execute("DELETE FROM workspaces WHERE id = ?1", [id])?;
        Ok(())
    }

    /// Points recents at the new place after an item, or a folder that contains it, moved.
    pub fn move_recents(&self, from: &Path, to: &Path) -> Result<(), Error> {
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction()?;
        let rows: Vec<(i64, String)> = tx
            .prepare("SELECT id, path FROM recent_items")?
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<Result<_, _>>()?;
        for (id, path) in rows {
            let Ok(rest) = Path::new(&path).strip_prefix(from) else { continue };
            let new = if rest.as_os_str().is_empty() { to.to_owned() } else { to.join(rest) };
            let new = new.to_str().ok_or(Error::UnsupportedPath)?;
            tx.execute("DELETE FROM recent_items WHERE path = ?1 AND id <> ?2", params![new, id])?;
            tx.execute("UPDATE recent_items SET path = ?1 WHERE id = ?2", params![new, id])?;
        }
        Ok(tx.commit()?)
    }

    /// Puts `path` at the top of the recents.
    pub fn touch_recent(&self, path: &Path, now_ms: i64) -> Result<RecentRow, Error> {
        let text = path.to_str().ok_or(Error::UnsupportedPath)?;
        let mut conn = self.0.lock().unwrap();
        let tx = conn.transaction()?;
        let id = tx.query_row(
            "INSERT INTO recent_items (path, used_at) VALUES (?1, ?2)
             ON CONFLICT(path) DO UPDATE SET used_at = excluded.used_at
             RETURNING id",
            params![text, now_ms],
            |r| r.get(0),
        )?;
        tx.execute(
            "DELETE FROM recent_items WHERE id NOT IN
               (SELECT id FROM recent_items ORDER BY used_at DESC, id DESC LIMIT ?1)",
            [MAX_RECENTS],
        )?;
        tx.commit()?;
        Ok(RecentRow { id, path: path.to_owned(), used_at: now_ms })
    }

    pub fn recents(&self) -> Result<Vec<RecentRow>, Error> {
        let conn = self.0.lock().unwrap();
        let mut stmt =
            conn.prepare("SELECT id, path, used_at FROM recent_items ORDER BY used_at DESC, id DESC")?;
        let rows = stmt.query_map([], |r| {
            let path: String = r.get(1)?;
            Ok(RecentRow { id: r.get(0)?, path: path.into(), used_at: r.get(2)? })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn recent_path(&self, id: i64) -> Result<Option<PathBuf>, Error> {
        let conn = self.0.lock().unwrap();
        let path: Option<String> =
            conn.query_row("SELECT path FROM recent_items WHERE id = ?1", [id], |r| r.get(0)).optional()?;
        Ok(path.map(PathBuf::from))
    }

    /// Forgets the entry. The file itself is not touched.
    pub fn remove_recent(&self, id: i64) -> Result<(), Error> {
        self.0.lock().unwrap().execute("DELETE FROM recent_items WHERE id = ?1", [id])?;
        Ok(())
    }
}

pub fn migrate(conn: &mut Connection) -> Result<u32, Error> {
    let current: u32 = conn.pragma_query_value(None, "user_version", |r| r.get(0))?;
    let tx = conn.transaction()?;
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(current as usize) {
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", (i + 1) as u32)?;
    }
    tx.commit()?;
    Ok(MIGRATIONS.len() as u32)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_persist_across_reopen() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nested/nexus.db");
        {
            let db = Db::open(&path).unwrap();
            assert_eq!(db.get_setting("theme").unwrap(), None);
            db.set_setting("theme", "dark").unwrap();
            db.set_setting("theme", "light").unwrap();
        }
        let db = Db::open(&path).unwrap();
        assert_eq!(db.get_setting("theme").unwrap().as_deref(), Some("light"));
    }

    #[test]
    fn migrations_are_idempotent() {
        let mut conn = Connection::open_in_memory().unwrap();
        assert_eq!(migrate(&mut conn).unwrap(), MIGRATIONS.len() as u32);
        assert_eq!(migrate(&mut conn).unwrap(), MIGRATIONS.len() as u32);
        let v: u32 = conn.pragma_query_value(None, "user_version", |r| r.get(0)).unwrap();
        assert_eq!(v, MIGRATIONS.len() as u32);
    }

    #[test]
    fn upgrade_from_v1_keeps_settings() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nexus.db");
        let v1 = Connection::open(&path).unwrap();
        v1.execute_batch(MIGRATIONS[0]).unwrap();
        v1.execute_batch(
            "INSERT INTO settings (key, value) VALUES ('theme', 'dark'); PRAGMA user_version = 1;",
        )
        .unwrap();
        drop(v1);
        let db = Db::open(&path).unwrap();
        assert_eq!(db.get_setting("theme").unwrap().as_deref(), Some("dark"));
        assert!(db.recents().unwrap().is_empty());
    }

    #[test]
    fn recents_are_ordered_unique_and_capped() {
        let dir = tempfile::tempdir().unwrap();
        let db = Db::open(&dir.path().join("nexus.db")).unwrap();
        let a = db.touch_recent(Path::new("/a"), 1).unwrap();
        db.touch_recent(Path::new("/b"), 2).unwrap();
        assert_eq!(db.touch_recent(Path::new("/a"), 3).unwrap().id, a.id);
        let paths = |db: &Db| -> Vec<_> { db.recents().unwrap().into_iter().map(|r| r.path).collect() };
        assert_eq!(paths(&db), [PathBuf::from("/a"), PathBuf::from("/b")]);

        db.remove_recent(a.id).unwrap();
        assert_eq!(db.recent_path(a.id).unwrap(), None);
        assert_eq!(paths(&db), [PathBuf::from("/b")]);

        for i in 0..60 {
            db.touch_recent(Path::new(&format!("/{i}")), 10 + i).unwrap();
        }
        let all = paths(&db);
        assert_eq!(all.len(), MAX_RECENTS as usize);
        assert_eq!(all[0], PathBuf::from("/59"));
    }

    #[test]
    fn feedback_keeps_the_newest() {
        let dir = tempfile::tempdir().unwrap();
        let db = Db::open(&dir.path().join("nexus.db")).unwrap();
        for i in 0..25 {
            let (instruction, result) = (i.to_string(), "á".repeat(400));
            db.add_feedback(&Feedback { instruction, result, liked: i % 2 == 0, reason: String::new() }).unwrap();
        }
        let all = db.feedback().unwrap();
        assert_eq!(all.len(), MAX_FEEDBACK as usize);
        assert_eq!((all[0].instruction.as_str(), all[0].liked, all[0].result.chars().count()), ("24", true, 300));
        db.clear_feedback().unwrap();
        assert!(db.feedback().unwrap().is_empty());
    }

    #[test]
    fn backup_and_restore() {
        let dir = tempfile::tempdir().unwrap();
        let db = Db::open(&dir.path().join("nexus.db")).unwrap();
        let copy = dir.path().join("copia.db");
        db.set_setting("theme", "dark").unwrap();
        db.backup_to(&copy).unwrap();
        db.backup_to(&copy).unwrap();
        db.set_setting("theme", "light").unwrap();
        db.restore_from(&copy).unwrap();
        assert_eq!(db.get_setting("theme").unwrap().as_deref(), Some("dark"));

        let junk = dir.path().join("junk.db");
        std::fs::write(&junk, "no es una base de datos").unwrap();
        assert!(matches!(db.restore_from(&junk), Err(Error::InvalidBackup)));
        assert_eq!(db.get_setting("theme").unwrap().as_deref(), Some("dark"));
    }

    #[test]
    fn recents_follow_moves() {
        let dir = tempfile::tempdir().unwrap();
        let db = Db::open(&dir.path().join("nexus.db")).unwrap();
        for (i, p) in ["/a/x.txt", "/a", "/ab/y.txt", "/b/x.txt"].iter().enumerate() {
            db.touch_recent(Path::new(p), i as i64).unwrap();
        }
        db.move_recents(Path::new("/a"), Path::new("/b")).unwrap();
        let mut paths: Vec<_> = db.recents().unwrap().into_iter().map(|r| r.path).collect();
        paths.sort();
        assert_eq!(paths, ["/ab/y.txt", "/b", "/b/x.txt"].map(PathBuf::from));
    }

    #[test]
    fn workspaces_are_unique() {
        let dir = tempfile::tempdir().unwrap();
        let db = Db::open(&dir.path().join("nexus.db")).unwrap();
        let id = db.add_workspace(Path::new("/w")).unwrap();
        assert_eq!(db.add_workspace(Path::new("/w")).unwrap(), id);
        db.remove_workspace(id).unwrap();
        assert!(db.workspaces().unwrap().is_empty());
    }
}
