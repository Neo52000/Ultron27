"""Service local de reconnaissance vocale pour ULTRON27.

Écoute uniquement sur la machine locale, exige un jeton, ne télécharge jamais de modèle
et n'écrit jamais le texte reconnu dans les journaux.
"""
import argparse
import hmac
import io
import json
import os
import secrets
import stat
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SAMPLE_RATE = 16000
MAX_SECONDS = 30
MAX_BYTES = 2_000_000
LOCAL_HOSTS = ("127.0.0.1", "localhost", "::1")


class WhisperTranscriber:
    """Faster-Whisper sur processeur, modèle lu depuis un dossier local uniquement."""

    def __init__(self, model_dir, compute_type="int8", threads=4):
        from faster_whisper import WhisperModel

        self.model = WhisperModel(
            model_dir,
            device="cpu",
            compute_type=compute_type,
            cpu_threads=threads,
            local_files_only=True,
        )

    def transcribe(self, pcm):
        import numpy as np

        audio = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0
        segments, info = self.model.transcribe(
            audio, language="fr", beam_size=1, vad_filter=True
        )
        text = " ".join(s.text.strip() for s in segments).strip()
        return text, info.language


TOKEN_NAME = "stt.token"
TOKEN_MAX_BYTES = 128
_NOFOLLOW = getattr(os, "O_NOFOLLOW", 0)


def _read_token(path):
    """Lit le jeton sans suivre de lien et refuse tout fichier douteux."""
    st = os.lstat(path)
    if stat.S_ISLNK(st.st_mode) or not stat.S_ISREG(st.st_mode):
        raise PermissionError("Fichier de jeton refusé : pas un fichier régulier.")
    if st.st_nlink != 1:
        raise PermissionError("Fichier de jeton refusé : lien dur.")
    if st.st_size > TOKEN_MAX_BYTES:
        raise PermissionError("Fichier de jeton refusé : taille anormale.")
    fd = os.open(path, os.O_RDONLY | _NOFOLLOW)
    try:
        fst = os.fstat(fd)
        if (fst.st_dev, fst.st_ino) != (st.st_dev, st.st_ino):
            raise PermissionError("Fichier de jeton remplacé pendant la lecture.")
        data = os.read(fd, TOKEN_MAX_BYTES + 1)
    finally:
        os.close(fd)
    if len(data) > TOKEN_MAX_BYTES:
        raise PermissionError("Fichier de jeton refusé : taille anormale.")
    return data.decode("ascii").strip()


def load_token(data_dir):
    """Lit le jeton, ou le crée (64 caractères hexadécimaux) s'il n'existe pas.

    Création atomique en 0600 (O_EXCL) sans suivre de lien symbolique : un lien
    pendant posé dans le dossier ne peut pas rediriger l'écriture du secret.
    """
    path = os.path.join(os.fspath(data_dir), TOKEN_NAME)
    try:
        return _read_token(path)
    except FileNotFoundError:
        pass
    os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
    token = secrets.token_hex(32)
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | _NOFOLLOW
    try:
        fd = os.open(path, flags, 0o600)
    except FileExistsError:
        return _read_token(path)
    try:
        os.write(fd, token.encode("ascii"))
    finally:
        os.close(fd)
    return token


def parse_wav(data):
    """Renvoie les échantillons PCM 16 bits, ou lève ValueError."""
    try:
        with wave.open(io.BytesIO(data)) as w:
            if w.getnchannels() != 1 or w.getsampwidth() != 2 or w.getframerate() != SAMPLE_RATE:
                raise ValueError("Format attendu : mono, 16 bits, 16 000 Hz.")
            frames = w.getnframes()
            if frames == 0:
                raise ValueError("Audio vide.")
            if frames > SAMPLE_RATE * MAX_SECONDS:
                raise ValueError("Audio trop long (30 secondes maximum).")
            return w.readframes(frames)
    except (wave.Error, EOFError):
        raise ValueError("Fichier WAV invalide.")


def make_handler(token, transcriber):
    lock = threading.Lock()
    expected = token.encode("ascii")

    class Handler(BaseHTTPRequestHandler):
        server_version = "ultron27-stt"

        def log_message(self, fmt, *args):  # aucun journal : rien ne doit fuir
            pass

        def _send(self, code, payload):
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/health":
                self._send(200, {"status": "ok"})
            else:
                self._send(404, {"error": "Introuvable."})

        def do_POST(self):
            if self.path != "/transcribe":
                return self._send(404, {"error": "Introuvable."})
            auth = self.headers.get("Authorization", "")
            given = auth[7:].encode("utf-8", "ignore") if auth.startswith("Bearer ") else b""
            if not hmac.compare_digest(given, expected):
                return self._send(401, {"error": "Jeton refusé."})
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                return self._send(400, {"error": "Longueur manquante."})
            if length <= 0 or length > MAX_BYTES:
                return self._send(413, {"error": "Taille refusée."})
            data = self.rfile.read(length)
            try:
                pcm = parse_wav(data)
            except ValueError as e:
                return self._send(400, {"error": str(e)})
            try:
                with lock:
                    text, lang = transcriber.transcribe(pcm)
            except Exception:
                return self._send(500, {"error": "Échec de la transcription."})
            self._send(200, {"text": text, "language": lang, "seconds": len(pcm) / 2 / SAMPLE_RATE})

    return Handler


def make_server(host, port, token, transcriber):
    if host not in LOCAL_HOSTS:
        raise ValueError("Seules les adresses locales sont autorisées.")
    return ThreadingHTTPServer((host, port), make_handler(token, transcriber))


def main():
    p = argparse.ArgumentParser(description="Service de reconnaissance vocale ULTRON27")
    p.add_argument("--data-dir", required=True, help="Dossier de données d'ULTRON27 (contient stt.token)")
    p.add_argument("--model-dir", required=True, help="Dossier local du modèle Faster-Whisper")
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--threads", type=int, default=4)
    a = p.parse_args()
    token = load_token(a.data_dir)
    print("Chargement du modèle (aucun téléchargement)…", flush=True)
    srv = make_server("127.0.0.1", a.port, token, WhisperTranscriber(a.model_dir, threads=a.threads))
    print(f"Prêt sur 127.0.0.1:{a.port}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
