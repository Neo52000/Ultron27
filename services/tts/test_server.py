import http.client
import io
import json
import os
import tempfile
import threading
import unittest
import wave

import server


def fake_wav():
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(22050)
        w.writeframes(b"\x00\x00" * 2205)
    return buf.getvalue()


class Fake:
    def __init__(self):
        self.texts = []

    def synthesize(self, text):
        self.texts.append(text)
        return fake_wav()


class Boom:
    def synthesize(self, text):
        raise RuntimeError("secret interne")


def run(synth):
    srv = server.make_server("127.0.0.1", 0, "ab" * 32, synth)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def call(srv, method, path, body=None, token="ab" * 32, length=None):
    c = http.client.HTTPConnection("127.0.0.1", srv.server_address[1])
    try:
        c.putrequest(method, path)
        if token is not None:
            c.putheader("Authorization", "Bearer " + token)
        if body is not None or length is not None:
            c.putheader("Content-Length", str(length if length is not None else len(body)))
        c.endheaders()
        if body is not None and (length is None or length == len(body)):
            c.send(body)
        r = c.getresponse()
        return r.status, r.getheader("Content-Type"), r.read()
    finally:
        c.close()


def post_text(srv, text, **kw):
    return call(srv, "POST", "/speak", json.dumps({"text": text}).encode("utf-8"), **kw)


class ServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fake = Fake()
        cls.srv = run(cls.fake)

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def test_sante(self):
        code, _, body = call(self.srv, "GET", "/health", token=None)
        self.assertEqual((code, json.loads(body)), (200, {"status": "ok"}))

    def test_synthese_valide(self):
        code, ctype, body = post_text(self.srv, "Bonjour Élie")
        self.assertEqual(code, 200)
        self.assertEqual(ctype, "audio/wav")
        self.assertEqual(body[:4], b"RIFF")
        self.assertIn("Bonjour Élie", self.fake.texts)

    def test_jeton_refuse_sans_synthese(self):
        n = len(self.fake.texts)
        self.assertEqual(post_text(self.srv, "x", token=None)[0], 401)
        self.assertEqual(post_text(self.srv, "x", token="z" * 64)[0], 401)
        self.assertEqual(len(self.fake.texts), n)

    def test_textes_refuses(self):
        self.assertEqual(post_text(self.srv, "   ")[0], 400)
        self.assertEqual(post_text(self.srv, "a" * 2001)[0], 400)
        self.assertEqual(post_text(self.srv, "ab\x00cd")[0], 400)
        self.assertEqual(call(self.srv, "POST", "/speak", b"pas du json")[0], 400)
        self.assertEqual(call(self.srv, "POST", "/speak", b'{"text": 5}')[0], 400)
        self.assertEqual(call(self.srv, "POST", "/speak", b"[1]")[0], 400)

    def test_taille_excessive_sans_lire_le_corps(self):
        self.assertEqual(call(self.srv, "POST", "/speak", length=server.MAX_BODY + 1)[0], 413)

    def test_chemin_inconnu(self):
        self.assertEqual(call(self.srv, "POST", "/autre", b"{}")[0], 404)

    def test_erreur_interne_sans_fuite(self):
        srv = run(Boom())
        try:
            code, _, body = post_text(srv, "Bonjour")
            self.assertEqual(code, 500)
            self.assertNotIn(b"secret", body)
        finally:
            srv.shutdown()
            srv.server_close()


class LocalOnlyTest(unittest.TestCase):
    def test_adresse_externe_refusee(self):
        for host in ("0.0.0.0", "192.168.1.5", "example.com", ""):
            with self.assertRaises(ValueError):
                server.make_server(host, 0, "t", Fake())


class TokenTest(unittest.TestCase):
    def test_creation_puis_relecture(self):
        with tempfile.TemporaryDirectory() as d:
            t = server.load_token(d)
            self.assertEqual(len(t), 64)
            int(t, 16)
            self.assertEqual(server.load_token(d), t)
            self.assertTrue(os.path.exists(os.path.join(d, "tts.token")))
            self.assertFalse(os.path.exists(os.path.join(d, "stt.token")))


@unittest.skipIf(os.name == "nt", "liens symboliques et modes POSIX")
class TokenFileSafetyTest(unittest.TestCase):
    """Non-régression CWE-59 / CWE-276 sur le fichier de jeton."""

    NAME = "tts.token"

    def test_mode_0600_des_la_creation(self):
        with tempfile.TemporaryDirectory() as d:
            old = os.umask(0)
            try:
                server.load_token(d)
            finally:
                os.umask(old)
            mode = os.stat(os.path.join(d, self.NAME)).st_mode & 0o777
            self.assertEqual(mode, 0o600)

    def test_lien_pendant_n_ecrit_rien_hors_du_dossier(self):
        with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as out:
            cible = os.path.join(out, "vole.txt")
            os.symlink(cible, os.path.join(d, self.NAME))
            with self.assertRaises(PermissionError):
                server.load_token(d)
            self.assertFalse(os.path.exists(cible))

    def test_lien_vers_fichier_existant_refuse(self):
        with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as out:
            cible = os.path.join(out, "secret.txt")
            with open(cible, "w", encoding="ascii") as f:
                f.write("a" * 64)
            os.symlink(cible, os.path.join(d, self.NAME))
            with self.assertRaises(PermissionError):
                server.load_token(d)

    def test_lien_dur_refuse(self):
        with tempfile.TemporaryDirectory() as d:
            server.load_token(d)
            os.link(os.path.join(d, self.NAME), os.path.join(d, "copie"))
            with self.assertRaises(PermissionError):
                server.load_token(d)

    def test_fichier_trop_gros_refuse(self):
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, self.NAME), "w", encoding="ascii") as f:
                f.write("a" * 4096)
            with self.assertRaises(PermissionError):
                server.load_token(d)

    def test_repertoire_a_la_place_du_jeton_refuse(self):
        with tempfile.TemporaryDirectory() as d:
            os.mkdir(os.path.join(d, self.NAME))
            with self.assertRaises(PermissionError):
                server.load_token(d)


if __name__ == "__main__":
    unittest.main()
