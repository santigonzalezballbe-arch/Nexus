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
    #[error("No se pudo mover a la papelera: {0}")]
    Trash(#[from] trash::Error),
    #[error("Esa ubicación está fuera de tus carpetas.")]
    OutsideWorkspace,
    #[error("El archivo cambió en el disco desde que lo abriste.")]
    Conflict,
    #[error("Este archivo no es una copia de seguridad válida de Nexus Office.")]
    InvalidBackup,
    #[error("No se pudo leer este archivo: el formato no es compatible.")]
    UnsupportedFile,
    #[error("No se pudo crear el archivo de Excel: {0}")]
    Excel(#[from] rust_xlsxwriter::XlsxError),
    #[error("El final tiene que ser posterior al inicio.")]
    EventEndsBeforeStart,
    #[error("Este evento ya no existe.")]
    EventGone,
    #[error("La ruta de este archivo contiene caracteres no compatibles.")]
    UnsupportedPath,
}

impl serde::Serialize for Error {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.collect_str(self)
    }
}
