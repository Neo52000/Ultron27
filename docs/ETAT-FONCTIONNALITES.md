# État réel des fonctionnalités

Règle : une fonction n'est « validée » que si elle a un test automatisé qui passe ET que le build Windows complet réussit. Une fonction qui dépend d'un micro, d'un écran ou d'Ollama réel reste « à valider sur ton PC » tant que je ne l'ai pas vue tourner. Dernière mise à jour : 2026-12-19 (lot voix uniquement).

| Fonctionnalité demandée | Statut | Preuve | Reste à faire |
|---|---|---|---|
| Activation vocale « Ultron » ou « Jarvis » | Pilote volontaire de 10 s, code et tests simulés | Détection en début de transcription, brouillon seulement, annulation et refus testés | Recette micro sous Windows, mesure de latence et des faux déclenchements ; aucune écoute permanente ni modèle de mot d’éveil entraîné |
| Orbe holographique animée | Implémentée, validée par tests unitaires | 6 tests JS (géométrie, états, rendu sur canvas simulé), build réussi | Vérifier le rendu visuel et la fluidité sur ton PC |
| Reconnaissance vocale locale en français | Code écrit, transcription réelle à valider sur ton PC | 10 tests Python du service (jeton, formats, taille, adresse locale, erreurs), 7 tests Rust (WAV, jeton, réponse), 3 tests JS (encodage WAV), tests de cycle microphone et d’annulation | Installer Faster-Whisper, télécharger un modèle toi-même, lancer bench.py pour mesurer la vitesse sur ton processeur, tester avec ta voix |
| Identification vocale du propriétaire | Non commencée | Aucune | Empreinte vocale locale, seuil à calibrer avec ta voix (modèle sous licence CC BY 4.0) |
| Synthèse vocale naturelle | Code écrit, voix réelle à valider sur ton PC | 9 tests Python du service, 5 tests Rust (texte, JSON, audio), permission voice_speak testée. Licence : Piper GPL-3.0 en programme séparé, voix siwis CC BY 4.0 | Installer Piper, télécharger la voix toi-même, écouter la qualité et la latence |
| Compréhension multimodale de l'écran | Non commencée | Aucune | Capture d'écran locale et modèle de vision Ollama, avec permission et confirmation |
| Contrôle sécurisé des applications Windows | Non commencé | Aucune | Permission dédiée, UI Automation, confirmation avant chaque action, liste blanche d'applications |
| Ollama et modèles locaux | Implémentée, validée en build | Streaming, adresse locale seule, 11 tests de validation et de flux | Essai avec un vrai modèle installé |
| Orchestration Claude Code et Codex | Pilote de préparation manuelle, pas d’exécution | Intelligence Core et adaptateur de consignes hors ligne, import des rapports agrégés | File de tâches, contrôle des permissions, confirmation, mesures sur les moteurs réels ; aucun lancement autonome |
| Mémoire persistante cloisonnée par projet | Implémentée, validée par tests | 7 tests Rust (cloisonnement, suppression croisée impossible, injection SQL, limites), build réussi | Vérifier l'interface dans l'application |
| Briefing quotidien | Implémenté, validé par tests | 4 tests Rust, build réussi | Sources externes (agenda, courrier) volontairement absentes pour rester local |
| Gestion centralisée des permissions | Implémentée, validée | 8 tests Rust, panneau dans l'onglet Sécurité | Ajouter les permissions des futurs modules |
| Protection contre les dépenses non autorisées | Implémentée, validée par tests | 8 tests : budget nul par défaut, confirmation, plafond cumulé, adresses externes refusées | Brancher les futurs fournisseurs payants sur authorize() |
| Distribution EXE et MSI | Validée | Build Windows réussi, artefacts produits | Signature du code (payante, non engagée) |
| Distribution portable | Validée au build, à essayer sur ton PC | Étape réussie, artefact passé de 6,8 à 11 Mo | Lancer l exécutable portable sur Windows 10 et 11 (WebView2 requis) |
| Aucune régression | Contrôlée par tests | 55 tests Rust et 15 tests JS | Essai réel sur ton PC |

## Contraintes de confidentialité appliquées dans le code

- Seule l'adresse locale d'Ollama est joignable (contrôle centralisé, testé contre une quinzaine d'adresses piégées).
- Budget par défaut : 0 centime. Toute dépense exige un budget fixé et une confirmation.
- Le journal des actions ne contient jamais le texte des conversations.
- La mémoire d'un projet est inaccessible depuis un autre projet.
- Aucun téléchargement automatique de modèle.
