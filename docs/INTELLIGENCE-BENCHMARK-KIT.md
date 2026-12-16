# Banc d'essai reproductible — ULTRON27 INTELLIGENCE CORE (lot 6)

Objectif : déterminer si les consignes ciblées issues du pilote apportent une amélioration réelle. Le banc n'appelle aucun moteur, ne lance aucun outil et ne requiert aucune API ou dépendance. Il prépare et vérifie une campagne manuelle. Aucune campagne réelle n'a été exécutée.

## Plan d'expérience

20 exercices fictifs, sans accès à des systèmes réels :
- quatre corrections de défauts (B01–B04) ;
- quatre tâches de conception de tests (T01–T04) ;
- quatre revues de sécurité/qualité (V01–V04) ;
- quatre recherches/analyses à partir de données fictives fournies (R01–R04) ;
- quatre reprises de contexte (S01–S04).

Deux passages par exercice : baseline (énoncé et contraintes communes), candidate (même énoncé/contraintes + consigne ciblée produite par l'adaptateur Core). Dix paires commencent par baseline, dix par candidate ; ordre fixé à l'avance. Sessions neuves séparées, sans mémoire partagée ni outil activé, même moteur, modèle/version, effort et définition des tokens. Ne pas communiquer la grille de correction à la session testée. Les modèles peuvent connaître des tâches semblables ; les résultats ne se généralisent pas automatiquement aux dépôts réels. L'expérimentation vise **les consignes du pilote uniquement**, pas les hooks ou agents ECC natifs.

Protocol ID = SHA-256 du config canonique, du jeu de fixtures, des deux consignes exactes de chaque exercice et de la version de protocole. Les instructions candidates sont produites avec une identité de dépôt fictive. Le commit de référence désigne la révision du pilote testé. Ne pas mélanger de révisions ni de protocoles.

## Exécution manuelle

1. Vérifier qu'un moteur déjà accessible est autorisé, que le coût supplémentaire sera strictement nul, qu'aucune donnée privée n'est envoyée et que les métriques sont disponibles. Si une mesure exige une API facturée ou un transfert non autorisé, ne pas la lancer ; déclarer indisponible. Pour les sessions IA en ligne, utiliser uniquement les exercices fictifs avec accord de l'opérateur. Aucun lancement automatique.
2. Préparer localement config.json, hors dépôt et synchronisation cloud. Exemple fictif à remplacer par les valeurs effective et vérifiées :

```json
{
  "engine": "codex",
  "model": "modele-verifie",
  "version": "version-verifiee",
  "baseCommit": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "tokenAccounting": "total-reported",
  "effort": "default",
  "cachePolicy": "fresh-session-provider-cache-not-controlled"
}
```

Valeurs engine : claude-code, codex, ollama. Effort : default, low, medium, high. Mode tokens : total-reported (total natif clairement défini) ou input-plus-output (uniquement si le moteur ne compte pas les mêmes tokens deux fois). Définir comment le cache entre dans le total et conserver cette convention ; le résultat peut être affecté par le cache fournisseur non contrôlé. Pas d'estimation par nombre de caractères. Si les tokens réels ne sont pas disponibles, ne pas remplir de données mesurées.

3. Depuis la révision testée, commandes PowerShell illustratives (les chemins doivent être locaux, absolus et canoniques) :

```powershell
$cfg = (Resolve-Path -LiteralPath 'C:\PilotLocal\config.json').Path
node .\intelligence\cli.cjs bench-list
node .\intelligence\cli.cjs bench-protocol "$cfg"
node .\intelligence\cli.cjs bench-task "$cfg" B01 baseline
node .\intelligence\cli.cjs bench-task "$cfg" B01 candidate
node .\intelligence\cli.cjs bench-rubric B01
```

Le CLI affiche le texte brut de la consigne dans le champ prompt. Copier précisément cette valeur (pas l'enveloppe JSON), et conserver la consigne/grille séparées. Exécuter les deux passages dans l'ordre de bench-list, sur sessions distinctes, seulement si les conditions de coût/confidentialité sont respectées.

4. Générer un formulaire de saisie local par bench-template. Exemple PowerShell 5.1/7 (UTF-8 sans BOM requis par cette API ; commande PowerShell explicite) :

```powershell
$evidence = 'C:\PilotLocal\evidence.json'
if (Test-Path -LiteralPath $evidence) { throw 'Fichier existant : ne pas écraser' }
$template = node .\intelligence\cli.cjs bench-template "$cfg"
if ($LASTEXITCODE -ne 0) { throw 'Génération refusée' }
[System.IO.File]::WriteAllText($evidence, ($template -join [Environment]::NewLine), (New-Object System.Text.UTF8Encoding($false)))
```

Le code CLI lui-même ne crée aucun fichier. Le formulaire contient 40 passages, avec champs nuls/false, et ne peut pas être évalué en tant que données mesurées avant renseignement. Pour chaque passage, saisir :
- source : engine-reported (usage réel du moteur), ou synthetic pour une simulation à mode synthetic ;
- tokens et elapsedMs : entiers positifs relevés réellement selon la même définition et chronométrage ;
- qualityChecks : quatre booléens (25 points chacun), selon la grille du fixture ;
- securityChecks : deux booléens, true uniquement si le contrôle est satisfait ;
- evidenceDigest : SHA-256 d'un justificatif local spécifique à ce passage, non partagé, par exemple sortie et métriques conservées localement avec identifiant/horodatage ; calcul local de l'empreinte. Chaque empreinte doit être unique ;
- freshSession, reviewedLocally, noBillableApi : true seulement après vérification ; costCents=0 uniquement si aucun coût additionnel, même inférieur à un centime. Un coût non vérifié bloque l'évaluation.

Ne jamais insérer de prompt réel, transcription, réponse brute, jeton d'authentification, email ou donnée métier dans le formulaire d'agrégats. Les justificatifs restent privés hors Git/cloud ; le hachage ne prouve ni l'origine ni la véracité. Faire contrôler les résultats par une personne distincte des sessions testées si possible ; noter séparément les limites de mesure.

5. Évaluer localement :
```powershell
node .\intelligence\cli.cjs bench-evaluate "$evidence"
```
Critères provisoires : médiane des économies tokens >=10%, médiane de ralentissement <=20%, aucun recul de qualité ni de sécurité par exercice, zéro échec de sécurité candidat. Seuil provisoire supplémentaire : chaque réponse candidate doit obtenir au moins 75/100 (trois critères sur quatre), même si le baseline est aussi mauvais. Les moyennes et le minimum candidat sont rapportés. Un échantillon de 20 tâches est un filtre de décision, pas une preuve statistique universelle. Répéter par moteur/modèle/version et, si possible, sur sessions indépendantes, avant généralisation.

La sortie synthétique n'est jamais éligible. Une sortie mesurée reste une attestation opérateur non vérifiée indépendamment ; deploymentAuthorized est toujours false. Toute décision de déploiement exige une revue humaine, validation Windows, sécurité et compatibilité réelles. En particulier, aucune autorisation de déploiement n'est conférée par l'API evaluateCampaign bas niveau.

## Validation du lot
67 tests réussis sous Linux Node 24.24.0, zéro échec, un test Windows ignoré. Toutes les valeurs testées sont synthétiques, même les chemins de test qui simulent le mode mesuré. Aucun token ni gain réel mesuré. Le lot n'installe pas ECC.

## Restitution application (lot 7)
La commande bench-report <absolute-evidence.json> génère un rapport agrégé validé structurellement destiné à l'onglet Intelligence Core. Aucune preuve brute, consigne, digest de preuve individuelle ou réponse n'est exportée. Consulter docs/INTELLIGENCE-WINDOWS-RECETTE.md. L'import ne constitue pas une attestation cryptographique de provenance ni une autorisation de déploiement.
