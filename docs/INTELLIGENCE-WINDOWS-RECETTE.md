# Recette Windows et interface Intelligence Core — lot 7 (16/12/2026)

## État constaté

Le dépôt ULTRON27 utilise Tauri 2, un frontend HTML/CSS/JS embarqué, un backend Rust et SQLite, ainsi qu'un accès Ollama en loopback. La configuration CSP limite les connexions aux canaux IPC requis ; la capacité par défaut ne donne pas d'accès système, fichiers ou HTTP via plugin. Le workflow Windows historique est exclusivement manuel (workflow_dispatch). Le présent lot n'a modifié ni Rust, ni SQLite, ni CSP, ni workflow/permissions, ni configuration des IA.

L'application V0.2.1 conserve **une seule sauvegarde de conversation**, qui n'est pas liée à un projet. C'est une limite préexistante à résoudre avant d'utiliser l'assistant avec des données de plusieurs projets. Le nouveau Core n'utilise pas cette sauvegarde et ne migre aucun historique. Son écran ne conserve aucun rapport dans la base SQLite, le stockage navigateur, les journaux ou la mémoire des moteurs.

## Installation Core autonome — recette sans téléchargement

Sur Windows 10 puis Windows 11, depuis une copie locale de **la révision revue du pilote** et Node.js déjà disponible :

```powershell
node --version
npm test
node scripts/recette-intelligence.cjs
```

Pas de npm install requis pour ces commandes : les tests utilisent des modules natifs Node et les fichiers du dépôt. Le script crée un dossier temporaire dédié avec des données fictives, installe les douze fichiers autorisés, vérifie les empreintes, exécute des commandes CLI hors ligne, désinstalle le lot et vérifie que le répertoire est vide. En cas d'échec, il préserve les fichiers résiduels pour inspection manuelle et ne lance pas de suppression récursive.

Le rapport indique la plateforme effective et les sept contrôles : dossier temporaire vide, intégrité de la copie, liste des fixtures, inventaire en lecture seule, proposition de compaction, manifeste toujours identique, retrait vérifié. windowsSmokePassed est true **uniquement** en cas de passage réel sur Windows ; ne pas assimiler ce contrôle à une recette de l'application compilée.
Sur chaque Windows : examiner les ACL du dossier de stockage privé, tester une tentative de liaison/jonction sur un dossier fictif (sans modifier les droits utilisateur), exécuter les tests Windows spécifiques, et vérifier que fichiers existants, PATH et configurations moteurs ne changent pas. Le script n'atteste pas les ACL. Ne pas traiter des données réelles tant que ces vérifications manuelles n'ont pas réussi.

## Écran Intelligence Core — rapport agrégé

Après campagne fictive ou mesurée validée par le banc, générer localement :
```powershell
$evidence = (Resolve-Path -LiteralPath 'C:\PilotLocal\evidence.json').Path
$report = node .\intelligence\cli.cjs bench-report "$evidence"
if ($LASTEXITCODE -ne 0) { throw 'Rapport refusé' }
$dest = 'C:\PilotLocal\report.json'
if (Test-Path -LiteralPath $dest) { throw 'Fichier existant : ne pas écraser' }
[System.IO.File]::WriteAllText($dest, ($report -join [Environment]::NewLine), (New-Object System.Text.UTF8Encoding($false)))
```

Ouvrir la version revue de app/index.html localement, ou ultérieurement l'application native compilée. Onglet Intelligence Core, choisir report.json. L'écran accepte exclusivement le schéma versionné d'agrégats (64 Kio max), affiche moteur/modèle/version, empreinte du protocole, 20 exercices / 40 passages, gains de tokens/temps, qualité de référence et pilote, qualité minimale, régressions et échecs de sécurité. Il refuse les champs supplémentaires, métriques contradictoires, approbation inventée et contenu injecté. Les valeurs sont rendues en texte. Le fichier importé est lu seulement sur action de l'utilisateur ; il n'est pas envoyé au moteur. Effacer retire les valeurs affichées (pas une garantie d'effacement physique de la mémoire).

Rapport synthétique : marqué SIMULATION, jamais éligible. Rapport mesuré : marqué attestation opérateur non authentifiée. L'interface ne possède pas de preuve source, ne vérifie pas l'origine du fichier et n'autorise aucun déploiement. Elle n'invente aucune valeur en l'absence de rapport. Le rapport peut contenir des identifiants de modèle/version choisis par l'opérateur ; ne pas y mettre de données sensibles. Ne pas le publier sans validation.

## Tests réels du lot

- Node 24.24.0, Linux x64 : 74 tests réussis, zéro échec, 1 ignoré (ACL Windows). Le script de recette a exécuté séparément ses sept contrôles avec succès.
- Test DOM simulé : import valide, refus d'approbation forgée, effacement des métriques et annulation de lecture tardive.
- Test navigateur Playwright préparé et syntaxiquement vérifié. Exécution tentée sur le Chromium local mais le lanceur ne dispose pas du binaire ; **contrôle visuel et navigateur réel non validés**. Aucun téléchargement supplémentaire. Pour refaire avec un navigateur déjà installé : définir ULTRON_CHROMIUM_PATH vers le binaire et exécuter node scripts/test-report-browser.cjs uniquement si Playwright est déjà disponible. Vérifie la navigation, import/effacement, absence de stockage ajouté ou requête HTTP(S), erreurs JS et largeurs 1200/640/390 px. Ce test bloque les requêtes HTTP(S) de page, ce n'est pas un audit de trafic du processus navigateur.
- Windows 10/11, Tauri/Rust, Ollama réel et accès moteur Claude/Codex : non testés. Aucun moteur lancé. Aucun coût engagé.

## Avant création des installateurs EXE/MSI

Vérifier disponibilité des outils de compilation locaux et licences, auditer les dépendances Tauri/Rust et lockfiles, réaliser les tests Windows ci-dessus et compiler localement en environnement autorisé (pas de workflow facturable). Relever les limites des installateurs non signés, ne pas désactiver les protections Windows. Vérifier la réversibilité et l'absence de changement sur les projets existants. La PR reste en brouillon. Le module Core ne constitue pas encore une release Windows générale.
