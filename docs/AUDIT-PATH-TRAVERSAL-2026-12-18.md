# Audit path traversal — ULTRON27 (18/12/2026)

Périmètre : CWE-22, CWE-23, CWE-36, CWE-59, CWE-367, CWE-276, ainsi que tout accès disque alimenté par une entrée. Mission PATH TRAVERSAL SHIELD, menée en parallèle sur ma-papeterie V1 et V3.
Méthode : lecture du code, tests rouges sur l'ancien code puis verts sur le correctif, règles Semgrep OSS maison.
Ce rapport **ne déclare pas l'application sécurisée**. Il énumère ce qui est prouvé et ce qui ne l'est pas.

## 1. Cartographie des entrées

| Entrée | Code | Usage disque | Contrôle | Verdict |
| --- | --- | --- | --- | --- |
| argv CLI `pc-storage` | `intelligence/pc-storage.cjs` | parcours de la racine fournie | `rootPath()` (`safe-files.cjs`) | OK |
| argv CLI `audit`, `install-pilot`, `memory`, `pc-history` | `intelligence/*.cjs` | fichiers aux noms fixes | aucun segment utilisateur | OK |
| `process.env.SystemRoot` | `intelligence/pc-runner.cjs` | lecture sous SystemRoot | `rootPath()` | OK |
| HTTP local stt/tts (`self.path`, en-têtes, corps) | `services/{stt,tts}/server.py` | aucun chemin dérivé de la requête | routage par valeur exacte | OK |
| Fichier jeton stt/tts (`--data-dir`) | `services/{stt,tts}/server.py` | lecture et création du jeton | **voir §2.1** | corrigé |
| Segments passés à `safe-files.inspect` | `intelligence/safe-files.cjs` | lstat segment par segment | **voir §2.2** | corrigé |
| Lecture du jeton côté Rust | `src-tauri/src/main.rs:318-372` | `read_to_string` | contenu validé par `parse_token` (64 hex) | risque résiduel (§5) |
| `ULTRON_TEST_SCREENSHOT` | `scripts/test-report-browser.cjs` | écriture d'une capture | variable de dev, script de test | risque résiduel mineur |

## 2. Constats confirmés

### 2.1 Jeton local stt/tts : écriture et lecture à travers un lien (CWE-59, 367, 276) — faible, local

- **Ancien code** :
  - `load_token` testait l'existence du fichier, puis l'ouvrait en écriture en suivant les liens symboliques ;
  - il ne vérifiait ni le type du fichier, ni les liens durs, ni la taille ;
  - les droits du fichier dépendaient de l'umask.
- **Scénario** : un processus local qui peut écrire dans `--data-dir` place un lien pendant `token`. Le jeton est alors écrit à la cible du lien, ou lu depuis un fichier arbitraire.
- **Exploitabilité** :
  - il faut un accès local en écriture au dossier de données de l'utilisateur ;
  - aucun vecteur distant n'existe, les services sont en loopback.
- **Preuve** : sur l'ancien code, `TokenFileSafetyTest` donne **4 FAIL et 1 ERROR par service**. Le jeton y est écrit à travers un lien pendant.

### 2.2 `safe-files.inspect` : validation tardive des segments — défaut, non exploitable

- **Ancien code** : quand un parent était absent, le contrôle s'arrêtait avant de valider les segments suivants. Un `..` placé après un parent manquant n'était donc pas rejeté explicitement.
- **Impact** : aucun accès hors racine démontré, puisque le chemin n'existait pas. Le contrat de la fonction n'était cependant pas tenu.
- **Preuve** : `tests/safe-files.test.cjs` donne **5 pass et 1 fail sans le correctif**, puis 6/6 avec.

## 3. Correctifs

- **`services/{stt,tts}/server.py`**
  - `_read_token` :
    - `lstat` refuse un lien, un fichier non régulier, `st_nlink ≠ 1` et une taille supérieure à 128 octets ;
    - ouverture en `O_NOFOLLOW` ;
    - `fstat` vérifie que dev/ino sont identiques à ceux vus par `lstat` (anti-TOCTOU) ;
    - lecture bornée.
  - `load_token` :
    - création en `O_CREAT|O_EXCL|O_NOFOLLOW`, mode `0600` ;
    - dossier en `0700` ;
    - en cas de concurrence (`FileExistsError`), le fichier est relu par `_read_token`.
