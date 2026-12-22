mod ai;
mod calendar;
mod claude_code;
mod db;
mod error;
mod excel;
mod files;
mod fonts;
mod library;
mod pdf;
mod sheets;
mod sites;
mod spelling;

use db::Db;
use error::Error;
use serde::{Deserialize, Serialize};
use tauri::{Manager, State, WebviewWindow, WebviewWindowBuilder};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Theme {
    System,
    Light,
    Dark,
}

impl Theme {
    fn as_str(self) -> &'static str {
        match self {
            Self::System => "system",
            Self::Light => "light",
            Self::Dark => "dark",
        }
    }

    fn load(db: &Db) -> Result<Self, Error> {
        Ok(match db.get_setting("theme")?.as_deref() {
            Some("light") => Self::Light,
            Some("dark") => Self::Dark,
            _ => Self::System,
        })
    }

    /// Theme for the native title bar and dialogs. None follows the OS.
    fn native(self) -> Option<tauri::Theme> {
        match self {
            Self::System => None,
            Self::Light => Some(tauri::Theme::Light),
            Self::Dark => Some(tauri::Theme::Dark),
        }
    }
}

#[tauri::command(async)]
fn get_theme(db: State<'_, Db>) -> Result<Theme, Error> {
    Theme::load(&db)
}

#[tauri::command(async)]
fn set_theme(db: State<'_, Db>, window: WebviewWindow, theme: Theme) -> Result<(), Error> {
    db.set_setting("theme", theme.as_str())?;
    window.set_theme(theme.native())?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .register_uri_scheme_protocol(sites::SCHEME, |context, request| sites::serve(context.app_handle(), &request))
        .setup(|app| {
            let db = Db::open(&app.path().app_data_dir()?.join("nexus.db"))?;
            let theme = Theme::load(&db)?;
            app.manage(db);
            app.manage(ai::Pending::default());
            app.manage(sheets::OpenSheet::default());
            app.manage(files::FolderWatcher::default());
            // Created here instead of by Tauri, so the page knows the theme before it paints.
            WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .theme(theme.native())
                .initialization_script(format!("window.__NEXUS_THEME__ = \"{}\";", theme.as_str()))
                .build()?;
            calendar::start_reminders(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_theme,
            set_theme,
            files::create_item,
            files::create_site,
            files::create_copy,
            files::pick_file,
            files::list_recents,
            files::open_recent,
            files::reveal_recent,
            files::remove_recent,
            files::list_workspaces,
            files::pick_workspace,
            files::remove_workspace,
            files::list_folder,
            files::remember_item,
            files::rename_item,
            files::rename_recent,
            files::read_file,
            files::move_item,
            files::trash_item,
            files::read_document,
            files::write_document,
            files::export_file,
            files::backup_database,
            files::restore_database,
            fonts::system_fonts,
            fonts::system_font_face,
            fonts::read_system_font,
            spelling::check_spelling,
            spelling::suggest_spelling,
            spelling::learn_word,
            ai::ai_connection,
            ai::ai_open_keys,
            ai::ai_connect,
            ai::ai_disconnect,
            ai::ai_models,
            ai::ai_set_model,
            ai::ai_propose,
            ai::ai_cancel,
            ai::ai_learn,
            ai::ai_learned,
            ai::ai_forget,
            calendar::list_events,
            calendar::save_event,
            calendar::delete_event,
            calendar::list_tasks,
            calendar::save_task,
            calendar::delete_task,
            sites::site_info,
            sites::site_open,
            sites::site_styles,
            sites::site_read,
            sites::site_write,
            sites::site_add_files,
            sites::site_reveal,
            sites::site_open_host,
            sites::site_add_page,
            sites::site_add_image,
            sheets::sheet_open,
            sheets::sheet_serialize,
            sheets::sheet_view,
            sheets::sheet_table,
            sheets::sheet_filter_options,
            sheets::sheet_edge,
            sheets::sheet_edit,
            pdf::pdf_open,
            pdf::pdf_write,
            pdf::pdf_create,
            pdf::pdf_open_link,
            sheets::sheet_build,
            sheets::sheet_import,
            sheets::sheet_to_excel,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
