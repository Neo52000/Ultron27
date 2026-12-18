# Service de reconnaissance vocale (français, local)

Ce service transcrit la voix avec Faster-Whisper (licence MIT) sur le processeur. Il écoute uniquement sur 127.0.0.1, exige un jeton, ne télécharge rien et ne garde aucun texte dans ses journaux.

## Installation (une seule fois, à la main)

1. Installe Python 3.10 ou plus récent depuis python.org.
2. Dans un terminal : `python -m venv C:\ultron\venv` puis `C:\ultron\venv\Scripts\pip install faster-whisper`
3. Télécharge toi-même un modèle dans un dossier local, par exemple le modèle `Systran/faster-whisper-small` (licence MIT) depuis Hugging Face, dans `C:\ultron\models\whisper-small`. Le service ne télécharge jamais rien.

Sans carte NVIDIA, prends le modèle `small` (bon compromis en français) ou `base` si ton processeur est lent. Mesure avec bench.py avant de choisir.

## Lancement

`C:\ultron\venv\Scripts\python services\stt\server.py --data-dir "%APPDATA%\fr.neo52000.ultron27" --model-dir C:\ultron\models\whisper-small`

Le service crée le fichier `stt.token` dans le dossier de données d'ULTRON27, que l'application lit toute seule.

## Utilisation

1. Dans ULTRON27, ouvre Sécurité et coûts et coche « Écouter le micro » (confirmation demandée).
2. Dans l'onglet Assistant IA, maintiens « Maintenir pour parler », parle, relâche. Le texte arrive dans le champ de saisie, tu le relis puis tu l'envoies.

## Mesure de vitesse

`C:\ultron\venv\Scripts\python services\stt\bench.py --model-dir C:\ultron\models\whisper-small un-fichier-16k-mono.wav`

## Tests

`cd services/stt` puis `python -m unittest test_server` (aucune dépendance, un faux transcripteur est utilisé).

## Limites connues

- 30 secondes d'audio au maximum par envoi.
- La qualité et la vitesse réelles dépendent de ton processeur : à mesurer sur ton PC.
- Le transfert de l'audio entre l'interface et le programme passe par une liste de nombres, donc il est volumineux pour 30 secondes.
