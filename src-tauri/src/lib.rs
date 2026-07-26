use rusqlite::{params, Connection};
use serde::Serialize;
use std::{fs, sync::Mutex};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, AppHandle, LogicalSize, Manager, PhysicalPosition, State, WebviewWindow,
};

struct Database(Mutex<Connection>);

#[derive(Debug, Serialize)]
struct Tag {
    id: i64,
    name: String,
    color: Option<String>,
}

#[derive(Debug, Serialize)]
struct Note {
    id: i64,
    content: String,
    kind: String,
    scheduled_date: Option<String>,
    scheduled_time: Option<String>,
    completed: bool,
    created_at: String,
    updated_at: String,
    tags: Vec<Tag>,
}

fn db_error(error: impl std::fmt::Display) -> String {
    error.to_string()
}

fn has_column(connection: &Connection, table: &str, column: &str) -> Result<bool, rusqlite::Error> {
    let mut statement = connection.prepare(&format!("PRAGMA table_info({table})"))?;
    let names = statement
        .query_map([], |row| row.get::<_, String>(1))?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(names.iter().any(|name| name == column))
}

fn initialize_database(connection: &Connection) -> Result<(), rusqlite::Error> {
    connection.execute_batch(
        "PRAGMA foreign_keys = ON;
         CREATE TABLE IF NOT EXISTS notes (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           content TEXT NOT NULL,
           is_task INTEGER NOT NULL DEFAULT 0,
           completed INTEGER NOT NULL DEFAULT 0,
           kind TEXT NOT NULL DEFAULT 'idea',
           scheduled_date TEXT,
           scheduled_time TEXT,
           created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
           updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
         );
         CREATE TABLE IF NOT EXISTS tags (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           name TEXT UNIQUE NOT NULL,
           color TEXT
         );
         CREATE TABLE IF NOT EXISTS note_tags (
           note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
           tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
           PRIMARY KEY (note_id, tag_id)
         );
         CREATE TABLE IF NOT EXISTS daily_completions (
           note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
           day TEXT NOT NULL,
           completed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
           PRIMARY KEY (note_id, day)
         );
         INSERT OR IGNORE INTO tags (name, color) VALUES ('Kişisel', '#f49a91');
         INSERT OR IGNORE INTO tags (name, color) VALUES ('İş', '#8ebfa8');",
    )?;
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < 1 {
        if !has_column(connection, "notes", "kind")? {
            connection.execute(
                "ALTER TABLE notes ADD COLUMN kind TEXT NOT NULL DEFAULT 'idea'",
                [],
            )?;
        }
        if !has_column(connection, "notes", "scheduled_time")? {
            connection.execute("ALTER TABLE notes ADD COLUMN scheduled_time TEXT", [])?;
        }
        connection.execute(
            "UPDATE notes SET kind = CASE WHEN is_task = 1 THEN 'daily' ELSE 'idea' END",
            [],
        )?;
        connection.execute_batch(
            "CREATE TABLE IF NOT EXISTS daily_completions (
               note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
               day TEXT NOT NULL,
               completed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
               PRIMARY KEY (note_id, day)
             );
             PRAGMA user_version = 1;",
        )?;
    }
    if !has_column(connection, "notes", "scheduled_date")? {
        connection.execute("ALTER TABLE notes ADD COLUMN scheduled_date TEXT", [])?;
    }
    connection.execute_batch("PRAGMA user_version = 2;")?;
    Ok(())
}

fn init_database(app: &App) -> Result<Database, Box<dyn std::error::Error>> {
    let data_dir = app.path().app_data_dir()?;
    fs::create_dir_all(&data_dir)?;
    let connection = Connection::open(data_dir.join("ralle.db"))?;
    initialize_database(&connection)?;
    Ok(Database(Mutex::new(connection)))
}

fn tags_for_note(connection: &Connection, note_id: i64) -> Result<Vec<Tag>, rusqlite::Error> {
    let mut statement = connection.prepare(
        "SELECT tags.id, tags.name, tags.color
         FROM tags
         INNER JOIN note_tags ON note_tags.tag_id = tags.id
         WHERE note_tags.note_id = ?1
         ORDER BY tags.name COLLATE NOCASE",
    )?;
    let tags = statement
        .query_map([note_id], |row| {
            Ok(Tag {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
            })
        })?
        .collect();
    tags
}

