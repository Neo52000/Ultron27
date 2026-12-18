#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use reqwest::{redirect::Policy, Client};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::{path::PathBuf, time::Duration};
use tauri::{ipc::Channel, Manager, State};
mod stream;
struct Database(PathBuf);
#[derive(Serialize)]
struct Project {
    id: i64,
    name: String,
    note: String,
}
#[derive(Serialize, Deserialize)]
struct Message {
    role: String,
    content: String,
}
#[derive(Deserialize)]
struct Tag {
    name: String,
    #[serde(default)]
    remote_host: Option<String>,
    #[serde(default)]
    remote_model: Option<String>,
}
#[derive(Deserialize)]
struct Tags {
    models: Vec<Tag>,
}
fn db(state: &Database) -> Result<Connection, String> {
    let c = Connection::open(&state.0).map_err(|e| e.to_string())?;
    c.busy_timeout(Duration::from_secs(3))
        .map_err(|e| e.to_string())?;
    Ok(c)
}
#[tauri::command]
fn list_projects(state: State<'_, Database>) -> Result<Vec<Project>, String> {
    let c = db(&state)?;
    let mut s = c
        .prepare("SELECT id,name,note FROM projects ORDER BY id DESC")
        .map_err(|e| e.to_string())?;
    let rows = s
        .query_map([], |r| {
            Ok(Project {
                id: r.get(0)?,
                name: r.get(1)?,
                note: r.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}
#[tauri::command]
fn add_project(state: State<'_, Database>, name: String, note: String) -> Result<(), String> {
    let n = name.trim();
    let t = note.trim();
    if n.is_empty() || n.encode_utf16().count() > 80 || t.encode_utf16().count() > 2000 {
        return Err("Projet invalide.".into());
    }
    db(&state)?
        .execute(
            "INSERT INTO projects(name,note) VALUES (?1,?2)",
            params![n, t],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[tauri::command]
fn delete_project(state: State<'_, Database>, id: i64) -> Result<(), String> {
    db(&state)?
        .execute("DELETE FROM projects WHERE id=?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}
fn client() -> Result<Client, String> {
    Client::builder()
        .no_proxy()
        .redirect(Policy::none())
        .connect_timeout(Duration::from_secs(3))
        .read_timeout(Duration::from_secs(300))
        .build()
        .map_err(|e| e.to_string())
}
fn model_allowed(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 200
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._:/-".contains(&b))
        && !s.to_ascii_lowercase().contains("cloud")
}
async fn tags(c: &Client) -> Result<Vec<String>, String> {
    let r = c
        .get("http://127.0.0.1:11434/api/tags")
        .send()
        .await
        .map_err(|_| "Ollama local indisponible. Démarrez Ollama.".to_string())?
        .error_for_status()
        .map_err(|e| e.to_string())?;
    let t: Tags = r.json().await.map_err(|e| e.to_string())?;
    Ok(t.models
        .into_iter()
        .filter(|m| {
            model_allowed(&m.name)
                && m.remote_host.as_deref().unwrap_or("").is_empty()
                && m.remote_model.as_deref().unwrap_or("").is_empty()
        })
        .map(|m| m.name)
        .collect())
}
#[tauri::command]
async fn list_models() -> Result<Vec<String>, String> {
    tags(&client()?).await
}
#[tauri::command]
async fn chat(
    model: String,
    messages: Vec<Message>,
    on_chunk: Channel<String>,
) -> Result<String, String> {
    if !model_allowed(&model)
        || messages.is_empty()
        || messages.len() > 10
        || messages.last().map(|m| m.role.as_str()) != Some("user")
        || messages.iter().any(|m| {
            !matches!(m.role.as_str(), "user" | "assistant")
                || m.content.trim().is_empty()
                || m.content.encode_utf16().count() > 12000
        })
    {
        return Err("Requête non autorisée.".into());
    }
    let c = client()?;
    if !tags(&c).await?.contains(&model) {
        return Err("Modèle local non détecté ou non autorisé.".into());
    }
    let mut r = c
        .post("http://127.0.0.1:11434/api/chat")
        .json(&serde_json::json!({"model":model,"messages":messages,"stream":true,"options":{"num_predict":2048}}))
        .send()
        .await
        .map_err(|e| e.to_string())?
        .error_for_status()
        .map_err(|e| e.to_string())?;
    let mut buf: Vec<u8> = Vec::new();
    let mut full = String::new();
    while let Some(chunk) = r.chunk().await.map_err(|e| e.to_string())? {
        buf.extend_from_slice(&chunk);
        for line in stream::drain_lines(&mut buf) {
            if let Some(text) = stream::parse_line(&line)? {
                full.push_str(&text);
                on_chunk.send(text).map_err(|e| e.to_string())?;
            }
        }
    }
    if let Some(text) = stream::parse_line(&buf)? {
        full.push_str(&text);
        on_chunk.send(text).map_err(|e| e.to_string())?;
    }
    if full.is_empty() {
        return Err("Réponse vide du modèle.".into());
    }
    Ok(full)
}
fn valid_history(messages: &[Message]) -> bool {
    messages.len() <= 100
        && messages.iter().all(|m| {
            matches!(m.role.as_str(), "user" | "assistant")
                && !m.content.trim().is_empty()
                && m.content.encode_utf16().count() <= 12000
        })
}
#[tauri::command]
fn save_history(state: State<'_, Database>, messages: Vec<Message>) -> Result<(), String> {
    if !valid_history(&messages) {
        return Err("Historique invalide ou trop long.".into());
    }
    let json = serde_json::to_string(&messages).map_err(|e| e.to_string())?;
    db(&state)?.execute("INSERT INTO chat_snapshot(id, payload) VALUES(1, ?1) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",params![json]).map_err(|e|e.to_string())?;
    Ok(())
}
#[tauri::command]
fn load_history(state: State<'_, Database>) -> Result<Vec<Message>, String> {
    use rusqlite::OptionalExtension;
    let c = db(&state)?;
    let payload: Option<String> = c
        .query_row("SELECT payload FROM chat_snapshot WHERE id=1", [], |r| {
            r.get(0)
        })
        .optional()
        .map_err(|e| e.to_string())?;
    match payload {
        Some(json) => {
            let messages: Vec<Message> = serde_json::from_str(&json).map_err(|e| e.to_string())?;
            if !valid_history(&messages) {
                return Err("Sauvegarde invalide.".into());
            }
            Ok(messages)
        }
        None => Ok(Vec::new()),
    }
}
#[tauri::command]
fn delete_history(state: State<'_, Database>) -> Result<(), String> {
    db(&state)?
        .execute("DELETE FROM chat_snapshot WHERE id=1", [])
        .map_err(|e| e.to_string())?;
    Ok(())
}
fn main() {
    tauri::Builder::default().setup(|app|{let path=app.path().app_data_dir()?;std::fs::create_dir_all(&path)?;let file=path.join("ultron27.sqlite3");let c=Connection::open(&file)?;c.execute_batch("CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY,name TEXT NOT NULL,note TEXT NOT NULL); CREATE TABLE IF NOT EXISTS chat_snapshot(id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL);")?;app.manage(Database(file));Ok(())}).invoke_handler(tauri::generate_handler![list_projects,add_project,delete_project,list_models,chat,save_history,load_history,delete_history]).run(tauri::generate_context!()).expect("Impossible de démarrer ULTRON27");
}
