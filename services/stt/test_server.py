import io
import json
import os
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
import wave

import server


def wav_bytes(frames=16000, rate=16000, channels=1, width=2):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(width)
        w.setframerate(rate)
        w.writeframes(b"\x00" * frames * channels * width)
    return buf.getvalue()


class Fake:
    def __init__(self):
        self.calls = []

    def transcribe(self, pcm):
        self.calls.append(len(pcm))
        return "bonjour ultron", "fr"


class ServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.token = "ab" * 32
        cls.fake = Fake()
        cls.srv = server.make_server("127.0.0.1", 0, cls.token, cls.fake)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def post(self, data, token=None, path="/transcribe", headers=None):
        h = {"Authorization": "Bearer " + (self.token if token is None else token)}
        if headers:
            h.update(headers)
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=data, headers=h, method="POST")
        try:
            with urllib.request.urlopen(req) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read())

    def test_health_sans_jeton(self):
        with urllib.request.urlopen(f"http://127.0.0.1:{self.port}/health") as r:
            self.assertEqual(json.loads(r.read()), {"status": "ok"})

    def test_transcription_valide(self):
        code, body = self.post(wav_bytes())
        self.assertEqual(code, 200)
        self.assertEqual(body["text"], "bonjour ultron")
        self.assertEqual(body["language"], "fr")
        self.assertAlmostEqual(body["seconds"], 1.0)

    def test_jeton_absent_ou_faux_refuse_sans_toucher_au_modele(self):
        n = len(self.fake.calls)
        self.assertEqual(self.post(wav_bytes(), token="")[0], 401)
        self.assertEqual(self.post(wav_bytes(), token="x" * 64)[0], 401)
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}/transcribe", data=wav_bytes(), method="POST")
        with self.assertRaises(urllib.error.HTTPError) as cm:
            urllib.request.urlopen(req)
        self.assertEqual(cm.exception.code, 401)
        self.assertEqual(len(self.fake.calls), n)

    def test_formats_refuses(self):
        self.assertEqual(self.post(wav_bytes(channels=2))[0], 400)
        self.assertEqual(self.post(wav_bytes(rate=44100))[0], 400)
        self.assertEqual(self.post(wav_bytes(width=1))[0], 400)
        self.assertEqual(self.post(wav_bytes(frames=0))[0], 400)
        self.assertEqual(self.post(b"pas du wav")[0], 400)
        self.assertEqual(self.post(wav_bytes(frames=16000 * 31))[0], 400)

    def test_taille_excessive_refusee_sans_lire_le_corps(self):
        import http.client

        conn = http.client.HTTPConnection("127.0.0.1", self.port)
        conn.putrequest("POST", "/transcribe")
        conn.putheader("Authorization", "Bearer " + self.token)
        conn.putheader("Content-Length", str(server.MAX_BYTES + 1))
        conn.endheaders()
        resp = conn.getresponse()
        self.assertEqual(resp.status, 413)
        conn.close()

    def test_chemin_inconnu(self):
        self.assertEqual(self.post(wav_bytes(), path="/autre")[0], 404)

    def test_erreur_du_modele_ne_fuit_pas_de_details(self):
        class Boom:
            def transcribe(self, pcm):
                raise RuntimeError("secret interne")

        srv = server.make_server("127.0.0.1", 0, self.token, Boom())
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            req = urllib.request.Request(
                f"http://127.0.0.1:{srv.server_address[1]}/transcribe",
                data=wav_bytes(),
                headers={"Authorization": "Bearer " + self.token},
                method="POST",
            )
            with self.assertRaises(urllib.error.HTTPError) as cm:
                urllib.request.urlopen(req)
            self.assertEqual(cm.exception.code, 500)
            self.assertNotIn(b"secret", cm.exception.read())
        finally:
            srv.shutdown()
            srv.server_close()


class LocalOnlyTest(unittest.TestCase):
    def test_adresse_externe_refusee(self):
        for host in ("0.0.0.0", "192.168.1.5", "example.com", ""):
            with self.assertRaises(ValueError):
                server.make_server(host, 0, "t", Fake())


class TokenTest(unittest.TestCase):
    def test_creation_puis_relecture_identique(self):
        with tempfile.TemporaryDirectory() as d:
            t1 = server.load_token(d)
            self.assertEqual(len(t1), 64)
            int(t1, 16)
            self.assertEqual(server.load_token(d), t1)
            self.assertTrue(os.path.exists(os.path.join(d, "stt.token")))

    def test_jetons_differents_entre_dossiers(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            self.assertNotEqual(server.load_token(a), server.load_token(b))


@unittest.skipIf(os.name == "nt", "liens symboliques et modes POSIX")
class TokenFileSafetyTest(unittest.TestCase):
    """Non-régression CWE-59 / CWE-276 sur le fichier de jeton."""

    NAME = "stt.token"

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