fn note_by_id(connection: &Connection, id: i64, day: &str) -> Result<Note, rusqlite::Error> {
    let mut note = connection.query_row(
        "SELECT n.id, n.content, n.kind, n.scheduled_date, n.scheduled_time,
                CASE WHEN n.kind = 'daily' AND EXISTS (
                  SELECT 1 FROM daily_completions dc
                  WHERE dc.note_id = n.id AND dc.day = ?2
                ) THEN 1 ELSE 0 END,
                n.created_at, n.updated_at
         FROM notes n WHERE n.id = ?1",
        params![id, day],
        row_to_note,
    )?;
    note.tags = tags_for_note(connection, id)?;
    Ok(note)
}

fn validate_kind(kind: &str) -> Result<(), String> {
    if matches!(kind, "daily" | "upcoming" | "idea") {
        Ok(())
    } else {
        Err("Bilinmeyen not türü.".into())
    }
}

fn validate_day(day: &str) -> Result<(), String> {
    let bytes = day.as_bytes();
    if bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(index, byte)| matches!(index, 4 | 7) || byte.is_ascii_digit())
    {
        Ok(())
    } else {
        Err("Geçersiz gün bilgisi.".into())
    }
}

fn normalize_time(value: Option<String>) -> Result<Option<String>, String> {
    let Some(value) = value else {
        return Ok(None);
    };
    let value = value.trim();
    if value.is_empty() {
        return Ok(None);
    }
    let mut parts = value.split(':');
    let hour = parts.next().and_then(|part| part.parse::<u8>().ok());
    let minute = parts.next().and_then(|part| part.parse::<u8>().ok());
    if parts.next().is_some() || hour.is_none() || minute.is_none() {
        return Err("Saat HH:MM biçiminde olmalı.".into());
    }
    let (hour, minute) = (hour.unwrap(), minute.unwrap());
    if hour > 23 || minute > 59 {
        return Err("Geçersiz saat bilgisi.".into());
    }
    Ok(Some(format!("{hour:02}:{minute:02}")))
}

#[tauri::command]
fn create_note(
    state: State<'_, Database>,
    content: String,
    tag_ids: Vec<i64>,
    kind: String,
    scheduled_time: Option<String>,
    scheduled_date: Option<String>,
) -> Result<Note, String> {
    if content.trim().is_empty() {
        return Err("Not boş olamaz.".into());
    }
    validate_kind(&kind)?;
    let scheduled_time = if matches!(kind.as_str(), "daily" | "upcoming") {
        normalize_time(scheduled_time)?
    } else {
        None
    };
    let scheduled_date = if kind == "upcoming" {
        let date = scheduled_date.ok_or_else(|| "Yakındaki plan için tarih seç.".to_string())?;
        validate_day(&date)?;
        Some(date)
    } else {
        None
    };
    let mut connection = state.0.lock().map_err(db_error)?;
    let transaction = connection.transaction().map_err(db_error)?;
    transaction
        .execute(
            "INSERT INTO notes (content, is_task, kind, scheduled_date, scheduled_time)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                content.trim(),
                kind == "daily",
                kind,
                scheduled_date,
                scheduled_time
            ],
        )
        .map_err(db_error)?;
    let id = transaction.last_insert_rowid();
    for tag_id in tag_ids {
        transaction
            .execute(
                "INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?1, ?2)",
                params![id, tag_id],
            )
            .map_err(db_error)?;
    }
    transaction.commit().map_err(db_error)?;
    note_by_id(&connection, id, "").map_err(db_error)
}

