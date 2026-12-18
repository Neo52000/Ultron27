use rusqlite::{params, Connection};

const MAX_BUDGET_CENTS: i64 = 1_000_000;

fn err(e: rusqlite::Error) -> String {
    e.to_string()
}

pub fn init(c: &Connection) -> rusqlite::Result<()> {
    c.execute_batch(
        "CREATE TABLE IF NOT EXISTS spend_budget(id INTEGER PRIMARY KEY CHECK(id=1), cents INTEGER NOT NULL CHECK(cents>=0)); \
         CREATE TABLE IF NOT EXISTS spend_ledger(id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, provider TEXT NOT NULL, cents INTEGER NOT NULL CHECK(cents>0));",
    )
}

/// Seules les adresses de la machine locale sont acceptées. Tout le reste est refusé.
pub fn endpoint_allowed(url: &str) -> bool {
    let rest = match url
        .strip_prefix("http://")
        .or_else(|| url.strip_prefix("https://"))
    {
        Some(r) => r,
        None => return false,
    };
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    if authority.is_empty() || authority.contains('@') || authority.contains('\\') {
        return false;
    }
    let (host, port) = if let Some(stripped) = authority.strip_prefix('[') {
        match stripped.split_once(']') {
            Some((h, tail)) => (h, tail.strip_prefix(':')),
            None => return false,
        }
    } else {
        match authority.split_once(':') {
            Some((h, p)) => (h, Some(p)),
            None => (authority, None),
        }
    };
    if let Some(p) = port {
        if p.is_empty() || p.parse::<u16>().is_err() {
            return false;
        }
    }
    matches!(host, "127.0.0.1" | "localhost" | "::1")
}

/// Budget mensuel autorisé, en centimes. Zéro par défaut.
pub fn budget_cents(c: &Connection) -> Result<i64, String> {
    match c.query_row("SELECT cents FROM spend_budget WHERE id=1", [], |r| {
        r.get(0)
    }) {
        Ok(v) => Ok(v),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(0),
        Err(e) => Err(err(e)),
    }
}

/// Fixer un budget supérieur à zéro est une décision sensible : confirmation obligatoire.
pub fn set_budget_cents(c: &Connection, cents: i64, confirmed: bool) -> Result<(), String> {
    if !(0..=MAX_BUDGET_CENTS).contains(&cents) {
        return Err("Budget invalide.".into());
    }
    if cents > 0 && !confirmed {
        return Err("Confirmation requise pour autoriser un budget.".into());
    }
    c.execute(
        "INSERT INTO spend_budget(id,cents) VALUES(1,?1) ON CONFLICT(id) DO UPDATE SET cents=excluded.cents",
        params![cents],
    )
    .map_err(err)?;
    Ok(())
}

pub fn spent_since(c: &Connection, since_ts: i64) -> Result<i64, String> {
    c.query_row(
        "SELECT COALESCE(SUM(cents),0) FROM spend_ledger WHERE ts>=?1",
        params![since_ts],
        |r| r.get(0),
    )
    .map_err(err)
}

