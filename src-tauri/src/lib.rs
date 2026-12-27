use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Exam {
    pub id: String,
    pub name: String,
    pub date: String, // "YYYY-MM-DD"
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    #[serde(default = "default_language")]
    pub language: String, // "uk" | "en"
    #[serde(default = "default_true")]
    pub sound_enabled: bool,
    #[serde(default)]
    pub notifications_enabled: bool,
    #[serde(default = "default_notification_interval")]
    pub notification_interval_minutes: u32, // 30..=720
    #[serde(default = "default_theme")]
    pub theme: String, // "dark" | "light"
    #[serde(default)]
    pub onboarding_completed: bool,
}

fn default_language() -> String {
    "uk".to_string()
}

fn default_true() -> bool {
    true
}

fn default_notification_interval() -> u32 {
    120
}

fn default_theme() -> String {
    "dark".to_string()
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            language: default_language(),
            sound_enabled: default_true(),
            notifications_enabled: false,
            notification_interval_minutes: default_notification_interval(),
            theme: default_theme(),
            onboarding_completed: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppData {
    #[serde(default)]
    pub exams: Vec<Exam>,
    #[serde(default = "default_daily_goal")]
    pub daily_goal: usize,
    #[serde(default)]
    pub daily_checks: HashMap<String, Vec<String>>,
    #[serde(default)]
    pub completed_dates: Vec<String>,
    #[serde(default)]
    pub settings: AppSettings,
}

fn default_daily_goal() -> usize {
    1
}

impl Default for AppData {
    fn default() -> Self {
        Self {
            exams: Vec::new(),
            daily_goal: default_daily_goal(),
            daily_checks: HashMap::new(),
            completed_dates: Vec::new(),
            settings: AppSettings::default(),
        }
    }
}

fn data_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(dir.join("examstreak_data.json"))
}

fn load_data_from_path(path: &PathBuf) -> Result<AppData, String> {
    if !path.exists() {
        return Ok(AppData::default());
    }
    let content = fs::read_to_string(path)
        .map_err(|e| format!("Failed to read data file: {e}"))?;
    serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse data file: {e}"))
}

fn save_data_to_path(path: &PathBuf, data: &AppData) -> Result<(), String> {
    let json = serde_json::to_string_pretty(data)
        .map_err(|e| format!("Failed to serialize data: {e}"))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json)
        .map_err(|e| format!("Failed to write temp file: {e}"))?;
    fs::rename(&tmp_path, path)
        .map_err(|e| format!("Failed to save data file: {e}"))?;
    Ok(())
}

#[tauri::command]
fn load_app_data(app: AppHandle) -> Result<AppData, String> {
    let path = data_file_path(&app)?;
    load_data_from_path(&path)
}

#[tauri::command]
fn save_app_data(app: AppHandle, data: AppData) -> Result<(), String> {
    let path = data_file_path(&app)?;
    save_data_to_path(&path, &data)
}

#[tauri::command]
fn send_notification(app: AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| format!("Failed to send notification: {e}"))
}

#[tauri::command]
async fn export_text_file(
    app: AppHandle,
    default_name: String,
    content: String,
) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let picked = app
            .dialog()
            .file()
            .add_filter("JSON", &["json"])
            .set_file_name(default_name)
            .blocking_save_file();

        let Some(file_path) = picked else {
            return Ok(false);
        };

        let path = file_path
            .into_path()
            .map_err(|e| format!("Invalid save path: {e}"))?;
        fs::write(&path, content).map_err(|e| format!("Failed to write export file: {e}"))?;
        Ok(true)
    })
    .await
    .map_err(|e| format!("Export task failed: {e}"))?
}

#[tauri::command]
async fn import_text_file(app: AppHandle) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let picked = app
            .dialog()
            .file()
            .add_filter("JSON", &["json"])
            .blocking_pick_file();

        let Some(file_path) = picked else {
            return Ok(None);
        };

        let path = file_path
            .into_path()
            .map_err(|e| format!("Invalid open path: {e}"))?;
        let content =
            fs::read_to_string(&path).map_err(|e| format!("Failed to read import file: {e}"))?;
        Ok(Some(content))
    })
    .await
    .map_err(|e| format!("Import task failed: {e}"))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            load_app_data,
            save_app_data,
            send_notification,
            export_text_file,
            import_text_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_app_data() {
        let mut dir = std::env::temp_dir();
        dir.push(format!("examstreak_test_{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("examstreak_data.json");

        let mut checks = HashMap::new();
        checks.insert("2026-12-27".to_string(), vec!["exam-1".to_string()]);

        let sample = AppData {
            exams: vec![Exam {
                id: "exam-1".to_string(),
                name: "Математика".to_string(),
                date: "2027-01-15".to_string(),
            }],
            daily_goal: 2,
            daily_checks: checks,
            completed_dates: vec!["2026-12-26".to_string()],
            settings: AppSettings {
                language: "en".to_string(),
                sound_enabled: false,
                notifications_enabled: true,
                notification_interval_minutes: 90,
                theme: "light".to_string(),
                onboarding_completed: true,
            },
        };

        save_data_to_path(&path, &sample).unwrap();
        let loaded = load_data_from_path(&path).unwrap();
        assert_eq!(sample, loaded);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn legacy_json_uses_default_settings() {
        let legacy = r#"{
            "exams": [],
            "dailyGoal": 2,
            "dailyChecks": {},
            "completedDates": []
        }"#;
        let parsed: AppData = serde_json::from_str(legacy).unwrap();
        assert_eq!(parsed.daily_goal, 2);
        assert_eq!(parsed.settings, AppSettings::default());
        assert_eq!(parsed.settings.language, "uk");
        assert!(parsed.settings.sound_enabled);
        assert!(!parsed.settings.notifications_enabled);
        assert_eq!(parsed.settings.notification_interval_minutes, 120);
        assert_eq!(parsed.settings.theme, "dark");
        assert!(!parsed.settings.onboarding_completed);
    }

    #[test]
    fn default_when_missing() {
        let path = std::env::temp_dir().join("examstreak_nonexistent_file_12345.json");
        let _ = fs::remove_file(&path);
        let loaded = load_data_from_path(&path).unwrap();
        assert_eq!(loaded, AppData::default());
        assert_eq!(loaded.daily_goal, 1);
    }
}
