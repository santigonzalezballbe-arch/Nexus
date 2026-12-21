/// Errors shown to the user, so the messages are in the UI language.
#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("Error de la base de datos: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("No se pudo acceder al archivo: {0}")]
    Io(#[from] std::io::Error),
    #[error("No se pudo abrir: {0}")]
    Open(#[from] tauri_plugin_opener::Error),
    #[error(transparent)]
    Tauri(#[from] tauri::Error),
    #[error("Ya existe un elemento con ese nombre.")]
    AlreadyExists,
    #[error("El nombre {0}.")]
    InvalidName(&'static str),
    #[error("Este elemento ya no está en su carpeta.")]
    Missing,
    #[error("La ruta de este archivo contiene caracteres no compatibles.")]
    UnsupportedPath,
}

impl serde::Serialize for Error {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.collect_str(self)
    }
}