- **`intelligence/safe-files.cjs`** : tous les segments sont validés **avant** tout accès disque. Sont refusés :
  - un argument qui n'est pas un tableau ;
  - un segment qui n'est pas une chaîne ;
  - un segment vide, `.` ou `..` ;
  - les caractères `/`, `\`, `:` et NUL.
- **Rust non modifié** : `webkit2gtk` est absent du conteneur, donc le correctif ne serait pas compilable ici, et la CI ne fait que `cargo fmt`. Un correctif non testé n'a pas été livré.

## 4. Tests et contrôles exécutés (sorties réelles)

| Contrôle | Résultat |
| --- | --- |
| `python3 -m unittest test_server` (tts) | 15 tests OK, dont 6 `TokenFileSafetyTest` |
| `python3 -m unittest test_server` (stt) | 16 tests OK, dont 6 `TokenFileSafetyTest` |
| Mêmes tests sur l'ancien `server.py` | 4 FAIL et 1 ERROR par service |
| `npm test` | 121 tests : 120 pass, 0 fail, 1 skip (préexistant) |
| `tests/safe-files.test.cjs` sans correctif | 5 pass, 1 fail |
| `semgrep --test` (fixture js) | All tests passed |
| `semgrep --test` (fixture py) | All tests passed |
| `semgrep scan --error --metrics=off --config .semgrep/path-traversal.yml intelligence/ scripts/ services/` | 0 constat, 2 règles, 25 cibles |
| `ci.yml`, analysé par `yaml.safe_load` | valide |

Prévention en CI (`.github/workflows/ci.yml`, job `checks`) :
- tests unitaires Python stt et tts ;
- Semgrep 1.190.0 **bloquant** : fixtures, puis scan avec `--error`.
- Semgrep `p/secrets` **bloquant** (ajout du 19/12/2026) sur `app/`, `intelligence/`, `scripts/`, `services/`, `src-tauri/src/` et `tests/`. Non exécuté en local : le registre semgrep.dev est hors réseau de la session, le verdict vient de la CI.

Règles `.semgrep/path-traversal.yml` :
- `cli-input-to-filesystem-path` (JavaScript) :
  - source : `process.argv` ;
  - assainisseurs : `rootPath`, `inspect`, `readBounded` ;
  - puits : `fs.*`, `path.join` et `path.resolve`.
- `http-request-to-filesystem-path` (Python) :
  - sources : `self.path`, `self.headers` et `self.rfile.read` ;
  - puits : `open`, `os.open`, `os.path.join`, `Path`, `os.remove`, `os.listdir` et `shutil.*`.

## 5. Risques résiduels (non couverts ou non prouvés)

1. **Rust, `main.rs`** : la lecture du jeton n'est pas bornée et suit les liens symboliques. Le contenu reste validé à 64 caractères hexadécimaux. Il faut lire avec `O_NOFOLLOW` et une borne, puis tester sur un poste disposant de webkit2gtk.
2. **`.pyc` versionnés** (`services/*/__pycache__`) : ils sont régénérés par chaque exécution des tests, donc source de bruit et de risque de dérive. Il faut les retirer du dépôt et les ajouter à `.gitignore` (hors périmètre de cette PR).
3. **Scripts non audités en détail** : `pc-collect.ps1`, `pc-portable.ps1`, `pc-trial.psm1`, `pc-package.py` et `pc-runner.cjs`. Semgrep ne couvre pas PowerShell.
4. **Le test `0600` n'est pas discriminant** sous un umask 022/077. Il garde l'intention, mais ne prouve rien sur l'ancien code.
5. **Semgrep OSS est intraprocédural** : un argv transmis à une fonction (`pc-storage` → `duplicates()`) n'est pas suivi. Le contrôle repose sur `rootPath()` en amont.
6. **Windows** : les tests de liens sont sautés. Sous Windows, `O_NOFOLLOW` n'existe pas (`_NOFOLLOW = 0`) et le contrôle se limite à `lstat`. Les jonctions et les points de reparse NTFS ne sont pas testés (CWE-36 non prouvé sur poste réel).
7. **`p/secrets` non vérifié en local** : verdict attendu de la CI.
8. **`ULTRON_TEST_SCREENSHOT`** : le chemin d'écriture vient de l'environnement, dans un script de test uniquement.

## 6. Décisions humaines

- Merge de la PR, après CI verte.
- Correctif Rust (§5.1) à planifier sur un poste avec webkit2gtk.
- Nettoyage des `.pyc` versionnés.
