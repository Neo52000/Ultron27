# Changelog

Journal des modifications d'ULTRON27, du plus récent au plus ancien. Chaque entrée indique le commit, ce qui a changé et ce qui reste non vérifié.

## 2026-12-18 — Base propre et reproductible (2a43e7b)

Modifié
- Code Rust formaté avec rustfmt (main.rs passe de 26 à 189 lignes lisibles).
- Code JS formaté avec Prettier (config dans .prettierrc.json : guillemets simples, largeur 100).
- Ajout de package-lock.json et src-tauri/Cargo.lock pour des builds reproductibles.
- Nouveau workflow ci.yml, lancé à chaque push sur main et à chaque pull request : npm ci, npm test, cargo fmt --check.
- windows.yml (manuel) : npm ci, cache Rust, vérification du format, clippy --locked, délai porté à 45 minutes.

Vérifié
- 9 tests JS passent (npm test).
- cargo fmt --check passe.

Non vérifié
- Le Rust n'a jamais été compilé (ni ici, ni sur Windows). Le premier build Windows peut échouer.
- Aucun test Windows ni Ollama réel.

## À faire ensuite
1. Lancer le workflow Windows et corriger les erreurs de compilation éventuelles.
2. Chat en streaming (le délai actuel de 180 s est trop court sans GPU).
3. Tests Rust.
4. Décision de périmètre : ULTRON27 comme base d'un assistant de type Jarvis (voix, outils, permissions par module) ou banc d'essai.

## 2026-12-16 — Préparation du build Windows (80630de)
- Workflow manuel de compilation EXE et MSI.
