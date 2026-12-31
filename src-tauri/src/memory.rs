use rusqlite::{params, Connection};
use serde::Serialize;

pub const MAX_CONTENT_UTF16: usize = 2000;
pub const MAX_PER_PROJECT: i64 = 500;

#[derive(Serialize, Debug, PartialEq)]
pub struct Memory {
    pub id: i64,
    pub project_id: i64,
    pub content: String,
    pub created_at: i64,
}

fn err(e: rusqlite::Error) -> String {
    e.to_string()
}

pub fn init(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch(
        "CREATE TABLE IF NOT EXISTS memories(id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL); \
         CREATE INDEX IF NOT EXISTS memories_project ON memories(project_id, id);",
    )
}

fn project_exists(c: &Connection, project_id: i64) -> Result<bool, String> {
    c.query_row(
        "SELECT EXISTS(SELECT 1 FROM projects WHERE id=?1)",
        params![project_id],
        |r| r.get(0),
    )
    .map_err(err)
}

pub fn add(c: &Connection, project_id: i64, content: &str, ts: i64) -> Result<i64, String> {
    let text = content.trim();
    if text.is_empty() || text.encode_utf16().count() > MAX_CONTENT_UTF16 {
        return Err("Souvenir invalide.".into());
    }
    if !project_exists(c, project_id)? {
        return Err("Projet introuvable.".into());
    }
    let n: i64 = c
        .query_row(
            "SELECT COUNT(*) FROM memories WHERE project_id=?1",
            params![project_id],
            |r| r.get(0),
        )
        .map_err(err)?;
    if n >= MAX_PER_PROJECT {
        return Err("Mémoire du projet pleine.".into());
    }
    c.execute(
        "INSERT INTO memories(project_id,content,created_at) VALUES(?1,?2,?3)",
        params![project_id, text, ts],
    )
    .map_err(err)?;
    Ok(c.last_insert_rowid())
}

fn rows(s: &mut rusqlite::Statement, p: impl rusqlite::Params) -> Result<Vec<Memory>, String> {
    let it = s
        .query_map(p, |r| {
            Ok(Memory {
                id: r.get(0)?,
                project_id: r.get(1)?,
                content: r.get(2)?,
                created_at: r.get(3)?,
            })
        })
        .map_err(err)?;
    it.collect::<Result<Vec<_>, _>>().map_err(err)
}

/// Les souvenirs d'un seul projet, du plus récent au plus ancien.
pub fn list(c: &Connection, project_id: i64, limit: usize) -> Result<Vec<Memory>, String> {
    let limit = limit.clamp(1, 200) as i64;
    let mut s = c
        .prepare("SELECT id,project_id,content,created_at FROM memories WHERE project_id=?1 ORDER BY id DESC LIMIT ?2")
        .map_err(err)?;
    rows(&mut s, params![project_id, limit])
}

/// Recherche de texte limitée au projet demandé. Les caractères spéciaux de LIKE sont neutralisés.
pub fn search(
    c: &Connection,
    project_id: i64,
    query: &str,
    limit: usize,
) -> Result<Vec<Memory>, String> {
    let q = query.trim();
    if q.is_empty() || q.chars().count() > 100 {
        return Err("Recherche invalide.".into());
    }
    let escaped = q
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_");
    let pattern = format!("%{escaped}%");
    let limit = limit.clamp(1, 200) as i64;
    let mut s = c
        .prepare("SELECT id,project_id,content,created_at FROM memories WHERE project_id=?1 AND content LIKE ?2 ESCAPE '\\' ORDER BY id DESC LIMIT ?3")
        .map_err(err)?;
    rows(&mut s, params![project_id, pattern, limit])
}

/// Supprime un souvenir, uniquement s'il appartient au projet indiqué.
pub fn delete(c: &Connection, project_id: i64, id: i64) -> Result<(), String> {
    let n = c
        .execute(
            "DELETE FROM memories WHERE id=?1 AND project_id=?2",
            params![id, project_id],
        )
        .map_err(err)?;
    if n == 0 {
        return Err("Souvenir introuvable pour ce projet.".into());
    }
    Ok(())
}

