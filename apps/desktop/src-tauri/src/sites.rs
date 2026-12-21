//! Websites: a folder with HTML, CSS and images. The editor shows pages through the `nxsite` scheme.

use std::fs;
use std::path::{Path, PathBuf};

use percent_encoding::percent_decode_str;
use serde::{Deserialize, Serialize};
use tauri::http::{Request, Response, StatusCode, header};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;

use crate::db::Db;
use crate::error::Error;
use crate::files::{RecentItem, existing_recent, remember};
use crate::library;

pub const SCHEME: &str = "nxsite";
const MAX_FILES: usize = 300;

#[derive(Serialize)]
pub struct Site {
    /// Folder of the page inside the site, with `/` at the end, or empty.
    folder: String,
    /// Pages and style sheets, relative to the site.
    files: Vec<String>,
}

/// Folder of the site a page belongs to: the highest one near it with an index.html, or its own.
fn root_of(page: &Path) -> PathBuf {
    let own = page.parent().unwrap_or(page);
    let above = own.ancestors().take(4).filter(|dir| dir.join("index.html").is_file());
    above.last().unwrap_or(own).to_owned()
}

fn relative(root: &Path, path: &Path) -> String {
    let parts = path.strip_prefix(root).unwrap_or(path).components();
    parts.map(|c| c.as_os_str().to_string_lossy()).collect::<Vec<_>>().join("/")
}

fn list(root: &Path) -> Vec<String> {
    let mut found = Vec::new();
    let mut folders = vec![(root.to_owned(), 0)];
    while let Some((dir, depth)) = folders.pop() {
        for entry in fs::read_dir(&dir).into_iter().flatten().flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            let path = entry.path();
            // Links are not followed, so this cannot leave the folder.
            let Ok(kind) = entry.file_type() else { continue };
            if name.starts_with('.') || name == "node_modules" {
                continue;
            }
            if kind.is_dir() && depth < 3 {
                folders.push((path, depth + 1));
            } else if kind.is_file() && library::is_site_file(&path) {
                found.push(relative(root, &path));
            }
        }
        if found.len() >= MAX_FILES {
            break;
        }
    }
    // Style sheets last, and index.html first.
    found.sort_by_key(|f| (f.ends_with(".css"), f != "index.html", f.to_lowercase()));
    found.truncate(MAX_FILES);
    found
}

#[tauri::command(async)]
pub fn site_info(db: State<'_, Db>, id: i64) -> Result<Site, Error> {
    let page = existing_recent(&db, id)?;
    let root = root_of(&page);
    let mut folder = relative(&root, page.parent().unwrap_or(&root));
    if !folder.is_empty() {
        folder.push('/');
    }
    Ok(Site { folder, files: list(&root) })
}

/// Another file of the site that contains the page `id`.
#[tauri::command(async)]
pub fn site_open(db: State<'_, Db>, id: i64, path: String) -> Result<RecentItem, Error> {
    let file = library::resolve(&root_of(&existing_recent(&db, id)?), &path)?;
    if !file.is_file() || !library::is_site_file(&file) {
        return Err(Error::Missing);
    }
    remember(&db, &file)
}

/// The style sheets of the site one after another, which the AI needs to match its look.
#[tauri::command(async)]
pub fn site_styles(db: State<'_, Db>, id: i64) -> Result<String, Error> {
    let root = root_of(&existing_recent(&db, id)?);
    let sheets = list(&root).into_iter().filter(|f| f.ends_with(".css"));
    Ok(sheets.filter_map(|f| fs::read_to_string(root.join(f)).ok()).collect::<Vec<_>>().join("\n"))
}

fn text_file(page: &Path, path: &str) -> Result<PathBuf, Error> {
    let file = library::resolve(&root_of(page), path)?;
    if file.is_file() && library::is_site_file(&file) { Ok(file) } else { Err(Error::Missing) }
}

/// Another page or style sheet of the site, for changes that reach several files.
#[tauri::command(async)]
pub fn site_read(db: State<'_, Db>, id: i64, path: String) -> Result<String, Error> {
    Ok(fs::read_to_string(text_file(&existing_recent(&db, id)?, &path)?)?)
}

/// Replaces a page or style sheet, if it still has the text it was read with.
#[tauri::command(async)]
pub fn site_write(db: State<'_, Db>, id: i64, path: String, before: String, content: String) -> Result<(), Error> {
    replace(&text_file(&existing_recent(&db, id)?, &path)?, &before, &content)
}

