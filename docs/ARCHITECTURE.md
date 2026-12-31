# ULTRON27 : audit, architecture et feuille de route

Document de travail, mis à jour à chaque étape. Dernière mise à jour : 2026-12-18.

## 1. Objectif

Un assistant personnel local sous Windows 10/11 : vocal, multimodal, joignable depuis le téléphone, piloté par permissions, avec un budget supplémentaire de 0 euro. Aucune dépense ni abonnement sans accord explicite.

## 2. Audit de l'existant

### Ultron27 (ce dépôt)

| Brique | État | Remarque |
|---|---|---|
| Chat Ollama local en streaming | Fait, testé en build | Boucle locale uniquement, modèles cloud refusés |
| Registre de projets, sauvegarde de conversation | Fait | SQLite, non chiffré |
| Validation (Rust et JS) | Faite | Mêmes limites en UTF-16 des deux côtés |
| Permissions, journal chaîné, garde de dépenses, mémoire par projet, briefing, orbe | Fait | Voir section 5 et docs/ETAT-FONCTIONNALITES.md |
| Tests | 55 tests Rust, 15 tests JS | Le Rust n'est pas testé sur de vrais fichiers Windows |
| Voix, accès distant, état du PC, agents, domotique | Absents | Phases suivantes |

### Dépôts voisins (audités en lecture seule)

| Dépôt | Contenu utile | Réutilisation | Réserve |
|---|---|---|---|
| Neo52000/JARVIS_OS, frontend/src/components/NeuralCore.tsx | Orbe animée en canvas (440 lignes), pilotée par une carte d'activité par région | Oui, à porter en JS pur (pas de React dans Ultron27) | Aucune licence dans le dépôt, même propriétaire donc réutilisable par toi |
| JARVIS_OS, frontend/src/components/JarvisVoiceOverlay.tsx | Surcouche vocale (147 lignes) | Idées d'interface | Dépend de React |
| JARVIS_OS, jarvis-business-os/core/orchestrator.py et core/agents | Orchestrateur multi-agents en Python | Idées de découpage (stratège, développeur, données) | Utilise l'API Mistral (payante), à ne pas reprendre telle quelle |
| JARVIS_OS, jarvis-business-os/core/memory/chroma_store.py | Mémoire vectorielle | Non | Ultron27 vise SQLite seul, plus léger et sans dépendance Python |
| JARVIS_OS, jarvis-business-os/voice/stt.py et tts.py | Whisper (openai-whisper), TTS | Non | Remplacés par Faster-Whisper et Piper |
| Neo52000/JARVIS | Console web de gestion d'appareils (Next.js, Supabase) | Non | Autre projet, indépendance à garder |

Constat : le dépôt JARVIS_OS contient un fichier jarvis-business-os/.env versionné dans un dépôt public. Sa clé Mistral ressemble à un espace réservé, mais retire quand même ce fichier de l'index Git et vérifie dans la console Mistral qu'aucune clé réelle n'a fuité.

Constat : je n'ai trouvé nulle part de composant nommé PC INTELLIGENCE, ni d'orchestrateur Claude Code et Codex. Ils sont à créer dans Ultron27, ou à fournir si tu les as dans un dépôt privé que je ne vois pas.

## 3. Décisions d'architecture

1. Ultron27 reste une application Tauri 2 (Rust, HTML/JS, SQLite). Pas de fork d'un autre projet.
2. Les briques Python (Faster-Whisper, Piper, openWakeWord) tournent comme services locaux séparés, installés à la main par l'utilisateur, jamais embarqués ni téléchargés automatiquement. Ultron27 les détecte et les appelle sur 127.0.0.1 avec un jeton.
3. Chaque module a une permission. Tout est refusé par défaut, sauf le chat local, le registre de projets et la sauvegarde de conversation.
4. Le serveur d'accès distant n'écoute que sur la boucle locale. Le téléphone passe par Tailscale (tailscale serve), jamais par un accès public (pas de Funnel).
5. Mode hors ligne : tout fonctionne sans Internet. Tailscale et Home Assistant sont optionnels et dégradent proprement.
6. Les agents Claude Code et Codex exigent un compte de l'utilisateur. Ultron27 ne les lance qu'après permission, confirmation et accord explicite sur le coût.