pub fn purge_project(c: &Connection, project_id: i64) -> Result<(), String> {
    c.execute(
        "DELETE FROM memories WHERE project_id=?1",
        params![project_id],
    )
    .map_err(err)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store;

    fn base() -> (Connection, i64, i64) {
        let c = Connection::open_in_memory().unwrap();
        store::init(&c).unwrap();
        init(&c).unwrap();
        store::add_project(&c, "A", "").unwrap();
        store::add_project(&c, "B", "").unwrap();
        let l = store::list_projects(&c).unwrap();
        (c, l[1].id, l[0].id)
    }

    #[test]
    fn ajout_liste_ordre() {
        let (c, a, _) = base();
        add(&c, a, " premier ", 1).unwrap();
        add(&c, a, "second", 2).unwrap();
        let l = list(&c, a, 10).unwrap();
        assert_eq!(l.len(), 2);
        assert_eq!(l[0].content, "second");
        assert_eq!(l[1].content, "premier");
    }

    #[test]
    fn cloisonnement_liste_et_recherche() {
        let (c, a, b) = base();
        add(&c, a, "secret du projet A", 1).unwrap();
        add(&c, b, "note du projet B", 2).unwrap();
        assert_eq!(list(&c, a, 10).unwrap().len(), 1);
        assert_eq!(list(&c, b, 10).unwrap().len(), 1);
        assert!(search(&c, b, "secret", 10).unwrap().is_empty());
        assert_eq!(search(&c, a, "secret", 10).unwrap().len(), 1);
    }

    #[test]
    fn suppression_impossible_depuis_un_autre_projet() {
        let (c, a, b) = base();
        let id = add(&c, a, "x", 1).unwrap();
        assert!(delete(&c, b, id).is_err());
        assert_eq!(list(&c, a, 10).unwrap().len(), 1);
        delete(&c, a, id).unwrap();
        assert!(list(&c, a, 10).unwrap().is_empty());
    }

    #[test]
    fn projet_inexistant_et_contenus_invalides() {
        let (c, a, _) = base();
        assert!(add(&c, 9999, "x", 1).is_err());
        assert!(add(&c, a, "   ", 1).is_err());
        assert!(add(&c, a, &"x".repeat(2001), 1).is_err());
        assert!(add(&c, a, &"x".repeat(2000), 1).is_ok());
    }

    #[test]
    fn limite_par_projet() {
        let (c, a, b) = base();
        for i in 0..MAX_PER_PROJECT {
            add(&c, a, "x", i).unwrap();
        }
        assert!(add(&c, a, "x", 0).is_err());
        assert!(
            add(&c, b, "x", 0).is_ok(),
            "l'autre projet n'est pas touché"
        );
    }

    #[test]
    fn caracteres_speciaux_de_recherche_neutralises() {
        let (c, a, _) = base();
        add(&c, a, "100% fiable", 1).unwrap();
        add(&c, a, "abc", 2).unwrap();
        assert_eq!(search(&c, a, "%", 10).unwrap().len(), 1);
        assert_eq!(search(&c, a, "_", 10).unwrap().len(), 0);
        assert!(search(&c, a, "'; DROP TABLE memories;--", 10)
            .unwrap()
            .is_empty());
        assert_eq!(list(&c, a, 10).unwrap().len(), 2);
        assert!(search(&c, a, "  ", 10).is_err());
    }

    #[test]
    fn purge_du_projet() {
        let (c, a, b) = base();
        add(&c, a, "x", 1).unwrap();
        add(&c, b, "y", 1).unwrap();
        purge_project(&c, a).unwrap();
        assert!(list(&c, a, 10).unwrap().is_empty());
        assert_eq!(list(&c, b, 10).unwrap().len(), 1);
    }
}