#[tauri::command]
fn list_notes(state: State<'_, Database>, day: String) -> Result<Vec<Note>, String> {
    validate_day(&day)?;
    let connection = state.0.lock().map_err(db_error)?;
    let mut statement = connection
        .prepare(
            "SELECT n.id, n.content, n.kind, n.scheduled_date, n.scheduled_time,
                    CASE WHEN n.kind = 'daily' AND EXISTS (
                      SELECT 1 FROM daily_completions dc
                      WHERE dc.note_id = n.id AND dc.day = ?1
                    ) THEN 1 ELSE 0 END,
                    n.created_at, n.updated_at
             FROM notes n
             ORDER BY
               CASE n.kind WHEN 'daily' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END,
               CASE WHEN n.kind = 'daily' AND n.scheduled_time IS NULL THEN 1 ELSE 0 END,
               n.scheduled_date ASC,
               n.scheduled_time ASC,
               n.updated_at DESC",
        )
        .map_err(db_error)?;
    let mut notes = statement
        .query_map([&day], row_to_note)
        .map_err(db_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(db_error)?;
    drop(statement);
    for note in &mut notes {
        note.tags = tags_for_note(&connection, note.id).map_err(db_error)?;
    }
    Ok(notes)
}

fn row_to_note(row: &rusqlite::Row<'_>) -> Result<Note, rusqlite::Error> {
    Ok(Note {
        id: row.get(0)?,
        content: row.get(1)?,
        kind: row.get(2)?,
        scheduled_date: row.get(3)?,
        scheduled_time: row.get(4)?,
        completed: row.get::<_, i64>(5)? != 0,
        created_at: row.get(6)?,
        updated_at: row.get(7)?,
        tags: Vec::new(),
    })
}

#[tauri::command]
fn update_note(
    state: State<'_, Database>,
    id: i64,
    content: String,
    tag_ids: Vec<i64>,
    kind: String,
    scheduled_time: Option<String>,
    scheduled_date: Option<String>,
    day: String,
) -> Result<Note, String> {
    if content.trim().is_empty() {
        return Err("Not boş olamaz.".into());
    }
    validate_kind(&kind)?;
    validate_day(&day)?;
    let scheduled_time = if matches!(kind.as_str(), "daily" | "upcoming") {
        normalize_time(scheduled_time)?
    } else {
        None
    };
    let scheduled_date = if kind == "upcoming" {
        let date = scheduled_date.ok_or_else(|| "Yakındaki plan için tarih seç.".to_string())?;
        validate_day(&date)?;
        Some(date)
    } else {
        None
    };
    let mut connection = state.0.lock().map_err(db_error)?;
    let transaction = connection.transaction().map_err(db_error)?;
    let changed = transaction
        .execute(
            "UPDATE notes SET content = ?1, is_task = ?2, kind = ?3, scheduled_date = ?4,
             scheduled_time = ?5, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
             WHERE id = ?6",
            params![
                content.trim(),
                kind == "daily",
                kind,
                scheduled_date,
                scheduled_time,
                id
            ],
        )
        .map_err(db_error)?;
    if changed == 0 {
        return Err("Not bulunamadı.".into());
    }
    if kind != "daily" {
        transaction
            .execute("DELETE FROM daily_completions WHERE note_id = ?1", [id])
            .map_err(db_error)?;
    }
    transaction
        .execute("DELETE FROM note_tags WHERE note_id = ?1", [id])
        .map_err(db_error)?;
    for tag_id in tag_ids {
        transaction
            .execute(
                "INSERT OR IGNORE INTO note_tags (note_id, tag_id) VALUES (?1, ?2)",
                params![id, tag_id],
            )
            .map_err(db_error)?;
    }
    transaction.commit().map_err(db_error)?;
    note_by_id(&connection, id, &day).map_err(db_error)
}

#[tauri::command]
fn set_daily_completed(
    state: State<'_, Database>,
    id: i64,
    day: String,
    completed: bool,
) -> Result<Note, String> {
    validate_day(&day)?;
    let connection = state.0.lock().map_err(db_error)?;
    let kind: String = connection
        .query_row("SELECT kind FROM notes WHERE id = ?1", [id], |row| row.get(0))
        .map_err(|error| {
            if matches!(error, rusqlite::Error::QueryReturnedNoRows) {
                "Not bulunamadı.".to_string()
            } else {
                db_error(error)
            }
        })?;
    if kind != "daily" {
        return Err("Yalnızca günlük maddeler işaretlenebilir.".into());
    }
    if completed {
        connection
            .execute(
                "INSERT OR REPLACE INTO daily_completions (note_id, day, completed_at)
                 VALUES (?1, ?2, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))",
                params![id, day],
            )
            .map_err(db_error)?;
    } else {
        connection
            .execute(
                "DELETE FROM daily_completions WHERE note_id = ?1 AND day = ?2",
                params![id, day],
            )
            .map_err(db_error)?;
    }
    note_by_id(&connection, id, &day).map_err(db_error)
}

