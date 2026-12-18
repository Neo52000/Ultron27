use crate::{audit, memory, spend_guard, store};
use rusqlite::{params, Connection};
use serde::Serialize;

const DAY: i64 = 86400;
const MONTH: i64 = 30 * DAY;

#[derive(Serialize, Debug, PartialEq)]
pub struct ProjectNotes {
    pub project: String,
    pub notes: Vec<String>,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Briefing {
    pub projects: usize,
    pub latest_projects: Vec<String>,
    pub notes: Vec<ProjectNotes>,
    pub actions_24h: i64,
    pub errors_24h: i64,
    pub budget_cents: i64,
    pub spent_cents_30d: i64,
    pub journal_intact: bool,
    pub text: String,
}

fn err(e: rusqlite::Error) -> String {
    e.to_string()
}

fn short(s: &str, max: usize) -> String {
    let t: String = s.chars().take(max).collect();
    if s.chars().count() > max {
        format!("{t}…")
    } else {
        t
    }
}

/// Briefing construit uniquement avec des données locales. Rien n'est envoyé nulle part.
pub fn build(c: &Connection, now: i64) -> Result<Briefing, String> {
    let projects = store::list_projects(c)?;
    let latest_projects: Vec<String> = projects.iter().take(3).map(|p| p.name.clone()).collect();
    let mut notes = Vec::new();
    for p in projects.iter().take(3) {
        let items: Vec<String> = memory::list(c, p.id, 2)?
            .into_iter()
            .map(|m| short(&m.content, 120))
            .collect();
        if !items.is_empty() {
            notes.push(ProjectNotes {
                project: p.name.clone(),
                notes: items,
            });
        }
    }
    let since = now - DAY;
    let actions_24h: i64 = c
        .query_row(
            "SELECT COUNT(*) FROM audit_log WHERE ts>=?1",
            params![since],
            |r| r.get(0),
        )
        .map_err(err)?;
    let errors_24h: i64 = c
        .query_row(
            "SELECT COUNT(*) FROM audit_log WHERE ts>=?1 AND outcome='erreur'",
            params![since],
            |r| r.get(0),
        )
        .map_err(err)?;
    let budget_cents = spend_guard::budget_cents(c)?;
    let spent_cents_30d = spend_guard::spent_since(c, now - MONTH)?;
    let journal_intact = audit::verify(c).is_ok();

    let mut lines = vec![format!(
        "Projets : {} enregistré(s){}.",
        projects.len(),
        if latest_projects.is_empty() {
            String::new()
        } else {
            format!(", derniers : {}", latest_projects.join(", "))
        }
    )];
    for n in &notes {
        lines.push(format!("Mémoire {} : {}", n.project, n.notes.join(" / ")));
    }
    lines.push(format!(
        "Dernières 24 h : {actions_24h} action(s), {errors_24h} erreur(s)."
    ));
    lines.push(format!(
        "Budget : {budget_cents} centime(s) autorisé(s), {spent_cents_30d} dépensé(s) sur 30 jours."
    ));
    lines.push(if journal_intact {
        "Journal des actions : intact.".to_string()
    } else {
        "Journal des actions : ALTÉRATION DÉTECTÉE, vérifie le fichier.".to_string()
    });
    Ok(Briefing {
        projects: projects.len(),
        latest_projects,
        notes,
        actions_24h,
        errors_24h,
        budget_cents,
        spent_cents_30d,
        journal_intact,
        text: lines.join("\n"),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn base() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        store::init(&c).unwrap();
        memory::init(&c).unwrap();
        audit::init(&c).unwrap();
        spend_guard::init(&c).unwrap();
        c
    }

    #[test]
    fn briefing_vide() {
        let c = base();
        let b = build(&c, 100_000).unwrap();
        assert_eq!(b.projects, 0);
        assert_eq!(b.actions_24h, 0);
        assert_eq!(b.budget_cents, 0);
        assert!(b.journal_intact);
        assert!(b.text.contains("0 enregistré(s)"));
    }

    #[test]
    fn briefing_avec_donnees() {
        let c = base();
        store::add_project(&c, "Site", "").unwrap();
        let id = store::list_projects(&c).unwrap()[0].id;
        memory::add(&c, id, "Penser au devis", 1).unwrap();
        audit::record(&c, 99_000, "ui", "chat_local", "chat", "ok", "").unwrap();
        audit::record(&c, 99_100, "ui", "chat_local", "chat", "erreur", "").unwrap();
        audit::record(&c, 1, "ui", "chat_local", "chat", "erreur", "").unwrap();
        let b = build(&c, 100_000).unwrap();
        assert_eq!(b.projects, 1);
        assert_eq!(b.actions_24h, 2, "l'entrée ancienne est exclue");
        assert_eq!(b.errors_24h, 1);
        assert!(b.text.contains("Mémoire Site : Penser au devis"));
        assert!(b.text.contains("intact"));
    }

    #[test]
    fn briefing_signale_un_journal_altere() {
        let c = base();
        audit::record(&c, 10, "ui", "a", "x", "ok", "").unwrap();
        c.execute("UPDATE audit_log SET outcome='erreur'", [])
            .unwrap();
        let b = build(&c, 20).unwrap();
        assert!(!b.journal_intact);
        assert!(b.text.contains("ALTÉRATION"));
    }

    #[test]
    fn notes_tronquees_et_limitees_a_trois_projets() {
        let c = base();
        for n in ["A", "B", "C", "D"] {
            store::add_project(&c, n, "").unwrap();
        }
        for p in store::list_projects(&c).unwrap() {
            memory::add(&c, p.id, &"x".repeat(300), 1).unwrap();
        }
        let b = build(&c, 100).unwrap();
        assert_eq!(b.notes.len(), 3);
        assert!(b.notes[0].notes[0].chars().count() <= 121);
    }
}
