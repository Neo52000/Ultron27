use serde::{Deserialize, Serialize};

pub const MAX_MESSAGE_UTF16: usize = 12000;
pub const MAX_CHAT_MESSAGES: usize = 10;
pub const MAX_HISTORY_MESSAGES: usize = 100;
pub const MAX_PROJECT_NAME_UTF16: usize = 80;
pub const MAX_PROJECT_NOTE_UTF16: usize = 2000;

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct Message {
    pub role: String,
    pub content: String,
}

fn utf16_len(s: &str) -> usize {
    s.encode_utf16().count()
}

fn message_ok(m: &Message) -> bool {
    matches!(m.role.as_str(), "user" | "assistant")
        && !m.content.trim().is_empty()
        && utf16_len(&m.content) <= MAX_MESSAGE_UTF16
}

/// Nom de modèle accepté : caractères sûrs uniquement, jamais de modèle cloud.
pub fn model_allowed(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 200
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"._:/-".contains(&b))
        && !s.to_ascii_lowercase().contains("cloud")
}

/// Vérifie une requête de chat : modèle, 1 à 10 messages, le dernier venant de l'utilisateur.
pub fn validate_chat(model: &str, messages: &[Message]) -> Result<(), String> {
    if !model_allowed(model)
        || messages.is_empty()
        || messages.len() > MAX_CHAT_MESSAGES
        || messages.last().map(|m| m.role.as_str()) != Some("user")
        || !messages.iter().all(message_ok)
    {
        return Err("Requête non autorisée.".into());
    }
    Ok(())
}

pub fn valid_history(messages: &[Message]) -> bool {
    messages.len() <= MAX_HISTORY_MESSAGES && messages.iter().all(message_ok)
}

/// Normalise (trim) et valide un projet.
pub fn validate_project(name: &str, note: &str) -> Result<(String, String), String> {
    let n = name.trim();
    let t = note.trim();
    if n.is_empty()
        || utf16_len(n) > MAX_PROJECT_NAME_UTF16
        || utf16_len(t) > MAX_PROJECT_NOTE_UTF16
    {
        return Err("Projet invalide.".into());
    }
    Ok((n.to_string(), t.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn m(role: &str, content: &str) -> Message {
        Message {
            role: role.into(),
            content: content.into(),
        }
    }

    #[test]
    fn modeles_acceptes() {
        for s in ["qwen2.5:3b", "llama3.2", "hf.co/user/model-Q4_K_M:latest"] {
            assert!(model_allowed(s), "{s}");
        }
    }

    #[test]
    fn modeles_refuses() {
        let long = "x".repeat(201);
        for s in [
            "",
            "gpt-cloud",
            "model:Cloud",
            "a b",
            "a;rm",
            "é",
            long.as_str(),
        ] {
            assert!(!model_allowed(s), "{s}");
        }
    }

    #[test]
    fn chat_valide() {
        let msgs = vec![m("user", "a"), m("assistant", "b"), m("user", "c")];
        assert!(validate_chat("qwen2.5:3b", &msgs).is_ok());
    }

    #[test]
    fn chat_refuse_les_cas_limites() {
        assert!(validate_chat("gpt-cloud", &[m("user", "a")]).is_err());
        assert!(validate_chat("ok", &[]).is_err());
        assert!(validate_chat("ok", &[m("assistant", "a")]).is_err());
        assert!(validate_chat("ok", &[m("system", "a"), m("user", "b")]).is_err());
        assert!(validate_chat("ok", &[m("user", "  ")]).is_err());
        assert!(validate_chat("ok", &vec![m("user", "a"); 11]).is_err());
        assert!(validate_chat("ok", &[m("user", &"a".repeat(12001))]).is_err());
        assert!(validate_chat("ok", &vec![m("user", "a"); 10]).is_ok());
    }

    #[test]
    fn longueur_comptee_en_utf16_comme_le_js() {
        // U+1F600 vaut 2 unités UTF-16, comme String.length en JavaScript.
        let limite = "😀".repeat(6000);
        assert!(validate_chat("ok", &[m("user", &limite)]).is_ok());
        let trop = "😀".repeat(6001);
        assert!(validate_chat("ok", &[m("user", &trop)]).is_err());
    }

    #[test]
    fn historique() {
        assert!(valid_history(&[]));
        assert!(valid_history(&vec![m("user", "a"); 100]));
        assert!(!valid_history(&vec![m("user", "a"); 101]));
        assert!(!valid_history(&[m("system", "a")]));
    }

    #[test]
    fn projet_normalise_et_borne() {
        assert_eq!(
            validate_project("  Site ", " test ").unwrap(),
            ("Site".to_string(), "test".to_string())
        );
        assert!(validate_project("", "").is_err());
        assert!(validate_project("   ", "").is_err());
        assert!(validate_project(&"x".repeat(81), "").is_err());
        assert!(validate_project(&"x".repeat(80), "").is_ok());
        assert!(validate_project("ok", &"x".repeat(2001)).is_err());
    }
}
