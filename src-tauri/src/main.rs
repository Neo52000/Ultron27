#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use reqwest::{redirect::Policy, Client};
use rusqlite::Connection;
use serde::Deserialize;
use std::{
    path::PathBuf,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{ipc::Channel, Manager, State};
mod audit;
mod briefing;
mod memory;
mod permissions;
mod spend_guard;
mod store;
mod stream;
mod tts;
mod validate;
mod voice;
use store::Project;
use validate::{model_allowed, validate_chat, Message};

struct Database(PathBuf);

/// Point de passage unique vers Ollama : seule la machine locale est autorisée.
fn ollama_url(path: &str) -> Result<String, String> {
    let url = format!("http://127.0.0.1:11434{path}");
    if spend_guard::endpoint_allowed(&url) {
        Ok(url)
    } else {
        Err("Adresse non autorisée.".into())
    }
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

/// Journalise une action. Une erreur de journal ne bloque jamais l'action elle-même.
fn log(state: &Database, cap: &str, action: &str, outcome: &str, detail: &str) {
    if let Ok(c) = db(state) {
        let _ = audit::record(&c, now(), "ui", cap, action, outcome, detail);
    }
}

fn outcome<T>(r: &Result<T, String>) -> &'static str {
    if r.is_ok() {
        "ok"
    } else {
        "erreur"
    }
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
    store::list_projects(&db(&state)?)
}
#[tauri::command]
fn add_project(state: State<'_, Database>, name: String, note: String) -> Result<(), String> {
    let c = db(&state)?;
    permissions::require(&c, "projects_write", false)?;
    let r = store::add_project(&c, &name, &note);
    log(&state, "projects_write", "add_project", outcome(&r), "");
    r
}
#[tauri::command]
fn delete_project(state: State<'_, Database>, id: i64) -> Result<(), String> {
    let c = db(&state)?;
    permissions::require(&c, "projects_write", false)?;
    let r = store::delete_project(&c, id).and_then(|_| memory::purge_project(&c, id));
    log(
        &state,
        "projects_write",
        "delete_project",
        outcome(&r),
        &format!("id={id}"),
    );
    r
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
        .get(ollama_url("/api/tags")?)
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
    state: State<'_, Database>,
    model: String,
    messages: Vec<Message>,
    on_chunk: Channel<String>,
) -> Result<String, String> {
    permissions::require(&db(&state)?, "chat_local", false)?;
    let r = chat_inner(&model, &messages, &on_chunk).await;
    log(
        &state,
        "chat_local",
        "chat",
        outcome(&r),
        &format!("modele={model} messages={}", messages.len()),
    );
    r
}
async fn chat_inner(
    model: &str,
    messages: &[Message],
    on_chunk: &Channel<String>,
) -> Result<String, String> {
    validate_chat(model, messages)?;
    let c = client()?;
    if !tags(&c).await?.iter().any(|m| m == model) {
        return Err("Modèle local non détecté ou non autorisé.".into());
    }
    let mut r = c
        .post(ollama_url("/api/chat")?)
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
    let c = db(&state)?;
    permissions::require(&c, "history_write", false)?;
    let r = store::save_history(&c, &messages);
    log(
        &state,
        "history_write",
        "save_history",
        outcome(&r),
        &format!("messages={}", messages.len()),
    );
    r
}
#[tauri::command]
fn load_history(state: State<'_, Database>) -> Result<Vec<Message>, String> {
    store::load_history(&db(&state)?)
}
#[tauri::command]
fn delete_history(state: State<'_, Database>) -> Result<(), String> {
    let c = db(&state)?;
    permissions::require(&c, "history_write", false)?;
    let r = store::delete_history(&c);
    log(&state, "history_write", "delete_history", outcome(&r), "");
    r
}
#[tauri::command]
fn list_permissions(
    state: State<'_, Database>,
) -> Result<Vec<permissions::PermissionView>, String> {
    permissions::list(&db(&state)?)
}
#[tauri::command]
fn set_permission(
    state: State<'_, Database>,
    id: String,
    granted: bool,
    confirmed: bool,
) -> Result<(), String> {
    let r = permissions::set_granted(&db(&state)?, &id, granted, confirmed);
    let action = if granted { "grant" } else { "revoke" };
    log(&state, &id, action, outcome(&r), "");
    r
}
#[tauri::command]
fn list_audit(state: State<'_, Database>, limit: usize) -> Result<Vec<audit::Entry>, String> {
    audit::recent(&db(&state)?, limit)
}
#[tauri::command]
fn verify_audit(state: State<'_, Database>) -> Result<usize, String> {
    audit::verify(&db(&state)?)
}
#[tauri::command]
fn add_memory(state: State<'_, Database>, project_id: i64, content: String) -> Result<i64, String> {
    let c = db(&state)?;
    permissions::require(&c, "projects_write", false)?;
    let r = memory::add(&c, project_id, &content, now());
    log(
        &state,
        "projects_write",
        "add_memory",
        outcome(&r),
        &format!("projet={project_id}"),
    );
    r
}
#[tauri::command]
fn list_memories(
    state: State<'_, Database>,
    project_id: i64,
    limit: usize,
) -> Result<Vec<memory::Memory>, String> {
    memory::list(&db(&state)?, project_id, limit)
}
#[tauri::command]
fn search_memories(
    state: State<'_, Database>,
    project_id: i64,
    query: String,
) -> Result<Vec<memory::Memory>, String> {
    memory::search(&db(&state)?, project_id, &query, 50)
}
#[tauri::command]
fn delete_memory(state: State<'_, Database>, project_id: i64, id: i64) -> Result<(), String> {
    let c = db(&state)?;
    permissions::require(&c, "projects_write", false)?;
    let r = memory::delete(&c, project_id, id);
    log(
        &state,
        "projects_write",
        "delete_memory",
        outcome(&r),
        &format!("projet={project_id}"),
    );
    r
}
#[tauri::command]
fn get_briefing(state: State<'_, Database>) -> Result<briefing::Briefing, String> {
    briefing::build(&db(&state)?, now())
}
#[tauri::command]
fn get_budget(state: State<'_, Database>) -> Result<i64, String> {
    spend_guard::budget_cents(&db(&state)?)
}
#[tauri::command]
fn set_budget(state: State<'_, Database>, cents: i64, confirmed: bool) -> Result<(), String> {
    let r = spend_guard::set_budget_cents(&db(&state)?, cents, confirmed);
    log(
        &state,
        "budget",
        "set_budget",
        outcome(&r),
        &format!("centimes={cents}"),
    );
    r
}
#[tauri::command]
async fn speak(state: State<'_, Database>, text: String) -> Result<Vec<u8>, String> {
    permissions::require(&db(&state)?, "voice_speak", false)?;
    let r = speak_inner(&state.0, &text).await;
    log(
        &state,
        "voice_speak",
        "speak",
        outcome(&r),
        &format!("caracteres={}", text.chars().count()),
    );
    r
}
async fn speak_inner(db_path: &std::path::Path, text: &str) -> Result<Vec<u8>, String> {
    let text = tts::validate_text(text)?;
    if !spend_guard::endpoint_allowed(tts::TTS_URL) {
        return Err("Adresse non autorisée.".into());
    }
    let token_path = db_path
        .parent()
        .ok_or("Dossier de données introuvable.")?
        .join("tts.token");
    let token = voice::parse_token(&std::fs::read_to_string(token_path).map_err(|_| {
        "Service de synthèse vocale non démarré : jeton introuvable. Lance services/tts/server.py."
            .to_string()
    })?)?;
    let resp = client()?
        .post(tts::TTS_URL)
        .header("Authorization", format!("Bearer {token}"))
        .header("Content-Type", "application/json")
        .body(tts::request_body(&text))
        .send()
        .await
        .map_err(|_| "Service de synthèse vocale indisponible. Lance-le d'abord.".to_string())?;
    if !resp.status().is_success() {
        return Err("Le service de synthèse vocale a refusé la demande.".into());
    }
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
    tts::validate_audio(&bytes)?;
    Ok(bytes.to_vec())
}
#[tauri::command]
async fn transcribe(state: State<'_, Database>, wav: Vec<u8>) -> Result<String, String> {
    // L'appui sur le bouton « parler » vaut confirmation de cette écoute.
    permissions::require(&db(&state)?, "voice_listen", true)?;
    let r = transcribe_inner(&state.0, &wav).await;
    log(
        &state,
        "voice_listen",
        "transcribe",
        outcome(&r),
        &format!("octets={}", wav.len()),
    );
    r
}
async fn transcribe_inner(db_path: &std::path::Path, wav: &[u8]) -> Result<String, String> {
    voice::validate_wav(wav)?;
    if !spend_guard::endpoint_allowed(voice::STT_URL) {
        return Err("Adresse non autorisée.".into());
    }
    let token_path = db_path
        .parent()
        .ok_or("Dossier de données introuvable.")?
        .join("stt.token");
    let token = voice::parse_token(&std::fs::read_to_string(token_path).map_err(|_| {
        "Service vocal non démarré : jeton introuvable. Lance services/stt/server.py.".to_string()
    })?)?;
    let resp = client()?
        .post(voice::STT_URL)
        .header("Authorization", format!("Bearer {token}"))
        .body(wav.to_vec())
        .send()
        .await
        .map_err(|_| {
            "Service de reconnaissance vocale indisponible. Lance-le d'abord.".to_string()
        })?;
    let body = resp.text().await.map_err(|e| e.to_string())?;
    voice::parse_response(&body)
}
fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let path = app.path().app_data_dir()?;
            std::fs::create_dir_all(&path)?;
            let file = path.join("ultron27.sqlite3");
            let c = Connection::open(&file)?;
            store::init(&c)?;
            permissions::init(&c)?;
            audit::init(&c)?;
            spend_guard::init(&c)?;
            memory::init(&c)?;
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
            delete_history,
            list_permissions,
            set_permission,
            list_audit,
            verify_audit,
            add_memory,
            list_memories,
            search_memories,
            delete_memory,
            get_briefing,
            get_budget,
            set_budget,
            transcribe,
            speak
        ])
        .run(tauri::generate_context!())
        .expect("Impossible de démarrer ULTRON27");
}
