//! Commands for recents, folders and document contents.
//!
//! The webview names items by recent id or by folder id plus relative path, never by absolute
//! path, so it can only reach what the user created, picked or added.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

use crate::db::{Db, RecentRow};
use crate::error::Error;
use crate::library::{self, ItemKind, NewItemKind};

/// Id of the library folder. Added folders use their database id, which starts at 1.
const LIBRARY: i64 = 0;

/// Watches the folder that Files is showing.
#[derive(Default)]
pub struct FolderWatcher(Mutex<Option<RecommendedWatcher>>);

#[derive(Deserialize)]
pub struct Location {
    workspace: i64,
    /// Relative to the workspace, with `/` separators. Empty for the workspace itself.
    path: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentItem {
    id: i64,
    name: String,
    location: String,
    kind: ItemKind,
    native: bool,
    used_at: i64,
    exists: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    name: String,
    kind: ItemKind,
    native: bool,
    size: u64,
    modified_at: i64,
}

#[derive(Serialize)]
pub struct Workspace {
    id: i64,
    name: String,
    path: String,
    exists: bool,
}

#[derive(Serialize)]
pub struct Document {
    item: RecentItem,
    content: String,
    version: String,
}

fn name_of(path: &Path) -> String {
    path.file_name().unwrap_or(path.as_os_str()).to_string_lossy().into_owned()
}

impl From<RecentRow> for RecentItem {
    fn from(row: RecentRow) -> Self {
        Self {
            id: row.id,
            name: name_of(&row.path),
            location: row.path.parent().map(|p| p.display().to_string()).unwrap_or_default(),
            kind: ItemKind::of(&row.path),
            native: library::is_native(&row.path),
            used_at: row.used_at,
            exists: row.path.exists(),
        }
    }
}

fn millis(time: SystemTime) -> i64 {
    time.duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64)
}

pub fn library_dir(app: &AppHandle) -> Result<PathBuf, Error> {
    // Linux systems without xdg-user-dirs have no documents folder.
    let documents = app.path().document_dir().or_else(|_| app.path().home_dir())?;
    let dir = documents.join("Nexus Office");
    fs::create_dir_all(&dir)?;
    Ok(dir)
}

fn resolve(app: &AppHandle, db: &Db, at: &Location) -> Result<PathBuf, Error> {
    let root = match at.workspace {
        LIBRARY => library_dir(app)?,
        id => db.workspaces()?.into_iter().find(|w| w.0 == id).ok_or(Error::Missing)?.1,
    };
    library::resolve(&root, &at.path)
}

/// Same as `resolve`, but refuses the workspace itself, which must not be renamed or deleted.
fn resolve_item(app: &AppHandle, db: &Db, at: &Location) -> Result<PathBuf, Error> {
    if at.path.is_empty() {
        return Err(Error::OutsideWorkspace);
    }
    resolve(app, db, at)
}

pub fn existing_recent(db: &Db, id: i64) -> Result<PathBuf, Error> {
    db.recent_path(id)?.filter(|p| p.exists()).ok_or(Error::Missing)
}

pub fn remember(db: &Db, path: &Path) -> Result<RecentItem, Error> {
    Ok(db.touch_recent(path, millis(SystemTime::now()))?.into())
}

fn open_path(app: &AppHandle, path: &Path) -> Result<(), Error> {
    Ok(app.opener().open_path(path.to_string_lossy(), None::<&str>)?)
}

// `async` runs these off the main thread: disk access must not freeze the window.

#[tauri::command(async)]
pub fn create_item(
    app: AppHandle,
    db: State<'_, Db>,
    at: Location,
    kind: NewItemKind,
    name: String,
) -> Result<RecentItem, Error> {
    let path = library::create_item(&resolve(&app, &db, &at)?, kind, &name)?;
    remember(&db, &path)
}

/// Creates a site from a template.
#[tauri::command(async)]
pub fn create_site(
    app: AppHandle,
    db: State<'_, Db>,
    at: Location,
    name: String,
    files: Vec<library::SiteFile>,
) -> Result<RecentItem, Error> {
    let path = library::create_site(&resolve(&app, &db, &at)?, &name, &files)?;
    remember(&db, &path)
}

/// Creates a document in the library for an imported file, numbering its name if it is taken.
#[tauri::command(async)]
pub fn create_copy(app: AppHandle, db: State<'_, Db>, kind: NewItemKind, name: String) -> Result<RecentItem, Error> {
    remember(&db, &library::create_unique(&library_dir(&app)?, kind, &name)?)
}

