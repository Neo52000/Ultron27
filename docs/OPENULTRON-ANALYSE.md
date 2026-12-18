# Analyse d'OpenUltron et comparaison avec ULTRON27

Dépôt analysé : codeWithNitish01/OpenUltron, commit 997ff41 du 2026-12-17, lu en entier en lecture seule. Ce document décrit ce que j'ai réellement lu dans le code. Les chiffres de performance sont ceux annoncés par l'auteur, je ne les ai pas mesurés.

## 1. Fiche d'identité

| Critère | OpenUltron | ULTRON27 |
|---|---|---|
| Licence | Apache 2.0, dérivé d'OpenJarvis (Stanford), avis dans NOTICE | Aucune décidée |
| Taille | 2 285 fichiers, 116 Mo (dont 74 Mo dans desktop), 688 fichiers de tests Python | 30 fichiers, 35 tests Rust et 9 tests JS |
| Stack | Python 3, FastAPI, Tauri 2 pour la fenêtre, React et three.js pour l'interface, un espace de travail Rust en parallèle | Tauri 2, Rust, HTML et JS purs, SQLite |
| Installation | Python et nombreuses dépendances (openai, datasets, posthog, python-telegram-bot, onnxruntime, torch via Kokoro) | Un seul exécutable, aucune dépendance à l'exécution hormis WebView2 |
| Réseau par défaut | Serveurs sur 127.0.0.1, mais le mode Pilot et le cerveau passent par des modèles distants gratuits (OmniRoute, NVIDIA) | Ollama sur 127.0.0.1 uniquement, modèles cloud refusés |
| Télémétrie | Client PostHog présent, mais désactivé définitivement dans cette version (la fonction de contrôle renvoie toujours faux) | Aucune |

Conclusion de structure : OpenUltron est un produit complet et lourd, ULTRON27 est un noyau léger et sûr. Les deux n'ont pas le même parti pris sur la confidentialité. Je ne fusionne pas les deux bases, j'emprunte des idées.

## 2. Ce qu'OpenUltron fait, composant par composant

| Fonction | Où | Technique | Réutilisable dans ULTRON27 | Réserve |
|---|---|---|---|---|
| Mot d'éveil | ultron_desktop.py | Aucun détecteur « Ultron » prêt à l'emploi n'existe. L'auteur utilise un petit modèle Whisper (tiny.en) qui transcrit chaque courte rafale sonore et cherche le mot par expression régulière. openWakeWord n'est cité que pour la taille des trames | Idée oui, code non | Modèle anglais, mauvais pour le français. Faux déclenchements possibles. Un vrai modèle openWakeWord « ultron » demande un entraînement |
| Reconnaissance vocale | speech/faster_whisper.py | Faster-Whisper (MIT), int8 sur processeur | Oui (même composant que ta demande) | Prendre un modèle multilingue (small) pour le français, la latence dépend du processeur |
| Identification du propriétaire | voice_id.py | Empreinte vocale moyenne (3 phrases lues), modèle WeSpeaker ResNet34 via onnxruntime, seuil 0,3 | Idée oui | Modèle sous licence CC BY 4.0 (attribution obligatoire), téléchargé depuis Hugging Face. L'auteur annonce 0,36 à 0,54 pour lui et environ 0,1 pour les autres voix, sur un seul locuteur. Insuffisant pour une preuve |
| Synthèse vocale | speech/kokoro_tts.py et autres | Kokoro en local, avec options payantes (ElevenLabs, OpenAI, Cartesia) | Kokoro ou Piper seulement | Les options payantes sont à exclure par construction |
| Orbe | widget_orb (images webp) et frontend (three.js) | Cinq états animés (veille, écoute, réflexion, parole, erreur) | Concept oui, je réécris en canvas | Les images et la tête 3D (CC BY 3.0) ne sont pas à reprendre |
| Pilot (contrôle des applications) | server/pilot_mode.py, desktop_control.py | UI Automation Windows, contrôles numérotés envoyés à un modèle, clics automatiques | Principe oui | Les contrôles de la fenêtre active partent vers un modèle distant gratuit. Chez toi, ce doit être un modèle local, avec confirmation avant chaque clic sensible |
| Compréhension de l'écran | README | Modèle de vision local | Oui avec un modèle de vision Ollama | Gourmand en mémoire |
| Sécurité | security/ (capacités, injection, SSRF, sandbox, audit) | Modèle de capacités avec motifs, détection d'injection | Idées oui | Très volumineux. ULTRON27 a déjà ses permissions et son journal chaîné |
| Mémoire | memory/ | Mémoire de l'assistant | Idée | Non cloisonnée par projet à ma lecture |
| Briefing | agents/morning_digest.py | Résumé du matin (agenda, mail) | Idée | Dépend de comptes Google |
| Orchestration | agents, a2a, workflow | Agents et workflows | Idée | Pas d'orchestration Claude Code ou Codex trouvée |

## 3. Risques de confidentialité relevés dans OpenUltron

1. Le mode Pilot et le cerveau passent par des modèles hébergés. Le contenu de l'écran et de la voix transcrite peut quitter le PC.
2. Un client PostHog est inclus, désactivé par un verrou dans cette version. Il faut surveiller que ce verrou ne saute pas aux mises à jour.
3. Le modèle de voix se télécharge automatiquement. ULTRON27 interdit tout téléchargement automatique.
4. Plusieurs sous-systèmes (Telegram, Gmail, Google Calendar) élargissent la surface d'attaque.

## 4. Décision de réutilisation

| Choix | Décision |
|---|---|
| Copier du code OpenUltron | Non. J'écris mes propres versions, ce qui évite aussi les obligations Apache 2.0 de copie (si du code est un jour copié, il faudra reporter le NOTICE) |
| Reprendre les idées | Oui : reconnaissance d'un propriétaire par empreinte, cinq états de l'orbe, contrôles numérotés pour piloter une fenêtre, confirmation avant action |
| Dépendances Python | Seulement en services séparés optionnels, jamais requises |
| Modèles de voix et licences | Attribution à prévoir pour WeSpeaker (CC BY 4.0). Vérifier chaque licence à l'installation |

## 5. Application de ces décisions dans ULTRON27

Voir docs/ARCHITECTURE.md pour la feuille de route et docs/ETAT-FONCTIONNALITES.md pour l'état réel de chaque fonction demandée.
