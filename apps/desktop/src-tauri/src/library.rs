//! Creates files and folders in the user's library folder and describes items on disk.

use std::fs::{self, File};
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::error::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ItemKind {
    Document,
    Sheet,
    Slides,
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
            "txt" | "md" | "rtf" | "doc" | "docx" | "odt" | "pdf" => Self::Document,
            "csv" | "tsv" | "xls" | "xlsx" | "ods" => Self::Sheet,
            "ppt" | "pptx" | "odp" => Self::Slides,
            "html" | "htm" => Self::Site,
            _ => Self::Other,
        }
    }
}

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum NewItemKind {
    Document,
    Sheet,
    Folder,
}

/// Creates an empty item in `dir` and returns its path. Never overwrites an existing one.
pub fn create_item(dir: &Path, kind: NewItemKind, name: &str) -> Result<PathBuf, Error> {
    let name = valid_name(name)?;
    let path = dir.join(match kind {
        NewItemKind::Document => with_extension(name, ".txt"),
        NewItemKind::Sheet => with_extension(name, ".csv"),
        NewItemKind::Folder => name.to_owned(),
    });
    fs::create_dir_all(dir)?;
    match kind {
        NewItemKind::Folder => fs::create_dir(&path),
        _ => File::create_new(&path).map(drop),
    }
    .map_err(|e| match e.kind() {
        ErrorKind::AlreadyExists => Error::AlreadyExists,
        _ => e.into(),
    })?;
    Ok(path)
}

fn with_extension(name: &str, ext: &str) -> String {
    if name.to_lowercase().ends_with(ext) {
        name.to_owned()
    } else {
        format!("{name}{ext}")
    }
}

/// Accepts only names that work on Windows, macOS and Linux, so a library can move between them.
fn valid_name(name: &str) -> Result<&str, Error> {
    const RESERVED: &[&str] = &["CON", "PRN", "AUX", "NUL"];
    let name = name.trim();
    let stem = name.split('.').next().unwrap_or_default().trim_end().to_ascii_uppercase();
    let is_port = |prefix| {
        stem.strip_prefix(prefix).is_some_and(|n| n.len() == 1 && n.as_bytes()[0].is_ascii_digit())
    };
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn creates_items_and_their_folder() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("Nexus Office");
        let doc = create_item(&dir, NewItemKind::Document, "  Informe año 2027 ").unwrap();
        assert_eq!(doc, dir.join("Informe año 2027.txt"));
        assert_eq!(ItemKind::of(&doc), ItemKind::Document);
        let sheet = create_item(&dir, NewItemKind::Sheet, "gastos.CSV").unwrap();
        assert_eq!(sheet, dir.join("gastos.CSV"));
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
        assert!(matches!(again, Err(Error::AlreadyExists)));
        assert_eq!(fs::read_to_string(&path).unwrap(), "contenido");
    }

    #[test]
    fn rejects_unsafe_names() {
        let tmp = tempfile::tempdir().unwrap();
        let long = "a".repeat(201);
        for name in ["", "  ", ".", "..", "../x", "/etc/x", "a\\b", "C:x", "a\nb", "nul", "COM1.x", ".x", "x.", &long] {
            let result = create_item(tmp.path(), NewItemKind::Folder, name);
            assert!(matches!(result, Err(Error::InvalidName(_))), "{name:?}");
        }
        assert_eq!(fs::read_dir(tmp.path()).unwrap().count(), 0);
        assert!(valid_name("Común").is_ok());
        assert!(valid_name("COMPRAS").is_ok());
    }
}