/// Lets the user pick any file. Returns nothing if they cancel.
#[tauri::command(async)]
pub fn pick_file(
    app: AppHandle,
    db: State<'_, Db>,
    window: WebviewWindow,
) -> Result<Option<RecentItem>, Error> {
    let picked = app.dialog().file().set_parent(&window).blocking_pick_file();
    picked.and_then(|p| p.into_path().ok()).map(|p| remember(&db, &p)).transpose()
}

#[tauri::command(async)]
pub fn list_recents(db: State<'_, Db>) -> Result<Vec<RecentItem>, Error> {
    Ok(db.recents()?.into_iter().map(Into::into).collect())
}

/// Opens a recent in the system's default app.
#[tauri::command(async)]
pub fn open_recent(app: AppHandle, db: State<'_, Db>, id: i64) -> Result<(), Error> {
    let path = existing_recent(&db, id)?;
    open_path(&app, &path)?;
    remember(&db, &path).map(drop)
}

#[tauri::command(async)]
pub fn reveal_recent(app: AppHandle, db: State<'_, Db>, id: i64) -> Result<(), Error> {
    Ok(app.opener().reveal_item_in_dir(existing_recent(&db, id)?)?)
}

#[tauri::command(async)]
pub fn remove_recent(db: State<'_, Db>, id: i64) -> Result<(), Error> {
    db.remove_recent(id)
}

#[tauri::command(async)]
pub fn list_workspaces(app: AppHandle, db: State<'_, Db>) -> Result<Vec<Workspace>, Error> {
    let mut all = vec![(LIBRARY, library_dir(&app)?)];
    all.extend(db.workspaces()?);
    Ok(all
        .into_iter()
        .map(|(id, path)| Workspace {
            id,
            name: name_of(&path),
            path: path.display().to_string(),
            exists: path.is_dir(),
        })
        .collect())
}

#[tauri::command(async)]
pub fn pick_workspace(
    app: AppHandle,
    db: State<'_, Db>,
    window: WebviewWindow,
) -> Result<Option<i64>, Error> {
    let picked = app.dialog().file().set_parent(&window).blocking_pick_folder();
    let Some(path) = picked.and_then(|p| p.into_path().ok()) else { return Ok(None) };
    if path == library_dir(&app)? {
        return Ok(Some(LIBRARY));
    }
    db.add_workspace(&path).map(Some)
}

#[tauri::command(async)]
pub fn remove_workspace(db: State<'_, Db>, id: i64) -> Result<(), Error> {
    db.remove_workspace(id)
}

fn watch_folder(app: AppHandle, dir: &Path) -> notify::Result<RecommendedWatcher> {
    let mut watcher = notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
        if event.is_ok_and(|e| !e.kind.is_access()) {
            let _ = app.emit("folder-changed", ());
        }
    })?;
    watcher.watch(dir, RecursiveMode::NonRecursive)?;
    Ok(watcher)
}

/// Lists a folder. With `watch`, also emits `folder-changed` when anything in it changes, until
/// the next call with `watch`.
#[tauri::command(async)]
pub fn list_folder(
    app: AppHandle,
    db: State<'_, Db>,
    watcher: State<'_, FolderWatcher>,
    at: Location,
    watch: bool,
) -> Result<Vec<Entry>, Error> {
    let dir = resolve(&app, &db, &at)?;
    if watch {
        // Without a watcher the list still works, it only stops updating by itself.
        *watcher.0.lock().unwrap() = watch_folder(app, &dir).ok();
    }

    let mut entries = Vec::new();
    for entry in fs::read_dir(&dir)? {
        let path = entry?.path();
        let name = name_of(&path);
        // Skip files that vanish while listing.
        let Ok(meta) = fs::metadata(&path) else { continue };
        if name.starts_with('.') {
            continue;
        }
        entries.push(Entry {
            name,
            kind: ItemKind::of(&path),
            native: library::is_native(&path),
            size: meta.len(),
            modified_at: meta.modified().map_or(0, millis),
        });
    }
    Ok(entries)
}

/// Adds an item to recents, which gives the id needed to open it.
#[tauri::command(async)]
pub fn remember_item(app: AppHandle, db: State<'_, Db>, at: Location) -> Result<RecentItem, Error> {
    let path = resolve_item(&app, &db, &at)?;
    if !path.exists() {
        return Err(Error::Missing);
    }
    remember(&db, &path)
}