#[tauri::command]
fn delete_note(state: State<'_, Database>, id: i64) -> Result<(), String> {
    let connection = state.0.lock().map_err(db_error)?;
    connection
        .execute("DELETE FROM notes WHERE id = ?1", [id])
        .map_err(db_error)?;
    Ok(())
}

#[tauri::command]
fn list_tags(state: State<'_, Database>) -> Result<Vec<Tag>, String> {
    let connection = state.0.lock().map_err(db_error)?;
    let mut statement = connection
        .prepare("SELECT id, name, color FROM tags ORDER BY name COLLATE NOCASE")
        .map_err(db_error)?;
    let tags = statement
        .query_map([], |row| {
            Ok(Tag {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
            })
        })
        .map_err(db_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(db_error);
    tags
}

#[tauri::command]
fn create_tag(state: State<'_, Database>, name: String, color: String) -> Result<Tag, String> {
    if name.trim().is_empty() {
        return Err("Etiket adı boş olamaz.".into());
    }
    let connection = state.0.lock().map_err(db_error)?;
    connection
        .execute(
            "INSERT INTO tags (name, color) VALUES (?1, ?2)",
            params![name.trim(), color],
        )
        .map_err(|error| {
            if error.to_string().contains("UNIQUE") {
                "Bu isimde bir etiket zaten var.".to_string()
            } else {
                error.to_string()
            }
        })?;
    Ok(Tag {
        id: connection.last_insert_rowid(),
        name: name.trim().to_string(),
        color: Some(color),
    })
}

fn position_bottom_right_on_monitor(
    window: &WebviewWindow,
    monitor: &tauri::Monitor,
) -> tauri::Result<()> {
    let area = monitor.work_area();
    let size = window.outer_size()?;
    let scale = monitor.scale_factor();
    let is_compact = size.width <= (180.0 * scale).round() as u32
        && size.height <= (190.0 * scale).round() as u32;
    let right_margin = ((if is_compact { 6.0 } else { 16.0 }) * scale).round() as i32;
    let bottom_margin = ((if is_compact { 2.0 } else { 16.0 }) * scale).round() as i32;
    let x = area.position.x + area.size.width as i32 - size.width as i32 - right_margin;
    let y = area.position.y + area.size.height as i32 - size.height as i32 - bottom_margin;
    window.set_position(PhysicalPosition::new(x, y))?;
    Ok(())
}

fn position_bottom_right(window: &WebviewWindow) -> tauri::Result<()> {
    if let Some(monitor) = window.current_monitor()?.or(window.primary_monitor()?) {
        position_bottom_right_on_monitor(window, &monitor)?;
    }
    Ok(())
}

fn apply_window_mode(window: &WebviewWindow, mode: &str) -> Result<(), String> {
    let (width, height) = match mode {
        "compact" => (144.0, 152.0),
        "card" => (460.0, 570.0),
        "notebook" => (620.0, 680.0),
        _ => return Err("Bilinmeyen pencere modu.".into()),
    };
    let target_monitor = window
        .current_monitor()
        .map_err(db_error)?
        .or(window.primary_monitor().map_err(db_error)?);
    window
        .set_size(LogicalSize::new(width, height))
        .map_err(db_error)?;
    if let Some(monitor) = target_monitor {
        position_bottom_right_on_monitor(window, &monitor).map_err(db_error)?;
    }
    Ok(())
}

#[tauri::command]
fn set_window_mode(app: AppHandle, mode: String) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Ana pencere bulunamadı.".to_string())?;
    apply_window_mode(&window, &mode)
}

