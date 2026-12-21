mod db;

use db::{Db, DbError};
use tauri::Manager;

#[tauri::command]
fn get_setting(db: tauri::State<'_, Db>, key: String) -> Result<Option<String>, DbError> {
    db.get_setting(&key)
}

#[tauri::command]
fn set_setting(db: tauri::State<'_, Db>, key: String, value: String) -> Result<(), DbError> {
    db.set_setting(&key, &value)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let path = app.path().app_data_dir()?.join("nexus.db");
            app.manage(Db::open(&path)?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![get_setting, set_setting])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
