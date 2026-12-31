use serde::Deserialize;

pub const STT_URL: &str = "http://127.0.0.1:8765/transcribe";
pub const MAX_WAV_BYTES: usize = 1_100_000;
const SAMPLE_RATE: u32 = 16000;
const MAX_SECONDS: f32 = 30.0;
const MAX_TEXT_CHARS: usize = 4000;

#[derive(Debug, PartialEq)]
pub struct WavInfo {
    pub samples: usize,
    pub seconds: f32,
}

fn u16le(b: &[u8], i: usize) -> Option<u16> {
    Some(u16::from_le_bytes(b.get(i..i + 2)?.try_into().ok()?))
}

fn u32le(b: &[u8], i: usize) -> Option<u32> {
    Some(u32::from_le_bytes(b.get(i..i + 4)?.try_into().ok()?))
}

/// Contrôle un fichier WAV avant tout envoi : mono, 16 bits, 16 000 Hz, 30 secondes au plus.
pub fn validate_wav(b: &[u8]) -> Result<WavInfo, String> {
    let bad = || "Audio invalide.".to_string();
    if b.len() > MAX_WAV_BYTES {
        return Err("Audio trop volumineux.".into());
    }
    if b.len() < 44 || &b[0..4] != b"RIFF" || &b[8..12] != b"WAVE" {
        return Err(bad());
    }
    let mut pos = 12;
    let mut fmt_ok = false;
    let mut data_len = None;
    while pos + 8 <= b.len() {
        let id = &b[pos..pos + 4];
        let len = u32le(b, pos + 4).ok_or_else(bad)? as usize;
        let body = pos + 8;
        if id == b"fmt " {
            let format = u16le(b, body).ok_or_else(bad)?;
            let channels = u16le(b, body + 2).ok_or_else(bad)?;
            let rate = u32le(b, body + 4).ok_or_else(bad)?;
            let bits = u16le(b, body + 14).ok_or_else(bad)?;
            if format != 1 || channels != 1 || rate != SAMPLE_RATE || bits != 16 {
                return Err("Format attendu : mono, 16 bits, 16 000 Hz.".into());
            }
            fmt_ok = true;
        } else if id == b"data" {
            if body + len > b.len() {
                return Err(bad());
            }
            data_len = Some(len);
            break;
        }
        pos = body
            .checked_add(len)
            .and_then(|p| p.checked_add(len % 2))
            .ok_or_else(bad)?;
    }
    let len = data_len.filter(|_| fmt_ok).ok_or_else(bad)?;
    if len == 0 || len % 2 != 0 {
        return Err("Audio vide ou incomplet.".into());
    }
    let samples = len / 2;
    let seconds = samples as f32 / SAMPLE_RATE as f32;
    if seconds > MAX_SECONDS {
        return Err("Audio trop long (30 secondes maximum).".into());
    }
    Ok(WavInfo { samples, seconds })
}

/// Le jeton doit être exactement 64 caractères hexadécimaux.
pub fn parse_token(s: &str) -> Result<String, String> {
    let t = s.trim();
    if t.len() == 64 && t.bytes().all(|c| c.is_ascii_hexdigit()) {
        Ok(t.to_string())
    } else {
        Err("Jeton du service vocal invalide.".into())
    }
}

#[derive(Deserialize)]
struct SttReply {
    #[serde(default)]
    text: Option<String>,
    #[serde(default)]
    error: Option<String>,
}

