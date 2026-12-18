#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use reqwest::{redirect::Policy, Client};
use rusqlite::Connection;
use serde::Deserialize;
use std::{path::PathBuf, time::Duration};
use tauri::{ipc::Channel, Manager, State};
mod store;
mod stream;
mod validate;
use store::Project;
use validate::{model_allowed, validate_chat, Message};

struct Database(PathBuf);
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
    store::list_projects(&db(&state)?)
}
#[tauri::command]
fn add_project(state: State<'_, Database>, name: String, note: String) -> Result<(), String> {
    store::add_project(&db(&state)?, &name, &note)
}
#[tauri::command]
fn delete_project(state: State<'_, Database>, id: i64) -> Result<(), String> {
    store::delete_project(&db(&state)?, id)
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
    validate_chat(&model, &messages)?;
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
#[tauri::command]
fn save_history(state: State<'_, Database>, messages: Vec<Message>) -> Result<(), String> {
    store::save_history(&db(&state)?, &messages)
}
#[tauri::command]
fn load_history(state: State<'_, Database>) -> Result<Vec<Message>, String> {
    store::load_history(&db(&state)?)
}
#[tauri::command]
fn delete_history(state: State<'_, Database>) -> Result<(), String> {
    store::delete_history(&db(&state)?)
}
fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let path = app.path().app_data_dir()?;
            std::fs::create_dir_all(&path)?;
            let file = path.join("ultron27.sqlite3");
            store::init(&Connection::open(&file)?)?;
            app.manage(Database(file));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_projects,
            add_project,
            delete_project,
            list_models,
            chat,
            save_history,
            load_history,
            delete_history
        ])
        .run(tauri::generate_context!())
        .expect("Impossible de démarrer ULTRON27");
}
