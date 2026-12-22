//! PDF files. The interface shows and changes them; here they are only read and written.

use std::fs;

use serde::Serialize;
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

use crate::db::Db;
use crate::error::Error;
use crate::files::{RecentItem, existing_recent, library_dir, remember};
use crate::library::{self, ItemKind};

#[derive(Serialize)]
pub struct OpenPdf {
    item: RecentItem,
    /// Read before the content, so that a change in between shows up as a conflict.
    version: String,
}

/// The content is read after this with `read_file`.
#[tauri::command(async)]
pub fn pdf_open(db: State<'_, Db>, id: i64) -> Result<OpenPdf, Error> {
    let path = existing_recent(&db, id)?;
    let version = library::version(&path)?;
    Ok(OpenPdf { item: remember(&db, &path)?, version })
}

fn header<'a>(request: &'a Request<'_>, name: &str) -> Option<&'a str> {
    request.headers().get(name).and_then(|v| v.to_str().ok())
}
/// The file goes as bytes and not as JSON, which would be several times bigger.
fn content<'a>(request: &'a Request<'_>) -> Result<&'a [u8], Error> {
    match request.body() {
        InvokeBody::Raw(bytes) if bytes.starts_with(b"%PDF-") => Ok(bytes),
        _ => Err(Error::UnsupportedFile),
    }
}

/// Saves the file and returns its new version. Without a version it overwrites other changes.
#[tauri::command(async)]
pub fn pdf_write(db: State<'_, Db>, request: Request<'_>) -> Result<String, Error> {
    let id = header(&request, "id").and_then(|v| v.parse().ok()).ok_or(Error::Missing)?;
    let path = db.recent_path(id)?.ok_or(Error::Missing)?;
    if ItemKind::of(&path) != ItemKind::Pdf {
        return Err(Error::UnsupportedPath);
    }
    if header(&request, "version").is_some_and(|v| library::version(&path).ok().as_deref() != Some(v)) {
        return Err(Error::Conflict);
    }
    library::write_atomic(&path, content(&request)?)?;
    library::version(&path)
}

/// Creates a PDF in the library, numbering its name if it is taken. The name goes encoded as in a web address.
#[tauri::command(async)]
pub fn pdf_create(app: AppHandle, db: State<'_, Db>, request: Request<'_>) -> Result<RecentItem, Error> {
    let bytes = content(&request)?;
    let name = header(&request, "name").unwrap_or_default();
    let name = percent_encoding::percent_decode_str(name).decode_utf8_lossy();
    let path = library::create_unique_pdf(&library_dir(&app)?, &name)?;
    fs::write(&path, bytes)?;
    remember(&db, &path)
}

/// Opens a link of a PDF in the browser or the mail app. Other addresses could run something.
#[tauri::command(async)]
pub fn pdf_open_link(app: AppHandle, url: String) -> Result<(), Error> {
    if !["http://", "https://", "mailto:"].iter().any(|s| url.starts_with(s)) {
        return Err(Error::UnsupportedPath);
    }
    Ok(app.opener().open_url(url, None::<&str>)?)
}
