use serde::Deserialize;

#[derive(Deserialize)]
struct Msg {
    content: String,
}

#[derive(Deserialize)]
struct Line {
    #[serde(default)]
    message: Option<Msg>,
    #[serde(default)]
    error: Option<String>,
}

/// Parse une ligne NDJSON renvoyée par Ollama. Renvoie le texte du fragment, s'il y en a un.
pub fn parse_line(raw: &[u8]) -> Result<Option<String>, String> {
    let text = String::from_utf8_lossy(raw);
    let text = text.trim();
    if text.is_empty() {
        return Ok(None);
    }
    let line: Line = serde_json::from_str(text).map_err(|e| e.to_string())?;
    if let Some(err) = line.error {
        return Err(err);
    }
    Ok(line.message.map(|m| m.content).filter(|c| !c.is_empty()))
}

/// Retire du tampon toutes les lignes complètes (terminées par un saut de ligne).
pub fn drain_lines(buf: &mut Vec<u8>) -> Vec<Vec<u8>> {
    let mut lines = Vec::new();
    while let Some(pos) = buf.iter().position(|&b| b == b'\n') {
        lines.push(buf.drain(..=pos).collect());
    }
    lines
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fragment_normal() {
        let l = br#"{"message":{"role":"assistant","content":"Bon"},"done":false}"#;
        assert_eq!(parse_line(l).unwrap(), Some("Bon".to_string()));
    }

    #[test]
    fn ligne_finale_sans_texte() {
        let l = br#"{"message":{"role":"assistant","content":""},"done":true}"#;
        assert_eq!(parse_line(l).unwrap(), None);
    }

    #[test]
    fn ligne_vide_ignoree() {
        assert_eq!(parse_line(b"  \r\n").unwrap(), None);
    }

    #[test]
    fn erreur_ollama_remontee() {
        let l = br#"{"error":"model not found"}"#;
        assert_eq!(parse_line(l).unwrap_err(), "model not found");
    }

    #[test]
    fn json_invalide_refuse() {
        assert!(parse_line(b"{pas du json").is_err());
    }

    #[test]
    fn tampon_coupe_au_milieu() {
        let mut buf = b"{\"a\":1}\n{\"b\"".to_vec();
        let lines = drain_lines(&mut buf);
        assert_eq!(lines.len(), 1);
        assert_eq!(buf, b"{\"b\"");
        buf.extend_from_slice(b":2}\n");
        assert_eq!(drain_lines(&mut buf).len(), 1);
        assert!(buf.is_empty());
    }

    #[test]
    fn caractere_utf8_coupe_entre_deux_paquets() {
        let ligne = "{\"message\":{\"content\":\"é\"}}\n".as_bytes();
        let (a, b) = ligne.split_at(ligne.len() - 4);
        let mut buf = a.to_vec();
        assert!(drain_lines(&mut buf).is_empty());
        buf.extend_from_slice(b);
        let lines = drain_lines(&mut buf);
        assert_eq!(parse_line(&lines[0]).unwrap(), Some("é".to_string()));
    }
}
