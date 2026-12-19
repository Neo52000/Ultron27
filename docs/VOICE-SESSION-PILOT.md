# Lot voix — réaudit et pilote volontaire du 19/12/2026

## Point de départ vérifié

- Branche `main` : `26d8c77a2bf43d60b8d75c6fcd0159e77a546937`. La CI GitHub de ce commit rapporte une réussite.
- Le code contient déjà Ollama en streaming, SQLite, permissions, audit, garde de coûts, mémoire par projet, briefing, l'orbe, STT/TTS et l'import des relevés PC. Intelligence Core propose des consignes et des mesures hors ligne, pas un orchestrateur d'exécution.
- PR #2 (`develop/pc-intelligence-0.3.0-rc2`) reste ouverte et conflictuelle ; son apport PC a été intégré par le commit de fusion ci-dessus. Ne pas la fusionner brutalement.
- PR #3 (`claude/cool-mendel-j2axwt`) est une proposition distincte de durcissement STT/TTS et safe-files ; sa CI rapporte une réussite. Elle reste volontairement à l'écart de ce lot.
- L'analyse OpenUltron existante est consignée dans `docs/OPENULTRON-ANALYSE.md`. Aucune copie de son code ou de ses visuels dans ce lot.

## Périmètre livré

1. Un gestionnaire de session unique : autorisation, ouverture, capture, transcription, libération. Un relâchement avant l'ouverture annule la demande, une piste accordée tardivement est aussitôt arrêtée. Un résultat IPC déjà demandé mais devenu obsolète est ignoré ; aucun second cycle concurrent.
2. Push-to-talk : plafond temporisé de 29 s, WAV mono 16 kHz, maximum 30 s après décodage. Annulation explicite, perte de focus, navigation hors chat ou page cachée.
3. Activation expérimentale « Ultron » / « Jarvis » : **une** capture de 10 s explicitement déclenchée par l'utilisateur. Mot entier attendu en tête de transcription (éventuellement précédé de dis/salut/bonjour/hey). Brouillon seulement ; pas d'écoute continue ni d'envoi automatique. Aucune identification biométrique.
4. Synthèse : annulation des réponses tardives, nouvelle vérification de permission avant lecture, exclusion mutuelle chat/micro/lecture. CSP autorise uniquement les ressources audio locales et les URL blob (pas les flux audio distants).
5. Aucun composant payant, nouveau modèle, téléchargement ou serveur externe. Aucun service lancé ni données personnelles publiées. Aucune modification du Rust ou du service Python.

## Recette et validation

- `npm test` : 129 tests, 128 réussites, 1 ignoré (ACL Windows préexistant), 0 échec. Les 14 nouveaux tests couvrent notamment autorisation tardive, annulation, pistes libérées, permission révoquée, entrée non reconnue, durée de capture et brouillon.
- `PYTHONDONTWRITEBYTECODE=1 python -m unittest discover -s services/stt -p 'test_*.py'` : 10/10.
- `PYTHONDONTWRITEBYTECODE=1 python -m unittest discover -s services/tts -p 'test_*.py'` : 9/9.
- Script facultatif `scripts/test-voice-browser.cjs` ajouté : microphone synthétique Chromium, IPC simulé, vérification de l'absence d'envoi automatique. Lancement impossible dans l'environnement de travail (binaire Chromium absent). Il n'est pas compté dans les tests passés.
- Rust/Tauri Windows, WebView2, vrais modèles et audio réel non testés ici. Ne pas annoncer une version installable prête.

## Recette manuelle Windows 10/11

1. Installer et lancer manuellement STT/TTS conformément à leurs README, démarrer Ollama local ; autoriser les permissions vocales. Vérifier que sans permission les boutons ne peuvent pas ouvrir le micro.
2. Maintenir pour parler ; attendre « Écoute en cours », prononcer une phrase, relâcher. Vérifier que le texte apparaît sans envoi et que l'indicateur micro Windows s'éteint. Répéter en relâchant très vite.
3. Activer « Écouter Ultron / Jarvis (10 s) ». Prononcer « Ultron, affiche mes projets ». Vérifier le brouillon. Refaire avec une phrase sans mot d'éveil, un mot isolé, une annulation, une navigation et un changement de fenêtre. La boîte d’autorisation initiale peut annuler le cycle par perte de focus ; recommencer une fois autorisée.
4. Générer une réponse locale puis tester lecture, double clic, annulation pendant synthèse et navigation. Vérifier qu'aucune lecture tardive n'est déclenchée.
5. Mesurer sur le poste : latence de transcription (médiane/p95), rappel sur 20 phrases ciblées, faux déclenchements sur 30 phrases négatives, absence d'écoute hors de la fenêtre. Aucune estimation de performance n'est substituée à ces mesures.

## Prochain lot

Priorité : recette Windows et revue/coordination PR #3 ; ensuite wake-word dédié local (choix sur mesure et mesure des faux déclenchements), vision locale avec consentement capture par capture, puis orchestration réelle Claude Code/Codex dans un espace isolé. Toujours budget supplémentaire 0 €, sans lancement automatique de CLI, ni permission élargie.
