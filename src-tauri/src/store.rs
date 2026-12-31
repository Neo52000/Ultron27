use crate::validate::{valid_history, validate_project, Message};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;

#[derive(Serialize, Debug, PartialEq)]
pub struct Project {
    pub id: i64,
    pub name: String,
    pub note: String,
}

fn err(e: rusqlite::Error) -> String {
    e.to_string()
}

pub fn init(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch(
        "CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY,name TEXT NOT NULL,note TEXT NOT NULL); \
         CREATE TABLE IF NOT EXISTS chat_snapshot(id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL);",
    )
}

pub fn list_projects(c: &Connection) -> Result<Vec<Project>, String> {
    let mut s = c
        .prepare("SELECT id,name,note FROM projects ORDER BY id DESC")
        .map_err(err)?;
    let rows = s
        .query_map([], |r| {
            Ok(Project {
                id: r.get(0)?,
                name: r.get(1)?,
                note: r.get(2)?,
            })
        })
        .map_err(err)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(err)
}

pub fn add_project(c: &Connection, name: &str, note: &str) -> Result<(), String> {
    let (n, t) = validate_project(name, note)?;
    c.execute(
        "INSERT INTO projects(name,note) VALUES (?1,?2)",
        params![n, t],
    )
    .map_err(err)?;
    Ok(())
}

pub fn delete_project(c: &Connection, id: i64) -> Result<(), String> {
    c.execute("DELETE FROM projects WHERE id=?1", params![id])
        .map_err(err)?;
    Ok(())
}

pub fn save_history(c: &Connection, messages: &[Message]) -> Result<(), String> {
    if !valid_history(messages) {
        return Err("Historique invalide ou trop long.".into());
    }
    let json = serde_json::to_string(messages).map_err(|e| e.to_string())?;
    c.execute(
        "INSERT INTO chat_snapshot(id, payload) VALUES(1, ?1) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",
        params![json],
    )
    .map_err(err)?;
    Ok(())
}

pub fn load_history(c: &Connection) -> Result<Vec<Message>, String> {
    let payload: Option<String> = c
        .query_row("SELECT payload FROM chat_snapshot WHERE id=1", [], |r| {
            r.get(0)
        })
        .optional()
        .map_err(err)?;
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

pub fn delete_history(c: &Connection) -> Result<(), String> {
    c.execute("DELETE FROM chat_snapshot WHERE id=1", [])
        .map_err(err)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn base() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        init(&c).unwrap();
        c
    }

    fn m(role: &str, content: &str) -> Message {
        Message {
            role: role.into(),
            content: content.into(),
        }
    }

    #[test]
    fn init_est_idempotent() {
        let c = base();
        init(&c).unwrap();
        assert!(list_projects(&c).unwrap().is_empty());
    }

    #[test]
    fn projets_ajout_liste_suppression() {
        let c = base();
        add_project(&c, "  A ", " note ").unwrap();
        add_project(&c, "B", "").unwrap();
        let l = list_projects(&c).unwrap();
        assert_eq!(l.len(), 2);
        assert_eq!(l[0].name, "B", "le plus récent d'abord");
        assert_eq!(l[1].name, "A");
        assert_eq!(l[1].note, "note");
        delete_project(&c, l[0].id).unwrap();
        assert_eq!(list_projects(&c).unwrap().len(), 1);
        delete_project(&c, 9999).unwrap();
    }

    #[test]
    fn projet_invalide_refuse_sans_ecrire() {
        let c = base();
        assert!(add_project(&c, " ", "x").is_err());
        assert!(list_projects(&c).unwrap().is_empty());
    }

    #[test]
    fn injection_sql_traitee_comme_du_texte() {
        let c = base();
        add_project(&c, "a'); DROP TABLE projects;--", "").unwrap();
        assert_eq!(list_projects(&c).unwrap().len(), 1);
    }

    #[test]
    fn historique_aller_retour_et_remplacement() {
        let c = base();
        assert!(load_history(&c).unwrap().is_empty());
        let h1 = vec![m("user", "salut"), m("assistant", "bonjour")];
        save_history(&c, &h1).unwrap();
        assert_eq!(load_history(&c).unwrap(), h1);
        let h2 = vec![m("user", "autre")];
        save_history(&c, &h2).unwrap();
        assert_eq!(load_history(&c).unwrap(), h2, "une seule sauvegarde");
        delete_history(&c).unwrap();
        assert!(load_history(&c).unwrap().is_empty());
    }

    #[test]
    fn historique_invalide_refuse() {
        let c = base();
        assert!(save_history(&c, &[m("system", "x")]).is_err());
        assert!(save_history(&c, &vec![m("user", "x"); 101]).is_err());
    }

    #[test]
    fn sauvegarde_corrompue_refusee_au_chargement() {
        let c = base();
        c.execute(
            "INSERT INTO chat_snapshot(id,payload) VALUES(1,?1)",
            params!["pas du json"],
        )
        .unwrap();
        assert!(load_history(&c).is_err());
        c.execute(
            "UPDATE chat_snapshot SET payload=?1 WHERE id=1",
            params![r#"[{"role":"system","content":"x"}]"#],
        )
        .unwrap();
        assert!(load_history(&c).is_err());
    }
}