fn toggle_main_window(app: &AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Ana pencere bulunamadı.".to_string())?;
    if window.is_visible().map_err(db_error)? {
        window.hide().map_err(db_error)?;
    } else {
        window.show().map_err(db_error)?;
        position_bottom_right(&window).map_err(db_error)?;
        window.set_focus().map_err(db_error)?;
    }
    Ok(())
}

#[tauri::command]
fn toggle_window(app: AppHandle) -> Result<(), String> {
    toggle_main_window(&app)
}

fn create_tray(app: &App) -> tauri::Result<()> {
    let quit = MenuItem::with_id(app, "quit", "Ralle'den çık", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&quit])?;
    let mut tray = TrayIconBuilder::new()
        .tooltip("Ralle")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            if event.id.as_ref() == "quit" {
                app.exit(0);
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let _ = toggle_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .setup(|app| {
            let database = init_database(app)?;
            app.manage(database);
            create_tray(app)?;
            if let Some(window) = app.get_webview_window("main") {
                position_bottom_right(&window)?;
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            create_note,
            list_notes,
            update_note,
            set_daily_completed,
            delete_note,
            list_tags,
            create_tag,
            set_window_mode,
            toggle_window
        ])
        .run(tauri::generate_context!())
        .expect("Ralle çalıştırılırken bir hata oluştu");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrates_legacy_notes_without_losing_content() {
        let connection = Connection::open_in_memory().expect("in-memory database");
        connection
            .execute_batch(
                "CREATE TABLE notes (
                   id INTEGER PRIMARY KEY AUTOINCREMENT,
                   content TEXT NOT NULL,
                   is_task INTEGER NOT NULL DEFAULT 0,
                   completed INTEGER NOT NULL DEFAULT 0,
                   created_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00Z',
                   updated_at TEXT NOT NULL DEFAULT '2026-01-01T00:00:00Z'
                 );
                 INSERT INTO notes (content, is_task) VALUES ('Sabah suyu', 1);
                 INSERT INTO notes (content, is_task) VALUES ('Pencere fikri', 0);",
            )
            .expect("legacy schema");

        initialize_database(&connection).expect("first migration");
        initialize_database(&connection).expect("idempotent migration");

        let rows = connection
            .prepare("SELECT content, kind FROM notes ORDER BY id")
            .expect("query")
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
            .expect("rows")
            .collect::<Result<Vec<_>, _>>()
            .expect("collect");
        assert_eq!(
            rows,
            vec![
                ("Sabah suyu".to_string(), "daily".to_string()),
                ("Pencere fikri".to_string(), "idea".to_string())
            ]
        );
        assert!(has_column(&connection, "notes", "scheduled_time").expect("column"));
        let version: i64 = connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .expect("version");
        assert_eq!(version, 2);
        assert!(has_column(&connection, "notes", "scheduled_date").expect("column"));
    }

    #[test]
    fn daily_completion_is_scoped_to_one_day() {
        let connection = Connection::open_in_memory().expect("in-memory database");
        initialize_database(&connection).expect("schema");
        connection
            .execute(
                "INSERT INTO notes (content, is_task, kind, scheduled_time)
                 VALUES ('Yürüyüş', 1, 'daily', '09:30')",
                [],
            )
            .expect("daily note");
        let id = connection.last_insert_rowid();
        connection
            .execute(
                "INSERT INTO daily_completions (note_id, day) VALUES (?1, ?2)",
                params![id, "2026-07-26"],
            )
            .expect("completion");

        assert!(note_by_id(&connection, id, "2026-07-26")
            .expect("today")
            .completed);
        assert!(!note_by_id(&connection, id, "2026-07-27")
            .expect("tomorrow")
            .completed);
    }

    #[test]
    fn validates_dates_and_normalizes_times() {
        assert!(validate_kind("upcoming").is_ok());
        assert!(validate_day("2026-07-26").is_ok());
        assert!(validate_day("26-07-2026").is_err());
        assert_eq!(
            normalize_time(Some("8:05".into())).expect("time"),
            Some("08:05".into())
        );
        assert!(normalize_time(Some("24:00".into())).is_err());
    }
}