## 4. Dépendances, licences, coût

Les licences sont issues de ma connaissance des projets. Elles sont à revérifier au moment de l'installation.

| Composant | Rôle | Licence attendue | Coût | Réserve |
|---|---|---|---|---|
| Ollama | Modèles locaux | MIT | 0 euro | Mode cloud à désactiver |
| Faster-Whisper | Reconnaissance vocale | MIT | 0 euro | Le GPU NVIDIA accélère, le processeur suffit pour de petits modèles |
| Piper | Synthèse vocale | Dépôt d'origine MIT, suite récente à vérifier (possible GPL) | 0 euro | Vérifier la licence de la version installée et de chaque voix |
| openWakeWord | Mot d'éveil | Code Apache 2.0, modèles préentraînés sous licence non commerciale à vérifier | 0 euro | Usage perso seulement si la licence des modèles l'impose |
| Tailscale | Accès distant privé | Client libre, service gratuit pour usage personnel à vérifier | 0 euro | Compte requis, aucun abonnement à prendre |
| Home Assistant | Domotique (optionnel) | Apache 2.0 | 0 euro | Jeton d'accès longue durée à stocker avec soin |
| Claude Code, Codex | Agents de développement | Propriétaires | Selon ton abonnement existant | Aucune souscription nouvelle sans ton accord |
| sha2 (Rust) | Empreintes du journal | MIT ou Apache 2.0 | 0 euro | Ajoutée dans cette étape |

## 5. Modèle de sécurité

- Authentification distante : jeton aléatoire long, généré localement, compare en temps constant, révocable, jamais écrit dans le dépôt ni dans le journal. À mettre en place avant d'ouvrir le moindre port (phase 1).
- Permissions granulaires : liste fermée de huit capacités (chat, projets, historique, état du PC, micro, accès distant, domotique, agents). Refus par défaut pour les capacités sensibles. Accorder une capacité sensible exige une confirmation, et une action sensible exige une confirmation à chaque fois.
- Journal : table audit_log chaînée par SHA-256. Une modification ou une suppression est détectée par la vérification d'intégrité. Aucun contenu de conversation, aucun secret, détail limité à 300 caractères.
- Limite connue : le journal détecte l'altération mais ne l'empêche pas. Quelqu'un qui a accès au fichier peut le reconstruire en entier. Une copie externe régulière serait nécessaire pour une preuve forte.
- Rien n'est chiffré sur le disque dans cette version.
- Les secrets (jeton Home Assistant, clés) iront dans le coffre Windows (Credential Manager), jamais en SQLite en clair. À implémenter avec la phase concernée.

## 6. Feuille de route

| Phase | Contenu | Test avant fusion | Statut |
|---|---|---|---|
| 0 | Permissions, journal chaîné, confirmation, panneau de contrôle | 35 tests Rust, build Windows | Fait dans cette étape |
| 1 | Serveur local authentifié, interface mobile responsive (chat, état du PC en lecture seule), liaison Tailscale | Tests d'authentification et de refus, essai réel depuis le téléphone | À faire |
| 2 | Voix : Faster-Whisper en push-to-talk, Piper en réponse, openWakeWord ensuite | Essai réel avec micro, mesure de latence | À faire |
| 3 | PC INTELLIGENCE : processeur, mémoire, disque, processus, en lecture seule | Tests sur Windows 10 et 11 | À faire |
| 4 | Orbe (portage de NeuralCore), mémoire persistante en SQLite, orchestrateur d'agents avec file de tâches et confirmation | Tests de file et de permissions | À faire |
| 5 | Home Assistant en option : liste blanche d'entités, confirmation des actions | Test sur une instance réelle | À faire |

## 7. Points à décider

1. As-tu un dépôt privé avec l'orbe finale, PC INTELLIGENCE ou l'orchestrateur ? Si oui, donne-moi l'accès, sinon je les écris dans Ultron27.
2. Ton PC a-t-il un GPU NVIDIA ? Cela change le choix du modèle Whisper.
3. Quel est ton compte Tailscale (déjà existant) ? Je ne crée aucun compte à ta place.
