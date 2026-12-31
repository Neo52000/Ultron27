# Service de synthèse vocale (français, local)

Ce service lit les réponses d'ULTRON27 à voix haute avec Piper. Il écoute uniquement sur 127.0.0.1, exige un jeton, ne télécharge rien et ne garde aucun texte dans ses journaux.

## Licences

- Piper (version actuelle, dépôt OHF-Voice/piper1-gpl) est sous GPL-3.0. Il tourne ici comme programme séparé que tu installes toi-même. ULTRON27 ne l'embarque pas. Pour un usage personnel sur ton PC, c'est sans contrainte.
- Chaque voix a sa propre licence. Vérifie-la avant tout usage commercial ou toute redistribution. La voix `fr_FR-siwis-medium` est annoncée sous CC BY 4.0 (mention de l'auteur à conserver).

## Installation (une seule fois, à la main)

1. Python 3.10 ou plus récent.
2. `python -m venv C:\ultron\venv-tts` puis `C:\ultron\venv-tts\Scripts\pip install piper-tts`
3. Télécharge toi-même une voix française dans `C:\ultron\voices` : les deux fichiers `fr_FR-siwis-medium.onnx` et `fr_FR-siwis-medium.onnx.json` (dépôt rhasspy/piper-voices sur Hugging Face, dossier fr/fr_FR/siwis/medium). Le service ne télécharge jamais rien.

## Lancement

`C:\ultron\venv-tts\Scripts\python services\tts\server.py --data-dir "%APPDATA%\fr.neo52000.ultron27" --voice C:\ultron\voices\fr_FR-siwis-medium.onnx`

Le service crée `tts.token` dans le dossier de données d'ULTRON27. L'application le lit toute seule.

## Utilisation

1. Dans ULTRON27, ouvre Sécurité et coûts et coche « Lire les réponses à voix haute ».
2. Dans Assistant IA, clique sur « Lire la réponse ». Un second clic arrête la lecture.

## Pourquoi pas la voix du navigateur

La synthèse intégrée à WebView2 peut utiliser des voix « en ligne » de Microsoft. Le texte partirait alors sur Internet. Elle est donc volontairement absente.

## Tests

`cd services/tts` puis `python -m unittest test_server` (aucune dépendance, un faux synthétiseur est utilisé).

## Limites

- Vitesse et qualité réelles à vérifier sur ton PC.
- 2000 caractères au maximum par lecture.
- Le son transite sous forme de liste de nombres entre le programme et l'interface, donc il est volumineux pour de longs textes.
