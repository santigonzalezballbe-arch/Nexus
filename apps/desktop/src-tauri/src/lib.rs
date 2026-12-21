mod db;
mod error;
mod library;

use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use db::{Db, RecentRow};
use error::Error;
use library::{ItemKind, NewItemKind};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Theme {
    System,
    Light,
    Dark,
}

impl Theme {
    fn as_str(self) -> &'static str {
        match self {
            Self::System => "system",
            Self::Light => "light",
            Self::Dark => "dark",
        }
    }

    fn load(db: &Db) -> Result<Self, Error> {
        Ok(match db.get_setting("theme")?.as_deref() {
            Some("light") => Self::Light,
            Some("dark") => Self::Dark,
            _ => Self::System,
        })
    }

    /// Theme for the native title bar and dialogs. None follows the OS.
    fn native(self) -> Option<tauri::Theme> {
        match self {
            Self::System => None,
            Self::Light => Some(tauri::Theme::Light),
            Self::Dark => Some(tauri::Theme::Dark),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RecentItem {
    id: i64,
    name: String,
    location: String,
    kind: ItemKind,
    used_at: i64,
    exists: bool,
}

impl From<RecentRow> for RecentItem {
    fn from(row: RecentRow) -> Self {
        let text = |p: Option<&Path>| p.map(|p| p.display().to_string()).unwrap_or_default();
        Self {
            id: row.id,
            name: text(row.path.file_name().map(Path::new)),
            location: text(row.path.parent()),
            kind: ItemKind::of(&row.path),
            used_at: row.used_at,
            exists: row.path.exists(),
        }
    }
}

fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64)
}

fn library_dir(app: &AppHandle) -> Result<PathBuf, Error> {
    // Linux systems without xdg-user-dirs have no documents folder.
    let documents = app.path().document_dir().or_else(|_| app.path().home_dir())?;
    Ok(documents.join("Nexus Office"))
}

fn existing_recent(db: &Db, id: i64) -> Result<PathBuf, Error> {
    db.recent_path(id)?.filter(|p| p.exists()).ok_or(Error::Missing)
}

fn open_and_remember(app: &AppHandle, db: &Db, path: &Path) -> Result<(), Error> {
    app.opener().open_path(path.to_string_lossy(), None::<&str>)?;
    db.touch_recent(path, now_ms())?;
    Ok(())
}

// Commands take recents by id, never by path, so the webview cannot open arbitrary files.
// `async` runs them off the main thread: disk access must not freeze the window.

#[tauri::command(async)]
fn get_theme(db: State<'_, Db>) -> Result<Theme, Error> {
    Theme::load(&db)
}

#[tauri::command(async)]
fn set_theme(db: State<'_, Db>, window: WebviewWindow, theme: Theme) -> Result<(), Error> {
    db.set_setting("theme", theme.as_str())?;
    window.set_theme(theme.native())?;
    Ok(())
}

#[tauri::command(async)]
fn create_item(app: AppHandle, db: State<'_, Db>, kind: NewItemKind, name: String) -> Result<RecentItem, Error> {
    let path = library::create_item(&library_dir(&app)?, kind, &name)?;
    Ok(db.touch_recent(&path, now_ms())?.into())
}

#[tauri::command(async)]
fn pick_and_open_file(app: AppHandle, db: State<'_, Db>, window: WebviewWindow) -> Result<bool, Error> {
    let picked = app.dialog().file().set_parent(&window).blocking_pick_file();
    let Some(path) = picked.and_then(|p| p.into_path().ok()) else {
        return Ok(false);
    };
    open_and_remember(&app, &db, &path)?;
    Ok(true)
}

#[tauri::command(async)]
fn list_recents(db: State<'_, Db>) -> Result<Vec<RecentItem>, Error> {
    Ok(db.recents()?.into_iter().map(Into::into).collect())
}

#[tauri::command(async)]
fn open_recent(app: AppHandle, db: State<'_, Db>, id: i64) -> Result<(), Error> {
    open_and_remember(&app, &db, &existing_recent(&db, id)?)
}

#[tauri::command(async)]
fn reveal_recent(app: AppHandle, db: State<'_, Db>, id: i64) -> Result<(), Error> {
    Ok(app.opener().reveal_item_in_dir(existing_recent(&db, id)?)?)
}

#[tauri::command(async)]
fn remove_recent(db: State<'_, Db>, id: i64) -> Result<(), Error> {
    db.remove_recent(id)
}

#[tauri::command(async)]
fn get_library_dir(app: AppHandle) -> Result<PathBuf, Error> {
    library_dir(&app)
}

#[tauri::command(async)]
fn open_library_dir(app: AppHandle) -> Result<(), Error> {
    let dir = library_dir(&app)?;
    std::fs::create_dir_all(&dir)?;
    Ok(app.opener().open_path(dir.to_string_lossy(), None::<&str>)?)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let db = Db::open(&app.path().app_data_dir()?.join("nexus.db"))?;
            let theme = Theme::load(&db)?;
            app.manage(db);
            // Created here instead of by Tauri, so the page knows the theme before it paints.
            WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .theme(theme.native())
                .initialization_script(format!("window.__NEXUS_THEME__ = \"{}\";", theme.as_str()))
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_theme,
            set_theme,
            create_item,
            pick_and_open_file,
            list_recents,
            open_recent,
            reveal_recent,
            remove_recent,
            get_library_dir,
            open_library_dir,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
