//! The fonts installed on this computer, to write with them and to put them in PDF files.

use std::sync::LazyLock;

use fontdb::{Database, Family, Query, Style, Weight};
use tauri::ipc::Response;

use crate::error::Error;

/// Read once: fonts installed later appear when the app starts again.
static FONTS: LazyLock<Database> = LazyLock::new(|| {
    let mut fonts = Database::new();
    fonts.load_system_fonts();
    fonts
});

#[tauri::command(async)]
pub fn system_fonts() -> Vec<String> {
    let first = |face: &fontdb::FaceInfo| face.families.first().map(|(name, _)| name.clone());
    // Names that start with a dot are for the system itself.
    let mut names: Vec<_> = FONTS.faces().filter_map(first).filter(|n| !n.starts_with('.')).collect();
    names.sort_by_key(|n| n.to_lowercase());
    names.dedup();
    names
}

/// Name of the font of a family that is closest to a style. Nothing if the family is not installed.
#[tauri::command(async)]
pub fn system_font_face(family: &str, bold: bool, italic: bool) -> Option<String> {
    let id = FONTS.query(&Query {
        families: &[Family::Name(family)],
        weight: if bold { Weight::BOLD } else { Weight::NORMAL },
        style: if italic { Style::Italic } else { Style::Normal },
        ..Query::default()
    })?;
    Some(FONTS.face(id)?.post_script_name.clone())
}

#[tauri::command(async)]
pub fn read_system_font(name: &str) -> Result<Response, Error> {
    let face = FONTS.faces().find(|f| f.post_script_name == name).ok_or(Error::Missing)?;
    let data = FONTS.with_face_data(face.id, |data, _| data.to_vec()).ok_or(Error::Missing)?;
    Ok(Response::new(data))
}
