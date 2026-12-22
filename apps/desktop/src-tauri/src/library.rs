//! Creates files and folders in the user's library folder and describes items on disk.

use std::fs::{self, File};
use std::io::{ErrorKind, Write};
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::{Deserialize, Serialize};

use crate::error::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ItemKind {
    Document,
    Sheet,
    Slides,
    Diagram,
    Pdf,
    Site,
    Folder,
    Other,
}

impl ItemKind {
    pub fn of(path: &Path) -> Self {
        if path.is_dir() {
            return Self::Folder;
        }
        let ext = path.extension().and_then(|e| e.to_str()).unwrap_or_default();
        match ext.to_ascii_lowercase().as_str() {
            "nxdoc" | "txt" | "md" | "rtf" | "doc" | "docx" | "odt" => Self::Document,
            "pdf" => Self::Pdf,
            "nxsheet" | "csv" | "tsv" | "xls" | "xlsx" | "ods" => Self::Sheet,
            "nxslides" | "ppt" | "pptx" | "odp" => Self::Slides,
            "nxdiagram" => Self::Diagram,
            "html" | "htm" | "css" => Self::Site,
            _ => Self::Other,
        }
    }
}

/// Whether the app edits this file itself. Everything else opens in the system's default app.
pub fn is_native(path: &Path) -> bool {
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or_default();
    ["nxdoc", "nxsheet", "nxslides", "nxdiagram"].contains(&ext) || ext.eq_ignore_ascii_case("pdf") || is_site_file(path)
}

/// Web pages and style sheets, which Nexus Sites edits.
pub fn is_site_file(path: &Path) -> bool {
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or_default();
    ["html", "htm", "css"].iter().any(|e| ext.eq_ignore_ascii_case(e))
}

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum NewItemKind {
    Document,
    Sheet,
    Slides,
    Diagram,
    /// A folder with a first page and its style sheet.
    Site,
    Folder,
}

/// Creates an empty item in `dir` and returns its path, or that of the first page of a site.
/// Never overwrites an existing one.
pub fn create_item(dir: &Path, kind: NewItemKind, name: &str) -> Result<PathBuf, Error> {
    let name = valid_name(name)?;
    let path = dir.join(match kind {
        NewItemKind::Document => with_extension(name, ".nxdoc"),
        NewItemKind::Sheet => with_extension(name, ".nxsheet"),
        NewItemKind::Slides => with_extension(name, ".nxslides"),
        NewItemKind::Diagram => with_extension(name, ".nxdiagram"),
        NewItemKind::Folder | NewItemKind::Site => name.to_owned(),
    });
    fs::create_dir_all(dir)?;
    match kind {
        NewItemKind::Folder | NewItemKind::Site => fs::create_dir(&path),
        _ => File::create_new(&path).map(drop),
    }
    .map_err(|e| match e.kind() {
        ErrorKind::AlreadyExists => Error::AlreadyExists,
        _ => e.into(),
    })?;
    if let NewItemKind::Site = kind {
        let title = name.replace('&', "&amp;").replace('<', "&lt;");
        fs::write(path.join("estilos.css"), include_str!("../templates/site/estilos.css"))?;
        let index = path.join("index.html");
        fs::write(&index, include_str!("../templates/site/index.html").replace("{{title}}", &title))?;
        return Ok(index);
    }
    Ok(path)
}

#[derive(Deserialize)]
pub struct SiteFile {
    /// Relative to the site, with `/`.
    pub path: String,
    pub content: Vec<u8>,
}

/// Creates a site with some files, and returns the path of its first page.
pub fn create_site(dir: &Path, name: &str, files: &[SiteFile]) -> Result<PathBuf, Error> {
    let inside = |f: &SiteFile| Path::new(&f.path).components().all(|c| matches!(c, Component::Normal(_)));
    if !files.iter().all(inside) {
        return Err(Error::OutsideWorkspace);
    }
    let root = create_item(dir, NewItemKind::Folder, name)?;
    for file in files {
        let path = root.join(&file.path);
        fs::create_dir_all(path.parent().unwrap_or(&root))?;
        fs::write(path, &file.content)?;
    }
    Ok(root.join("index.html"))
}

