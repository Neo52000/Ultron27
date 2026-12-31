"""Service local de synthèse vocale pour ULTRON27 (Piper).

Écoute uniquement sur la machine locale, exige un jeton, ne télécharge jamais de voix
et ne garde aucun texte dans ses journaux. Piper est sous licence GPL-3.0 : il tourne ici
comme programme séparé, ULTRON27 ne l'embarque pas.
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
from pathlib import Path

MAX_CHARS = 2000
MAX_BODY = 20_000
LOCAL_HOSTS = ("127.0.0.1", "localhost", "::1")


class PiperSynth:
    """Piper sur processeur, voix lue depuis un fichier .onnx local uniquement."""

    def __init__(self, model_path):
        from piper import PiperVoice

        if not Path(model_path).is_file():
            raise FileNotFoundError("Voix introuvable.")
        self.voice = PiperVoice.load(model_path)

    def synthesize(self, text):
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            self.voice.synthesize_wav(text, w)
        return buf.getvalue()


TOKEN_NAME = "tts.token"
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


def clean_text(value):
    """Renvoie le texte nettoyé, ou lève ValueError."""
    if not isinstance(value, str):
        raise ValueError("Texte attendu.")
    text = value.strip()
    if not text:
        raise ValueError("Texte vide.")
    if len(text) > MAX_CHARS:
        raise ValueError("Texte trop long (2000 caractères maximum).")
    if any(ord(c) < 32 and c not in "\n\t" for c in text):
        raise ValueError("Caractères de contrôle refusés.")
    return text


def make_handler(token, synth):
    lock = threading.Lock()
    expected = token.encode("ascii")

    class Handler(BaseHTTPRequestHandler):
        server_version = "ultron27-tts"

        def log_message(self, fmt, *args):
            pass

        def _json(self, code, payload):
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/health":
                self._json(200, {"status": "ok"})
            else:
                self._json(404, {"error": "Introuvable."})

        def do_POST(self):
            if self.path != "/speak":
                return self._json(404, {"error": "Introuvable."})
            auth = self.headers.get("Authorization", "")
            given = auth[7:].encode("utf-8", "ignore") if auth.startswith("Bearer ") else b""
            if not hmac.compare_digest(given, expected):
                return self._json(401, {"error": "Jeton refusé."})
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                return self._json(400, {"error": "Longueur manquante."})
            if length <= 0 or length > MAX_BODY:
                return self._json(413, {"error": "Taille refusée."})
            raw = self.rfile.read(length)
            try:
                text = clean_text(json.loads(raw.decode("utf-8")).get("text"))
            except (ValueError, UnicodeDecodeError, AttributeError):
                return self._json(400, {"error": "Requête invalide."})
            try:
                with lock:
                    wav = synth.synthesize(text)
            except Exception:
                return self._json(500, {"error": "Échec de la synthèse."})
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(wav)))
            self.end_headers()
            self.wfile.write(wav)

    return Handler


def make_server(host, port, token, synth):
    if host not in LOCAL_HOSTS:
        raise ValueError("Seules les adresses locales sont autorisées.")
    return ThreadingHTTPServer((host, port), make_handler(token, synth))


def main():
    p = argparse.ArgumentParser(description="Service de synthèse vocale ULTRON27")
    p.add_argument("--data-dir", required=True, help="Dossier de données d'ULTRON27 (contient tts.token)")
    p.add_argument("--voice", required=True, help="Fichier .onnx de la voix Piper (le .onnx.json à côté)")
    p.add_argument("--port", type=int, default=8766)
    a = p.parse_args()
    token = load_token(a.data_dir)
    print("Chargement de la voix (aucun téléchargement)…", flush=True)
    srv = make_server("127.0.0.1", a.port, token, PiperSynth(a.voice))
    print(f"Prêt sur 127.0.0.1:{a.port}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
