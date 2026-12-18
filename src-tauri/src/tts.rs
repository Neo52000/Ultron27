pub const TTS_URL: &str = "http://127.0.0.1:8766/speak";
pub const MAX_TEXT_CHARS: usize = 2000;
pub const MAX_AUDIO_BYTES: usize = 20_000_000;

/// Texte à lire : non vide, 2000 caractères au plus, sans caractère de contrôle (sauf saut de ligne).
pub fn validate_text(t: &str) -> Result<String, String> {
    let t = t.trim();
    if t.is_empty() {
        return Err("Texte vide.".into());
    }
    if t.chars().count() > MAX_TEXT_CHARS {
        return Err("Texte trop long (2000 caractères maximum).".into());
    }
    if t.chars().any(|c| c.is_control() && c != '\n' && c != '\t') {
        return Err("Caractères de contrôle refusés.".into());
    }
    Ok(t.to_string())
}

/// Corps JSON de la requête, construit par serde pour éviter toute injection.
pub fn request_body(text: &str) -> String {
    serde_json::json!({ "text": text }).to_string()
}

/// L'audio reçu doit être un WAV plausible et de taille raisonnable.
pub fn validate_audio(b: &[u8]) -> Result<(), String> {
    if b.len() > MAX_AUDIO_BYTES {
        return Err("Audio trop volumineux.".into());
    }
    if b.len() < 44 || &b[0..4] != b"RIFF" || &b[8..12] != b"WAVE" {
        return Err("Réponse audio invalide.".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn texte_valide() {
        assert_eq!(
            validate_text("  Bonjour\nmonde ").unwrap(),
            "Bonjour\nmonde"
        );
    }

    #[test]
    fn texte_refuse() {
        assert!(validate_text("   ").is_err());
        assert!(validate_text(&"a".repeat(2001)).is_err());
        assert!(validate_text(&"a".repeat(2000)).is_ok());
        assert!(validate_text("ab\u{0}cd").is_err());
        assert!(validate_text("ab\u{1b}[31m").is_err());
    }

    #[test]
    fn longueur_comptee_en_caracteres() {
        assert!(validate_text(&"é".repeat(2000)).is_ok());
        assert!(validate_text(&"é".repeat(2001)).is_err());
    }

    #[test]
    fn corps_json_echappe() {
        let b = request_body("a\"b\\c\nd");
        let v: serde_json::Value = serde_json::from_str(&b).unwrap();
        assert_eq!(v["text"], "a\"b\\c\nd");
    }

    #[test]
    fn audio() {
        let mut ok = vec![0u8; 100];
        ok[0..4].copy_from_slice(b"RIFF");
        ok[8..12].copy_from_slice(b"WAVE");
        assert!(validate_audio(&ok).is_ok());
        assert!(validate_audio(b"RIFF").is_err());
        assert!(validate_audio(&vec![0u8; 100]).is_err());
        let mut big = vec![0u8; MAX_AUDIO_BYTES + 1];
        big[0..4].copy_from_slice(b"RIFF");
        big[8..12].copy_from_slice(b"WAVE");
        assert!(validate_audio(&big).is_err());
    }
}
