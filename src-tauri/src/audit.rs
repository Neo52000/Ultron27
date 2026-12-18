use rusqlite::{params, Connection};
use serde::Serialize;
use sha2::{Digest, Sha256};

const GENESIS: &str = "0000000000000000000000000000000000000000000000000000000000000000";
const MAX_DETAIL_CHARS: usize = 300;

#[derive(Serialize, Debug, PartialEq)]
pub struct Entry {
    pub id: i64,
    pub ts: i64,
    pub actor: String,
    pub capability: String,
    pub action: String,
    pub outcome: String,
    pub detail: String,
}

fn err(e: rusqlite::Error) -> String {
    e.to_string()
}

pub fn init(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch(
        "CREATE TABLE IF NOT EXISTS audit_log(\
            id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, actor TEXT NOT NULL, capability TEXT NOT NULL, \
            action TEXT NOT NULL, outcome TEXT NOT NULL, detail TEXT NOT NULL, \
            prev_hash TEXT NOT NULL, hash TEXT NOT NULL);",
    )
}

fn clean(s: &str, max: usize) -> String {
    s.chars()
        .map(|ch| if ch.is_control() { ' ' } else { ch })
        .take(max)
        .collect()
}

fn digest(
    prev: &str,
    ts: i64,
    actor: &str,
    cap: &str,
    action: &str,
    outcome: &str,
    detail: &str,
) -> String {
    let mut h = Sha256::new();
    h.update(format!("{prev}|{ts}|{actor}|{cap}|{action}|{outcome}|{detail}").as_bytes());
    format!("{:x}", h.finalize())
}

/// Ajoute une entrée chaînée par hachage. Ne jamais y mettre de texte de conversation ni de secret.
pub fn record(
    c: &Connection,
    ts: i64,
    actor: &str,
    capability: &str,
    action: &str,
    outcome: &str,
    detail: &str,
) -> Result<(), String> {
    let actor = clean(actor, 40);
    let capability = clean(capability, 40);
    let action = clean(action, 80);
    let outcome = clean(outcome, 20);
    let detail = clean(detail, MAX_DETAIL_CHARS);
    let prev: String = c
        .query_row(
            "SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| GENESIS.to_string());
    let hash = digest(&prev, ts, &actor, &capability, &action, &outcome, &detail);
    c.execute(
        "INSERT INTO audit_log(ts,actor,capability,action,outcome,detail,prev_hash,hash) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)",
        params![ts, actor, capability, action, outcome, detail, prev, hash],
    )
    .map_err(err)?;
    Ok(())
}

/// Recalcule toute la chaîne. Renvoie le nombre d'entrées, ou l'identifiant de la première entrée altérée.
pub fn verify(c: &Connection) -> Result<usize, String> {
    let mut s = c
        .prepare("SELECT id,ts,actor,capability,action,outcome,detail,prev_hash,hash FROM audit_log ORDER BY id ASC")
        .map_err(err)?;
    let mut rows = s.query([]).map_err(err)?;
    let mut prev = GENESIS.to_string();
    let mut n = 0usize;
    while let Some(r) = rows.next().map_err(err)? {
        let id: i64 = r.get(0).map_err(err)?;
        let stored_prev: String = r.get(7).map_err(err)?;
        let stored_hash: String = r.get(8).map_err(err)?;
        let expected = digest(
            &prev,
            r.get(1).map_err(err)?,
            &r.get::<_, String>(2).map_err(err)?,
            &r.get::<_, String>(3).map_err(err)?,
            &r.get::<_, String>(4).map_err(err)?,
            &r.get::<_, String>(5).map_err(err)?,
            &r.get::<_, String>(6).map_err(err)?,
        );
        if stored_prev != prev || stored_hash != expected {
            return Err(format!("Journal altéré à l'entrée {id}."));
        }
        prev = stored_hash;
        n += 1;
    }
    Ok(n)
}

pub fn recent(c: &Connection, limit: usize) -> Result<Vec<Entry>, String> {
    let limit = limit.clamp(1, 200) as i64;
    let mut s = c
        .prepare("SELECT id,ts,actor,capability,action,outcome,detail FROM audit_log ORDER BY id DESC LIMIT ?1")
        .map_err(err)?;
    let rows = s
        .query_map(params![limit], |r| {
            Ok(Entry {
                id: r.get(0)?,
                ts: r.get(1)?,
                actor: r.get(2)?,
                capability: r.get(3)?,
                action: r.get(4)?,
                outcome: r.get(5)?,
                detail: r.get(6)?,
            })
        })
        .map_err(err)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(err)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn base() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        init(&c).unwrap();
        c
    }

    #[test]
    fn journal_vide_valide() {
        assert_eq!(verify(&base()).unwrap(), 0);
    }

    #[test]
    fn chaine_valide_apres_plusieurs_entrees() {
        let c = base();
        for i in 0..5 {
            record(
                &c,
                1000 + i,
                "ui",
                "chat_local",
                "chat",
                "ok",
                "modele=qwen",
            )
            .unwrap();
        }
        assert_eq!(verify(&c).unwrap(), 5);
    }

    #[test]
    fn modification_detectee() {
        let c = base();
        record(&c, 1, "ui", "a", "x", "ok", "d1").unwrap();
        record(&c, 2, "ui", "a", "y", "ok", "d2").unwrap();
        record(&c, 3, "ui", "a", "z", "ok", "d3").unwrap();
        c.execute("UPDATE audit_log SET outcome='ok-modifie' WHERE id=2", [])
            .unwrap();
        let e = verify(&c).unwrap_err();
        assert!(e.contains('2'), "{e}");
    }

    #[test]
    fn suppression_detectee() {
        let c = base();
        for i in 0..3 {
            record(&c, i, "ui", "a", "x", "ok", "").unwrap();
        }
        c.execute("DELETE FROM audit_log WHERE id=2", []).unwrap();
        assert!(verify(&c).is_err());
    }

    #[test]
    fn detail_borne_et_nettoye() {
        let c = base();
        let long = format!("a\nb\u{7}{}", "x".repeat(1000));
        record(&c, 1, "ui", "a", "x", "ok", &long).unwrap();
        let e = &recent(&c, 1).unwrap()[0];
        assert_eq!(e.detail.chars().count(), 300);
        assert!(!e.detail.contains('\n'));
        assert_eq!(verify(&c).unwrap(), 1);
    }

    #[test]
    fn plus_recent_en_premier_et_limite_bornee() {
        let c = base();
        for i in 0..3 {
            record(&c, i, "ui", "a", &format!("act{i}"), "ok", "").unwrap();
        }
        let l = recent(&c, 2).unwrap();
        assert_eq!(l.len(), 2);
        assert_eq!(l[0].action, "act2");
        assert_eq!(recent(&c, 0).unwrap().len(), 1, "limite minimale de 1");
        assert_eq!(recent(&c, 100000).unwrap().len(), 3);
    }
}
