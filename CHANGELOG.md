# Changelog

Journal des modifications d'ULTRON27, du plus récent au plus ancien. Chaque entrée indique le commit, ce qui a changé et ce qui reste non vérifié.

## 2026-12-18 — Synthèse vocale locale (branche feat/tts-local)

Ajouté
- services/tts/server.py : service local Piper. Adresse locale seule, jeton propre (tts.token), aucune voix téléchargée, aucun texte dans les journaux. Guide et licences : services/tts/README.md.
- tts.rs et commande speak : contrôle du texte, appel du service, contrôle de l'audio reçu. Nouvelle permission voice_speak (refusée par défaut). Le journal note le nombre de caractères, jamais le texte.
- Interface : bouton « Lire la réponse », second clic pour arrêter, orbe à l'état « parole ».
- Choix : pas de repli sur la voix du navigateur, car elle peut envoyer le texte à Microsoft.

Vérifié
- 9 tests Python, 67 tests Rust compilés à part, 18 tests JS, formats, identifiants HTML et JS.

Non vérifié
- Voix réelle, qualité et vitesse sur ton PC.

## 2026-12-18 — Reconnaissance vocale locale et push-to-talk (branche feat/stt-push-to-talk)

Ajouté
- services/stt/server.py : service local Faster-Whisper sur processeur. Adresse locale seule, jeton obligatoire, aucun téléchargement de modèle, aucun texte dans les journaux. Mesure de vitesse : services/stt/bench.py. Guide : services/stt/README.md.
- voice.rs et commande transcribe : contrôle du WAV, lecture du jeton, appel du service local. Permission voice_listen obligatoire (sensible, confirmation demandée). Le journal d'audit note le nombre d'octets, jamais le texte.
- Interface : bouton « Maintenir pour parler ». Le texte reconnu arrive dans le champ de saisie pour relecture avant envoi. Le micro n'est jamais ouvert si la permission n'est pas accordée.
- app/core.js : encodeWav (mono, 16 bits, 16 000 Hz).

Vérifié
- 10 tests Python, 62 tests Rust compilés à part, 18 tests JS, formats Rust et JS, cohérence des identifiants HTML et JS.

Non vérifié
- Build Windows de cette branche, vraie transcription (aucun modèle téléchargeable ici), micro réel, vitesse sur ton processeur.

## 2026-12-18 — Orbe, mémoire par projet, briefing, garde de dépenses (branche feat/memory-spend-briefing-orb)

Modifié
- Analyse d'OpenUltron : docs/OPENULTRON-ANALYSE.md. État réel des fonctions : docs/ETAT-FONCTIONNALITES.md.
- spend_guard.rs : budget nul par défaut, confirmation, plafond cumulé, adresses locales seules (Ollama passe par un point unique de contrôle).
- memory.rs : mémoire cloisonnée par projet, recherche, limites, purge à la suppression du projet.
- briefing.rs : briefing local (projets, notes, actions et erreurs sur 24 h, budget, intégrité du journal).
- orb.js : orbe holographique à cinq états, reliée au chat (réflexion, parole, erreur).
- Interface : onglet Mémoire, bouton de briefing, orbe sur l'accueil.
- windows.yml : produit aussi une archive portable.

Vérifié
- 55 tests Rust (compilés à part), 15 tests JS, formats Rust et JS, cohérence des identifiants HTML et JS.

Non vérifié
- Build Windows de cette branche, rendu visuel de l'orbe, interface réelle.

## 2026-12-18 — Permissions et journal des actions (branche feat/permissions-audit)

Modifié
- Nouveau module permissions.rs : huit capacités, refus par défaut des capacités sensibles, confirmation exigée.
- Nouveau module audit.rs : journal chaîné par SHA-256, détection d'altération et de suppression, aucun contenu de conversation.
- Les commandes existantes (chat, projets, historique) vérifient la permission et écrivent dans le journal.
- Interface : panneau Permissions et panneau Journal dans l'onglet Sécurité et coûts.
- Nouvelle dépendance : sha2. Nouveau document docs/ARCHITECTURE.md (audit des dépôts voisins, décisions, licences, feuille de route).

Vérifié
- 35 tests Rust (compilés à part), 9 tests JS, formats Rust et JS.

Non vérifié
- Compilation de main.rs modifié et interface réelle : à confirmer par le build Windows.

## 2026-12-18 — Tests Rust (branche feat/rust-tests)

Modifié
- main.rs allégé : la validation passe dans validate.rs et l'accès SQLite dans store.rs, testables sans Tauri.
- 21 tests Rust au total (validation, longueurs en UTF-16 identiques au JS, projets, historique, injection SQL, sauvegarde corrompue, flux Ollama).
- windows.yml lance maintenant cargo test.

Vérifié
- Les 21 tests passent (compilés à part avec rusqlite et serde, hors Tauri).

Non vérifié
- Compilation de main.rs refactoré : à confirmer par le build Windows.

## 2026-12-18 — Chat en streaming (branche feat/chat-streaming)

Modifié
- Le chat affiche la réponse au fil de l'eau (Ollama en flux, canal Tauri) au lieu d'attendre la réponse complète.
- Délai total de 180 s remplacé par un délai de 300 s sans réception de données, donc les longues générations sur CPU ne sont plus coupées.
- En cas d'erreur, le texte saisi est restauré et le message n'est plus laissé dans l'historique.
- Nouveau module src-tauri/src/stream.rs avec 7 tests unitaires (lecture des lignes NDJSON, tampon coupé, UTF-8 coupé).

Vérifié
- 7 tests Rust du module stream passent (compilés à part, hors Tauri).
- 9 tests JS passent, cargo fmt et Prettier passent.

Non vérifié
- Compilation complète de l'application et comportement réel avec Ollama.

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
2. Voir la feuille de route dans docs/ARCHITECTURE.md (phase 1 : serveur local authentifié et interface mobile).
3. Décision de périmètre : ULTRON27 comme base d'un assistant de type Jarvis (voix, outils, permissions par module) ou banc d'essai.

## 2026-12-16 — Préparation du build Windows (80630de)
- Workflow manuel de compilation EXE et MSI.