#[tauri::command(async)]
pub fn rename_item(app: AppHandle, db: State<'_, Db>, at: Location, name: String) -> Result<(), Error> {
    let from = resolve_item(&app, &db, &at)?;
    db.move_recents(&from, &library::rename(&from, &name)?)
}

#[tauri::command(async)]
pub fn rename_recent(db: State<'_, Db>, id: i64, name: String) -> Result<RecentItem, Error> {
    let from = existing_recent(&db, id)?;
    let to = library::rename(&from, &name)?;
    db.move_recents(&from, &to)?;
    remember(&db, &to)
}

/// Reads any recent as bytes, to import it.
#[tauri::command(async)]
pub fn read_file(db: State<'_, Db>, id: i64) -> Result<tauri::ipc::Response, Error> {
    Ok(tauri::ipc::Response::new(fs::read(existing_recent(&db, id)?)?))
}

#[tauri::command(async)]
pub fn move_item(app: AppHandle, db: State<'_, Db>, at: Location, to: Location) -> Result<(), Error> {
    let from = resolve_item(&app, &db, &at)?;
    db.move_recents(&from, &library::move_into(&from, &resolve(&app, &db, &to)?)?)
}

#[tauri::command(async)]
pub fn trash_item(app: AppHandle, db: State<'_, Db>, at: Location) -> Result<(), Error> {
    Ok(trash::delete(resolve_item(&app, &db, &at)?)?)
}

#[tauri::command(async)]
pub fn read_document(db: State<'_, Db>, id: i64) -> Result<Document, Error> {
    let path = existing_recent(&db, id)?;
    // The version is read first: a change in between shows up as a conflict, not a lost edit.
    let version = library::version(&path)?;
    let content = fs::read_to_string(&path)?;
    Ok(Document { item: remember(&db, &path)?, content, version })
}

/// Saves a document and returns its new version. Without `version` it overwrites other changes.
#[tauri::command(async)]
pub fn write_document(
    db: State<'_, Db>,
    id: i64,
    content: String,
    version: Option<String>,
) -> Result<String, Error> {
    let path = db.recent_path(id)?.ok_or(Error::Missing)?;
    if !library::is_native(&path) || ItemKind::of(&path) == ItemKind::Pdf {
        return Err(Error::UnsupportedPath);
    }
    if version.is_some_and(|v| library::version(&path).ok() != Some(v)) {
        return Err(Error::Conflict);
    }
    library::write_atomic(&path, content.as_bytes())?;
    library::version(&path)
}

/// Asks where to save an exported file and writes it. Returns nothing if the user cancels.
#[tauri::command(async)]
pub fn export_file(
    app: AppHandle,
    db: State<'_, Db>,
    window: WebviewWindow,
    name: String,
    content: Vec<u8>,
) -> Result<Option<RecentItem>, Error> {
    let extension = Path::new(&name).extension().and_then(|e| e.to_str()).unwrap_or_default().to_owned();
    let mut dialog = app.dialog().file().set_parent(&window).set_file_name(&name);
    dialog = dialog.set_directory(library_dir(&app)?).add_filter(extension.to_uppercase(), &[&extension]);
    let Some(path) = dialog.blocking_save_file().and_then(|p| p.into_path().ok()) else {
        return Ok(None);
    };
    library::write_atomic(&path, &content)?;
    remember(&db, &path).map(Some)
}

#[tauri::command(async)]
pub fn backup_database(app: AppHandle, db: State<'_, Db>, window: WebviewWindow) -> Result<bool, Error> {
    let dialog = app.dialog().file().set_parent(&window).set_file_name("nexus-office-copia.db");
    let Some(path) = dialog.blocking_save_file().and_then(|p| p.into_path().ok()) else {
        return Ok(false);
    };
    db.backup_to(&path)?;
    Ok(true)
}

/// Replaces the app data with a backup. The replaced data is kept next to the database.
#[tauri::command(async)]
pub fn restore_database(app: AppHandle, db: State<'_, Db>, window: WebviewWindow) -> Result<bool, Error> {
    let Some(path) =
        app.dialog().file().set_parent(&window).blocking_pick_file().and_then(|p| p.into_path().ok())
    else {
        return Ok(false);
    };
    db.backup_to(&app.path().app_data_dir()?.join("antes-de-restaurar.db"))?;
    db.restore_from(&path)?;
    Ok(true)
}