fn replace(file: &Path, before: &str, content: &str) -> Result<(), Error> {
    if fs::read_to_string(file)? != before {
        return Err(Error::Conflict);
    }
    library::write_atomic(file, content.as_bytes())
}

/// Shows the folder of the site, ready to be dragged to a web host.
#[tauri::command(async)]
pub fn site_reveal(app: AppHandle, db: State<'_, Db>, id: i64) -> Result<(), Error> {
    Ok(app.opener().reveal_item_in_dir(root_of(&existing_recent(&db, id)?))?)
}

/// Services that publish a folder without installing anything.
#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Host {
    Netlify,
    Cloudflare,
}

/// Opens the page of a service in the browser. Only these addresses, never one that comes from a site.
#[tauri::command(async)]
pub fn site_open_host(app: AppHandle, host: Host) -> Result<(), Error> {
    let address = match host {
        Host::Netlify => "https://app.netlify.com/drop",
        Host::Cloudflare => "https://dash.cloudflare.com/?to=/:account/workers-and-pages",
    };
    Ok(app.opener().open_url(address, None::<&str>)?)
}

/// Copies fonts and example images into the site, without touching the ones that are there.
#[tauri::command(async)]
pub fn site_add_files(db: State<'_, Db>, id: i64, files: Vec<library::SiteFile>) -> Result<(), Error> {
    let root = root_of(&existing_recent(&db, id)?);
    for file in files {
        let (folder, name) = file.path.split_once('/').unwrap_or_default();
        if !["fuentes", "imagenes"].contains(&folder) || mime(Path::new(name)).is_none() || name.contains('/') {
            return Err(Error::OutsideWorkspace);
        }
        fs::create_dir_all(root.join(folder))?;
        let path = library::resolve(&root, &file.path)?;
        if !path.exists() {
            fs::write(path, file.content)?;
        }
    }
    Ok(())
}

/// Adds a page next to the page `id`.
#[tauri::command(async)]
pub fn site_add_page(db: State<'_, Db>, id: i64, name: String, content: String) -> Result<RecentItem, Error> {
    let page = existing_recent(&db, id)?;
    let path = library::create_page(page.parent().ok_or(Error::Missing)?, &name, &content)?;
    remember(&db, &path)
}

/// Copies an image into the site and returns its address relative to the page.
#[tauri::command(async)]
pub fn site_add_image(db: State<'_, Db>, id: i64, name: String, content: Vec<u8>) -> Result<String, Error> {
    let page = existing_recent(&db, id)?;
    let root = root_of(&page);
    let name = library::add_file(&root.join("imagenes"), &name, &content)?;
    let depth = page.parent().and_then(|p| p.strip_prefix(&root).ok()).map_or(0, |p| p.components().count());
    Ok(format!("{}imagenes/{name}", "../".repeat(depth)))
}

fn mime(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    // Pages and scripts are left out: they are never loaded from here.
    Some(match ext.as_str() {
        "css" => "text/css; charset=utf-8",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "mp3" => "audio/mpeg",
        _ => return None,
    })
}

/// `/<recent id>/<path inside the site>`
fn find(db: &Db, path: &str) -> Option<(Vec<u8>, &'static str)> {
    let path = percent_decode_str(path).decode_utf8().ok()?;
    let (id, inside) = path.trim_start_matches('/').split_once('/')?;
    let page = existing_recent(db, id.parse().ok()?).ok()?;
    if !library::is_site_file(&page) {
        return None;
    }
    let root = root_of(&page);
    let file = library::resolve(&root, inside).ok()?;
    let kind = mime(&file)?;
    // The file itself could be a link to somewhere else.
    if !file.canonicalize().ok()?.starts_with(root.canonicalize().ok()?) {
        return None;
    }
    Some((fs::read(file).ok()?, kind))
}

