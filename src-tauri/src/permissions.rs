use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Risk {
    Low,
    Sensitive,
}

pub struct Cap {
    pub id: &'static str,
    pub label: &'static str,
    pub risk: Risk,
    pub default: bool,
}

/// Liste fermée des permissions. Tout ce qui n'est pas ici est refusé.
pub const CAPS: &[Cap] = &[
    Cap {
        id: "chat_local",
        label: "Conversation avec le modèle local",
        risk: Risk::Low,
        default: true,
    },
    Cap {
        id: "projects_write",
        label: "Modifier le registre des projets",
        risk: Risk::Low,
        default: true,
    },
    Cap {
        id: "history_write",
        label: "Sauvegarder ou supprimer la conversation",
        risk: Risk::Low,
        default: true,
    },
    Cap {
        id: "system_info",
        label: "Lire l'état du PC (processeur, mémoire, disque)",
        risk: Risk::Low,
        default: false,
    },
    Cap {
        id: "voice_listen",
        label: "Écouter le micro (push-to-talk)",
        risk: Risk::Sensitive,
        default: false,
    },
    Cap {
        id: "voice_speak",
        label: "Lire les réponses à voix haute (synthèse locale)",
        risk: Risk::Low,
        default: false,
    },
    Cap {
        id: "remote_access",
        label: "Accès depuis le téléphone (réseau privé)",
        risk: Risk::Sensitive,
        default: false,
    },
    Cap {
        id: "home_control",
        label: "Piloter les équipements autorisés (Home Assistant)",
        risk: Risk::Sensitive,
        default: false,
    },
    Cap {
        id: "agent_run",
        label: "Lancer des agents (Claude Code, Codex)",
        risk: Risk::Sensitive,
        default: false,
    },
];

#[derive(Serialize, Debug, PartialEq)]
pub struct PermissionView {
    pub id: &'static str,
    pub label: &'static str,
    pub risk: Risk,
    pub granted: bool,
}

fn err(e: rusqlite::Error) -> String {
    e.to_string()
}

pub fn find(id: &str) -> Option<&'static Cap> {
    CAPS.iter().find(|c| c.id == id)
}

pub fn init(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch(
        "CREATE TABLE IF NOT EXISTS permissions(id TEXT PRIMARY KEY, granted INTEGER NOT NULL CHECK(granted IN (0,1)));",
    )
}

pub fn is_granted(c: &Connection, id: &str) -> Result<bool, String> {
    let cap = find(id).ok_or("Permission inconnue.")?;
    let stored: Option<i64> = c
        .query_row(
            "SELECT granted FROM permissions WHERE id=?1",
            params![id],
            |r| r.get(0),
        )
        .optional()
        .map_err(err)?;
    Ok(stored.map(|v| v == 1).unwrap_or(cap.default))
}

/// Accorde ou retire une permission. Accorder une permission sensible exige `confirmed`.
pub fn set_granted(c: &Connection, id: &str, granted: bool, confirmed: bool) -> Result<(), String> {
    let cap = find(id).ok_or("Permission inconnue.")?;
    if granted && cap.risk == Risk::Sensitive && !confirmed {
        return Err("Confirmation requise pour une permission sensible.".into());
    }
    c.execute(
        "INSERT INTO permissions(id, granted) VALUES(?1, ?2) ON CONFLICT(id) DO UPDATE SET granted=excluded.granted",
        params![id, granted as i64],
    )
    .map_err(err)?;
    Ok(())
}

/// Contrôle avant une action. Une action sensible exige en plus une confirmation explicite.
pub fn require(c: &Connection, id: &str, confirmed: bool) -> Result<(), String> {
    let cap = find(id).ok_or("Permission inconnue.")?;
    if !is_granted(c, id)? {
        return Err(format!("Permission non accordée : {}.", cap.label));
    }
    if cap.risk == Risk::Sensitive && !confirmed {
        return Err(format!("Confirmation requise : {}.", cap.label));
    }
    Ok(())
}

pub fn list(c: &Connection) -> Result<Vec<PermissionView>, String> {
    CAPS.iter()
        .map(|cap| {
            Ok(PermissionView {
                id: cap.id,
                label: cap.label,
                risk: cap.risk,
                granted: is_granted(c, cap.id)?,
            })
        })
        .collect()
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
    fn valeurs_par_defaut() {
        let c = base();
        assert!(is_granted(&c, "chat_local").unwrap());
        assert!(is_granted(&c, "projects_write").unwrap());
        assert!(!is_granted(&c, "voice_listen").unwrap());
        assert!(!is_granted(&c, "voice_speak").unwrap());
        assert!(!is_granted(&c, "home_control").unwrap());
        assert!(!is_granted(&c, "agent_run").unwrap());
        assert!(!is_granted(&c, "remote_access").unwrap());
    }

    #[test]
    fn permission_inconnue_refusee() {
        let c = base();
        assert!(is_granted(&c, "shell_exec").is_err());
        assert!(set_granted(&c, "shell_exec", true, true).is_err());
        assert!(require(&c, "", true).is_err());
    }

    #[test]
    fn permission_sensible_demande_confirmation_pour_etre_accordee() {
        let c = base();
        assert!(set_granted(&c, "voice_listen", true, false).is_err());
        assert!(!is_granted(&c, "voice_listen").unwrap());
        set_granted(&c, "voice_listen", true, true).unwrap();
        assert!(is_granted(&c, "voice_listen").unwrap());
    }

    #[test]
    fn retirer_une_permission_ne_demande_pas_confirmation() {
        let c = base();
        set_granted(&c, "chat_local", false, false).unwrap();
        assert!(!is_granted(&c, "chat_local").unwrap());
        assert!(require(&c, "chat_local", false).is_err());
    }

    #[test]
    fn action_sensible_exige_accord_et_confirmation_a_chaque_fois() {
        let c = base();
        assert!(require(&c, "agent_run", true).is_err(), "non accordée");
        set_granted(&c, "agent_run", true, true).unwrap();
        assert!(require(&c, "agent_run", false).is_err(), "pas confirmée");
        assert!(require(&c, "agent_run", true).is_ok());
    }

    #[test]
    fn action_a_faible_risque_n_exige_pas_de_confirmation() {
        let c = base();
        assert!(require(&c, "projects_write", false).is_ok());
    }

    #[test]
    fn liste_complete_et_coherente() {
        let c = base();
        let l = list(&c).unwrap();
        assert_eq!(l.len(), CAPS.len());
        assert!(l.iter().filter(|p| p.granted).count() == 3);
    }

    #[test]
    fn identifiants_uniques() {
        for (i, a) in CAPS.iter().enumerate() {
            assert!(CAPS.iter().skip(i + 1).all(|b| b.id != a.id), "{}", a.id);
        }
    }
}
