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
    #[error("No hay diccionario para ese idioma.")]
    NoDictionary,
    #[error("Conecta antes una IA en Ajustes.")]
    AiNotConnected,
    #[error("El servicio no acepta esta clave. Cópiala otra vez de tu cuenta.")]
    AiKey,
    #[error("Tu cuenta no tiene ningún modelo disponible.")]
    AiNoModels,
    #[error("Tu cuenta de IA llegó a su límite de uso o no tiene saldo.")]
    AiLimit,
    #[error("El servicio de IA está saturado o con problemas. Prueba dentro de un momento.")]
    AiBusy,
    #[error("No se pudo conectar con la IA. Comprueba tu conexión a Internet.")]
    AiOffline,
    #[error("La IA no quiso hacer este cambio. Prueba a pedirlo de otra forma.")]
    AiRefused,
    #[error("Es demasiado para un solo cambio. Rodea una parte más pequeña.")]
    AiTooLong,
    #[error("La respuesta de la IA no se pudo leer. Prueba otra vez.")]
    AiAnswer,
    #[error("El servicio de IA devolvió un error: {0}")]
    AiService(String),
    #[error("No se encontró Claude Code en este ordenador. Instálalo y prueba otra vez.")]
    ClaudeCodeMissing,
    #[error("Claude Code no tiene la sesión iniciada. Ábrelo en una terminal con «claude», entra en tu cuenta y prueba otra vez.")]
    ClaudeCodeSignedOut,
    #[error("Claude Code devolvió un error: {0}")]
    ClaudeCode(String),
    #[error("Cancelado.")]
    AiCancelled,
    #[error("No se pudo usar el llavero de tu sistema, donde se guarda la clave: {0}")]
    Keychain(String),
}

impl serde::Serialize for Error {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.collect_str(self)
    }
}