pub fn serve(app: &AppHandle, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    // Fonts need permission to load from another origin.
    let response = Response::builder().header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*");
    match find(&app.state::<Db>(), request.uri().path()) {
        Some((content, kind)) => response
            .header(header::CONTENT_TYPE, kind)
            .header(header::CACHE_CONTROL, "no-store")
            .body(content),
        None => response.status(StatusCode::NOT_FOUND).body(vec![]),
    }
    .expect("the headers are constants")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn site() -> (tempfile::TempDir, Db, PathBuf) {
        let tmp = tempfile::tempdir().unwrap();
        let index = library::create_item(tmp.path(), library::NewItemKind::Site, "Mi web & más").unwrap();
        let db = Db::open(&tmp.path().join("nexus.db")).unwrap();
        (tmp, db, index)
    }

    #[test]
    fn a_new_site_has_a_page_with_its_name() {
        let (_tmp, _db, index) = site();
        assert!(index.ends_with("Mi web & más/index.html"));
        assert!(fs::read_to_string(&index).unwrap().contains("<title>Mi web &amp; más</title>"));
        assert_eq!(list(&root_of(&index)), ["index.html", "estilos.css"]);
    }

    #[test]
    fn a_site_from_a_template_has_its_files() {
        let tmp = tempfile::tempdir().unwrap();
        let file = |path: &str| library::SiteFile { path: path.into(), content: b"x".to_vec() };
        let files = [file("index.html"), file("fuentes/lora.woff")];
        let index = library::create_site(tmp.path(), "Mi bar", &files).unwrap();
        assert!(index.ends_with("Mi bar/index.html") && index.is_file());
        assert!(tmp.path().join("Mi bar/fuentes/lora.woff").is_file());
        assert!(matches!(library::create_site(tmp.path(), "Mi bar", &files), Err(Error::AlreadyExists)));
        assert!(matches!(library::create_site(tmp.path(), "Otro", &[file("../x.html")]), Err(Error::OutsideWorkspace)));
        assert!(!tmp.path().join("Otro").exists());
    }

    #[test]
    fn a_file_changed_by_another_program_is_not_replaced() {
        let (_tmp, _db, index) = site();
        let css = text_file(&index, "estilos.css").unwrap();
        let before = fs::read_to_string(&css).unwrap();
        replace(&css, &before, "a{}").unwrap();
        assert!(matches!(replace(&css, &before, "b{}"), Err(Error::Conflict)));
        assert_eq!(fs::read_to_string(&css).unwrap(), "a{}");
        assert!(text_file(&index, "../estilos.css").is_err());
    }

    #[test]
    fn pages_in_folders_belong_to_the_site() {
        let (_tmp, _db, index) = site();
        let root = index.parent().unwrap();
        fs::create_dir_all(root.join("blog")).unwrap();
        let post = library::create_page(&root.join("blog"), "Primer post", "<p>").unwrap();
        assert!(post.ends_with("primer-post.html"));
        assert_eq!(root_of(&post), root);
        assert_eq!(list(root), ["index.html", "blog/primer-post.html", "estilos.css"]);
        assert!(matches!(library::create_page(&root.join("blog"), "Primer Post", ""), Err(Error::AlreadyExists)));
    }

    #[test]
    fn serves_only_files_of_the_site() {
        let (tmp, db, index) = site();
        let root = index.parent().unwrap();
        fs::write(tmp.path().join("secreto.png"), "x").unwrap();
        fs::create_dir(root.join("con espacio")).unwrap();
        fs::write(root.join("con espacio/ñ.png"), "png").unwrap();
        let id = db.touch_recent(&index, 1).unwrap().id;
        let get = |path: &str| find(&db, &format!("/{id}/{path}")).map(|(content, _)| content);
        assert!(get("estilos.css").is_some());
        assert_eq!(get("con%20espacio/%C3%B1.png").unwrap(), b"png");
        for bad in ["../secreto.png", "%2e%2e/secreto.png", "index.html", "nada.png", ""] {
            assert!(get(bad).is_none(), "{bad}");
        }
        assert!(find(&db, "/999/estilos.css").is_none());
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(tmp.path().join("secreto.png"), root.join("enlace.png")).unwrap();
            assert!(get("enlace.png").is_none());
        }
        // Other recent files do not open their folder.
        let other = tmp.path().join("nota.txt");
        fs::write(&other, "").unwrap();
        let other = db.touch_recent(&other, 2).unwrap().id;
        assert!(find(&db, &format!("/{other}/secreto.png")).is_none());
    }

    #[test]
    fn images_never_overwrite() {
        let tmp = tempfile::tempdir().unwrap();
        assert_eq!(library::add_file(tmp.path(), "Mi foto.PNG", b"1").unwrap(), "mi-foto.png");
        assert_eq!(library::add_file(tmp.path(), "Mi foto.PNG", b"2").unwrap(), "mi-foto-2.png");
        // The same image again reuses its file.
        assert_eq!(library::add_file(tmp.path(), "Mi foto.PNG", b"1").unwrap(), "mi-foto.png");
    }
}