/// Turns a name into one that works in web addresses: "Mi página" becomes "mi-pagina".
fn slug(name: &str) -> String {
    let name = name.to_lowercase();
    let plain = name.chars().map(|c| match c {
        'á' | 'à' | 'ä' | 'â' => 'a',
        'é' | 'è' | 'ë' | 'ê' => 'e',
        'í' | 'ì' | 'ï' | 'î' => 'i',
        'ó' | 'ò' | 'ö' | 'ô' => 'o',
        'ú' | 'ù' | 'ü' | 'û' => 'u',
        'ñ' => 'n',
        'ç' => 'c',
        c if c.is_ascii_alphanumeric() => c,
        _ => '-',
    });
    let plain: String = plain.collect();
    let words: Vec<_> = plain.split('-').filter(|w| !w.is_empty()).collect();
    if words.is_empty() { "archivo".into() } else { words.join("-") }
}

/// Creates a web page. Never overwrites an existing one.
pub fn create_page(dir: &Path, name: &str, content: &str) -> Result<PathBuf, Error> {
    let name = name.trim();
    let path = dir.join(format!("{}.html", slug(name.strip_suffix(".html").unwrap_or(name))));
    match File::create_new(&path) {
        Ok(mut file) => file.write_all(content.as_bytes())?,
        Err(e) if e.kind() == ErrorKind::AlreadyExists => return Err(Error::AlreadyExists),
        Err(e) => return Err(e.into()),
    }
    Ok(path)
}

/// Saves a file in `dir` with a name for the web, numbered if it is taken. Returns the name.
pub fn add_file(dir: &Path, name: &str, content: &[u8]) -> Result<String, Error> {
    let (stem, ext) = name.rsplit_once('.').unwrap_or((name, "png"));
    let (stem, ext) = (slug(stem), slug(ext));
    fs::create_dir_all(dir)?;
    for n in 1..1000 {
        let name = if n == 1 { format!("{stem}.{ext}") } else { format!("{stem}-{n}.{ext}") };
        let path = dir.join(&name);
        match File::create_new(&path) {
            Ok(mut file) => {
                file.write_all(content)?;
                return Ok(name);
            }
            Err(e) if e.kind() == ErrorKind::AlreadyExists => {
                if fs::read(&path).is_ok_and(|same| same == content) {
                    return Ok(name);
                }
            }
            Err(e) => return Err(e.into()),
        }
    }
    Err(Error::AlreadyExists)
}

/// Like `create_item`, but adds a number to the name if it is taken.
pub fn create_unique(dir: &Path, kind: NewItemKind, name: &str) -> Result<PathBuf, Error> {
    let numbered = (2..1000).map(|n| format!("{name} {n}"));
    for candidate in std::iter::once(name.to_owned()).chain(numbered) {
        match create_item(dir, kind, &candidate) {
            Err(Error::AlreadyExists) => {}
            result => return result,
        }
    }
    Err(Error::AlreadyExists)
}

/// Creates an empty file for a PDF, numbering its name if it is taken.
pub fn create_unique_pdf(dir: &Path, name: &str) -> Result<PathBuf, Error> {
    let name = valid_name(name)?;
    let name = name.strip_suffix(".pdf").unwrap_or(name);
    for n in 1..1000 {
        let path = dir.join(if n == 1 { format!("{name}.pdf") } else { format!("{name} {n}.pdf") });
        match File::create_new(&path) {
            Ok(_) => return Ok(path),
            Err(e) if e.kind() == ErrorKind::AlreadyExists => {}
            Err(e) => return Err(e.into()),
        }
    }
    Err(Error::AlreadyExists)
}

fn with_extension(name: &str, ext: &str) -> String {
    if name.to_lowercase().ends_with(ext) { name.to_owned() } else { format!("{name}{ext}") }
}