pub fn parse_response(body: &str) -> Result<String, String> {
    let r: SttReply =
        serde_json::from_str(body).map_err(|_| "Réponse vocale invalide.".to_string())?;
    if let Some(e) = r.error {
        return Err(e);
    }
    let text = r.text.unwrap_or_default();
    let text = text.trim();
    if text.is_empty() {
        return Err("Aucune parole reconnue.".into());
    }
    Ok(text.chars().take(MAX_TEXT_CHARS).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wav(channels: u16, rate: u32, bits: u16, data: &[u8]) -> Vec<u8> {
        let mut v = Vec::new();
        v.extend_from_slice(b"RIFF");
        v.extend_from_slice(&((36 + data.len()) as u32).to_le_bytes());
        v.extend_from_slice(b"WAVEfmt ");
        v.extend_from_slice(&16u32.to_le_bytes());
        v.extend_from_slice(&1u16.to_le_bytes());
        v.extend_from_slice(&channels.to_le_bytes());
        v.extend_from_slice(&rate.to_le_bytes());
        v.extend_from_slice(&(rate * channels as u32 * bits as u32 / 8).to_le_bytes());
        v.extend_from_slice(&(channels * bits / 8).to_le_bytes());
        v.extend_from_slice(&bits.to_le_bytes());
        v.extend_from_slice(b"data");
        v.extend_from_slice(&(data.len() as u32).to_le_bytes());
        v.extend_from_slice(data);
        v
    }

    #[test]
    fn wav_valide() {
        let w = wav(1, 16000, 16, &vec![0u8; 32000]);
        let i = validate_wav(&w).unwrap();
        assert_eq!(i.samples, 16000);
        assert!((i.seconds - 1.0).abs() < 1e-6);
    }

    #[test]
    fn formats_refuses() {
        assert!(validate_wav(&wav(2, 16000, 16, &[0; 100])).is_err());
        assert!(validate_wav(&wav(1, 44100, 16, &[0; 100])).is_err());
        assert!(validate_wav(&wav(1, 16000, 8, &[0; 100])).is_err());
    }

    #[test]
    fn contenus_invalides() {
        assert!(validate_wav(b"").is_err());
        assert!(validate_wav(b"pas du wav du tout, trop court").is_err());
        assert!(validate_wav(&wav(1, 16000, 16, &[])).is_err());
        assert!(
            validate_wav(&wav(1, 16000, 16, &[0; 101])).is_err(),
            "taille impaire"
        );
        let mut tronque = wav(1, 16000, 16, &[0; 1000]);
        tronque.truncate(500);
        assert!(validate_wav(&tronque).is_err());
    }

    #[test]
    fn duree_et_taille_limitees() {
        let ok = wav(1, 16000, 16, &vec![0u8; 16000 * 2 * 30]);
        assert!(validate_wav(&ok).is_ok());
        let long = wav(1, 16000, 16, &vec![0u8; 16000 * 2 * 31]);
        assert!(validate_wav(&long).is_err());
        assert!(validate_wav(&vec![0u8; MAX_WAV_BYTES + 1]).is_err());
    }

    #[test]
    fn longueur_de_bloc_mensongere_ne_fait_pas_paniquer() {
        let mut w = wav(1, 16000, 16, &[0; 100]);
        w[40..44].copy_from_slice(&u32::MAX.to_le_bytes());
        assert!(validate_wav(&w).is_err());
        let mut w2 = wav(1, 16000, 16, &[0; 100]);
        w2[16..20].copy_from_slice(&u32::MAX.to_le_bytes());
        assert!(validate_wav(&w2).is_err());
    }

    #[test]
    fn jeton() {
        assert!(parse_token(&("ab".repeat(32) + "\n")).is_ok());
        assert!(parse_token("court").is_err());
        assert!(parse_token(&"zz".repeat(32)).is_err());
        assert!(parse_token("").is_err());
    }

    #[test]
    fn reponse() {
        assert_eq!(
            parse_response(r#"{"text":" bonjour ","language":"fr"}"#).unwrap(),
            "bonjour"
        );
        assert!(parse_response(r#"{"text":"  "}"#).is_err());
        assert_eq!(
            parse_response(r#"{"error":"Jeton refusé."}"#).unwrap_err(),
            "Jeton refusé."
        );
        assert!(parse_response("pas du json").is_err());
        let long = format!(r#"{{"text":"{}"}}"#, "a".repeat(5000));
        assert_eq!(parse_response(&long).unwrap().chars().count(), 4000);
    }
}