/// Autorise une dépense. Gratuit : accepté. Payant : budget suffisant et confirmation, sinon refus.
pub fn authorize(
    c: &Connection,
    provider: &str,
    cents: i64,
    confirmed: bool,
    now: i64,
    window_secs: i64,
) -> Result<(), String> {
    if provider.is_empty()
        || provider.len() > 40
        || !provider
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
    {
        return Err("Fournisseur invalide.".into());
    }
    if cents < 0 {
        return Err("Montant invalide.".into());
    }
    if cents == 0 {
        return Ok(());
    }
    let budget = budget_cents(c)?;
    let spent = spent_since(c, now - window_secs)?;
    if spent + cents > budget {
        return Err(format!(
            "Dépense refusée : budget de {budget} centime(s), déjà dépensé {spent}, demandé {cents}."
        ));
    }
    if !confirmed {
        return Err("Confirmation requise pour une dépense.".into());
    }
    c.execute(
        "INSERT INTO spend_ledger(ts,provider,cents) VALUES(?1,?2,?3)",
        params![now, provider, cents],
    )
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
    const MONTH: i64 = 30 * 86400;

    #[test]
    fn adresses_locales_acceptees() {
        for u in [
            "http://127.0.0.1:11434/api/chat",
            "http://127.0.0.1/api",
            "http://localhost:11434",
            "http://[::1]:11434/api/tags",
        ] {
            assert!(endpoint_allowed(u), "{u}");
        }
    }

    #[test]
    fn adresses_externes_ou_piegees_refusees() {
        for u in [
            "",
            "http://",
            "https://api.openai.com/v1",
            "http://evil.com",
            "http://127.0.0.1.evil.com",
            "http://localhost.evil.com",
            "http://127.0.0.1@evil.com/",
            "http://evil.com@127.0.0.1/",
            "http://127.0.0.1:99999/",
            "http://127.0.0.1:/",
            "ftp://127.0.0.1/",
            "127.0.0.1:11434",
            "http://[::1/",
            "http://0.0.0.0:11434",
            "http://192.168.1.10:11434",
            "http://127.0.0.1\\@evil.com/",
        ] {
            assert!(!endpoint_allowed(u), "{u}");
        }
    }

    #[test]
    fn budget_par_defaut_nul_donc_tout_payant_refuse() {
        let c = base();
        assert_eq!(budget_cents(&c).unwrap(), 0);
        assert!(authorize(&c, "openai", 1, true, 1000, MONTH).is_err());
        assert_eq!(spent_since(&c, 0).unwrap(), 0);
    }

    #[test]
    fn gratuit_toujours_accepte() {
        let c = base();
        assert!(authorize(&c, "ollama", 0, false, 1000, MONTH).is_ok());
    }

    #[test]
    fn depense_exige_budget_et_confirmation() {
        let c = base();
        assert!(set_budget_cents(&c, 500, false).is_err());
        set_budget_cents(&c, 500, true).unwrap();
        assert!(authorize(&c, "api", 100, false, 1000, MONTH).is_err());
        assert!(authorize(&c, "api", 100, true, 1000, MONTH).is_ok());
        assert_eq!(spent_since(&c, 0).unwrap(), 100);
    }

    #[test]
    fn plafond_cumule_respecte() {
        let c = base();
        set_budget_cents(&c, 300, true).unwrap();
        authorize(&c, "api", 200, true, 1000, MONTH).unwrap();
        assert!(authorize(&c, "api", 200, true, 1001, MONTH).is_err());
        authorize(&c, "api", 100, true, 1002, MONTH).unwrap();
        assert!(authorize(&c, "api", 1, true, 1003, MONTH).is_err());
    }

    #[test]
    fn fenetre_glissante() {
        let c = base();
        set_budget_cents(&c, 100, true).unwrap();
        authorize(&c, "api", 100, true, 1000, MONTH).unwrap();
        assert!(authorize(&c, "api", 100, true, 2000, MONTH).is_err());
        assert!(authorize(&c, "api", 100, true, 1000 + MONTH + 1, MONTH).is_ok());
    }

    #[test]
    fn retirer_le_budget_ne_demande_pas_confirmation() {
        let c = base();
        set_budget_cents(&c, 100, true).unwrap();
        set_budget_cents(&c, 0, false).unwrap();
        assert!(authorize(&c, "api", 1, true, 1, MONTH).is_err());
    }

    #[test]
    fn entrees_invalides() {
        let c = base();
        assert!(set_budget_cents(&c, -1, true).is_err());
        assert!(set_budget_cents(&c, MAX_BUDGET_CENTS + 1, true).is_err());
        assert!(authorize(&c, "", 0, true, 1, MONTH).is_err());
        assert!(authorize(&c, "a b", 0, true, 1, MONTH).is_err());
        assert!(authorize(&c, "api", -5, true, 1, MONTH).is_err());
    }
}