/// Accepts only names that work on Windows, macOS and Linux, so a library can move between them.
fn valid_name(name: &str) -> Result<&str, Error> {
    const RESERVED: &[&str] = &["CON", "PRN", "AUX", "NUL"];
    let name = name.trim();
    let stem = name.split('.').next().unwrap_or_default().trim_end().to_ascii_uppercase();
    let is_port =
        |prefix| stem.strip_prefix(prefix).is_some_and(|n| n.len() == 1 && n.as_bytes()[0].is_ascii_digit());
    if name.is_empty() || name.starts_with('.') || name.ends_with('.') {
        return Err(Error::InvalidName("no puede estar vacío ni empezar o acabar en punto"));
    }
    if name.contains(|c: char| c.is_control() || r#"/\:*?"<>|"#.contains(c)) {
        return Err(Error::InvalidName(r#"no puede contener / \ : * ? " < > |"#));
    }
    if name.len() > 200 {
        return Err(Error::InvalidName("es demasiado largo"));
    }
    if RESERVED.contains(&stem.as_str()) || is_port("COM") || is_port("LPT") {
        return Err(Error::InvalidName("está reservado por Windows"));
    }
    Ok(name)
}

/// Renames within the same folder. The extension is part of `name`.
pub fn rename(path: &Path, name: &str) -> Result<PathBuf, Error> {
    let target = path.with_file_name(valid_name(name)?);
    // On case-insensitive disks, changing only the case finds the file itself.
    let same_file = || matches!((target.canonicalize(), path.canonicalize()), (Ok(a), Ok(b)) if a == b);
    if target.symlink_metadata().is_ok() && !same_file() {
        return Err(Error::AlreadyExists);
    }
    fs::rename(path, &target)?;
    Ok(target)
}

/// Moves an item into the folder `dir`, also across disks for files.
pub fn move_into(path: &Path, dir: &Path) -> Result<PathBuf, Error> {
    let target = dir.join(path.file_name().ok_or(Error::OutsideWorkspace)?);
    if dir.canonicalize()?.starts_with(path.canonicalize()?) {
        return Err(Error::OutsideWorkspace);
    }
    if target.symlink_metadata().is_ok() {
        return Err(Error::AlreadyExists);
    }
    match fs::rename(path, &target) {
        Err(e) if e.kind() == ErrorKind::CrossesDevices && path.is_file() => {
            fs::copy(path, &target)?;
            fs::remove_file(path)?;
        }
        other => other?,
    }
    Ok(target)
}

/// Joins a relative path to `root`, refusing anything that would leave it, also through links.
pub fn resolve(root: &Path, relative: &str) -> Result<PathBuf, Error> {
    let relative = Path::new(relative);
    if !relative.components().all(|c| matches!(c, Component::Normal(_))) {
        return Err(Error::OutsideWorkspace);
    }
    let path = root.join(relative);
    let folder = if path == root { root } else { path.parent().unwrap_or(root) };
    if !folder.canonicalize()?.starts_with(root.canonicalize()?) {
        return Err(Error::OutsideWorkspace);
    }
    Ok(path)
}

/// Identifies the content of a file on disk, to notice changes made by other programs.
pub fn version(path: &Path) -> Result<String, Error> {
    let meta = fs::metadata(path)?;
    let modified = meta.modified()?.duration_since(UNIX_EPOCH).unwrap_or_default();
    Ok(format!("{}-{}", modified.as_nanos(), meta.len()))
}

/// Replaces a file in one step, so a crash never leaves it half written.
pub fn write_atomic(path: &Path, content: &[u8]) -> Result<(), Error> {
    let name = path.file_name().ok_or(Error::OutsideWorkspace)?.to_string_lossy();
    let tmp = path.with_file_name(format!(".{name}.nexus-tmp"));
    let write = || -> std::io::Result<()> {
        let mut file = File::create(&tmp)?;
        file.write_all(content)?;
        if let Ok(meta) = fs::metadata(path) {
            file.set_permissions(meta.permissions())?;
        }
        file.sync_all()?;
        fs::rename(&tmp, path)
    };
    write().inspect_err(|_| drop(fs::remove_file(&tmp)))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbers_a_pdf_instead_of_replacing_another() {
        let tmp = tempfile::tempdir().unwrap();
        fs::write(tmp.path().join("Unido.pdf"), "a").unwrap();
        assert_eq!(create_unique_pdf(tmp.path(), "Unido").unwrap(), tmp.path().join("Unido 2.pdf"));
        assert_eq!(create_unique_pdf(tmp.path(), "Unido.pdf").unwrap(), tmp.path().join("Unido 3.pdf"));
        assert_eq!(fs::read_to_string(tmp.path().join("Unido.pdf")).unwrap(), "a");
        assert!(create_unique_pdf(tmp.path(), "../fuera").is_err());
    }

    #[test]
    fn creates_items_and_their_folder() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("Nexus Office");
        let doc = create_item(&dir, NewItemKind::Document, "  Informe año 2027 ").unwrap();
        assert_eq!(doc, dir.join("Informe año 2027.nxdoc"));
        assert_eq!(ItemKind::of(&doc), ItemKind::Document);
        let sheet = create_item(&dir, NewItemKind::Sheet, "gastos.NXSHEET").unwrap();
        assert_eq!(sheet, dir.join("gastos.NXSHEET"));
        assert_eq!(ItemKind::of(&sheet), ItemKind::Sheet);
        let folder = create_item(&dir, NewItemKind::Folder, "v1.2").unwrap();
        assert_eq!(ItemKind::of(&folder), ItemKind::Folder);
    }

    #[test]
    fn never_overwrites() {
        let tmp = tempfile::tempdir().unwrap();
        let path = create_item(tmp.path(), NewItemKind::Document, "a").unwrap();
        fs::write(&path, "contenido").unwrap();
        let again = create_item(tmp.path(), NewItemKind::Document, "a");
        let other = create_unique(tmp.path(), NewItemKind::Document, "a").unwrap();
        assert_eq!(other, tmp.path().join("a 2.nxdoc"));
        assert!(matches!(again, Err(Error::AlreadyExists)));
        assert_eq!(fs::read_to_string(&path).unwrap(), "contenido");
    }

    #[test]
    fn rejects_unsafe_names() {
        let tmp = tempfile::tempdir().unwrap();
        let long = "a".repeat(201);
        for name in
            ["", "  ", ".", "..", "../x", "/etc/x", "a\\b", "C:x", "a\nb", "nul", "COM1.x", ".x", "x.", &long]
        {
            let result = create_item(tmp.path(), NewItemKind::Folder, name);
            assert!(matches!(result, Err(Error::InvalidName(_))), "{name:?}");
        }
        assert_eq!(fs::read_dir(tmp.path()).unwrap().count(), 0);
        assert!(valid_name("Común").is_ok());
        assert!(valid_name("COMPRAS").is_ok());
    }

    #[test]
    fn rename_and_move_never_overwrite() {
        let tmp = tempfile::tempdir().unwrap();
        let (a, b) = (tmp.path().join("a.txt"), tmp.path().join("b.txt"));
        fs::write(&a, "a").unwrap();
        fs::write(&b, "b").unwrap();
        assert!(matches!(rename(&a, "b.txt"), Err(Error::AlreadyExists)));
        assert!(matches!(rename(&a, "../c.txt"), Err(Error::InvalidName(_))));
        let c = rename(&a, "c.txt").unwrap();
        let dir = create_item(tmp.path(), NewItemKind::Folder, "dir").unwrap();
        let moved = move_into(&c, &dir).unwrap();
        assert_eq!(fs::read_to_string(moved).unwrap(), "a");
        let sub = create_item(&dir, NewItemKind::Folder, "sub").unwrap();
        assert!(move_into(&dir, &sub).is_err());
        assert!(move_into(&dir, &dir).is_err());
    }

    #[test]
    fn resolve_stays_inside_the_root() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("root");
        fs::create_dir_all(root.join("sub")).unwrap();
        assert_eq!(resolve(&root, "").unwrap(), root);
        assert_eq!(resolve(&root, "sub/x.txt").unwrap(), root.join("sub/x.txt"));
        for bad in ["..", "sub/../../x", "/etc/passwd"] {
            assert!(matches!(resolve(&root, bad), Err(Error::OutsideWorkspace)), "{bad}");
        }
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(tmp.path(), root.join("link")).unwrap();
            assert!(matches!(resolve(&root, "link/x"), Err(Error::OutsideWorkspace)));
        }
    }

    #[test]
    fn atomic_write_replaces_and_changes_version() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("a.nxdoc");
        write_atomic(&path, b"uno").unwrap();
        let before = version(&path).unwrap();
        write_atomic(&path, b"cuatro").unwrap();
        assert_ne!(version(&path).unwrap(), before);
        assert_eq!(fs::read_to_string(&path).unwrap(), "cuatro");
        assert_eq!(fs::read_dir(tmp.path()).unwrap().count(), 1);
    }
}
