use std::path::{Path, PathBuf};
use std::sync::Mutex;

use rusqlite::{Connection, OptionalExtension, params};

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
];

/// Older entries are dropped, so the list and its table stay small.
const MAX_RECENTS: u32 = 50;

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
        Ok(conn
            .query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| r.get(0))
            .optional()?)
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
        let mut stmt = conn
            .prepare("SELECT id, path, used_at FROM recent_items ORDER BY used_at DESC, id DESC")?;
        let rows = stmt.query_map([], |r| {
            let path: String = r.get(1)?;
            Ok(RecentRow { id: r.get(0)?, path: path.into(), used_at: r.get(2)? })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn recent_path(&self, id: i64) -> Result<Option<PathBuf>, Error> {
        let conn = self.0.lock().unwrap();
        let path: Option<String> = conn
            .query_row("SELECT path FROM recent_items WHERE id = ?1", [id], |r| r.get(0))
            .optional()?;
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
        assert_eq!(migrate(&mut conn).unwrap(), 2);
        assert_eq!(migrate(&mut conn).unwrap(), 2);
        let v: u32 = conn.pragma_query_value(None, "user_version", |r| r.get(0)).unwrap();
        assert_eq!(v, MIGRATIONS.len() as u32);
    }

    #[test]
    fn upgrade_from_v1_keeps_settings() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nexus.db");
        let v1 = Connection::open(&path).unwrap();
        v1.execute_batch(MIGRATIONS[0]).unwrap();
        v1.execute_batch("INSERT INTO settings (key, value) VALUES ('theme', 'dark'); PRAGMA user_version = 1;")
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
}
