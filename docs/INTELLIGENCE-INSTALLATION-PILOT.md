# Installation portable et réversible — Lot 5 (16/12/2026)

Ce pilote Node est indépendant de l'application Tauri et d'ECC. Ne pas mettre en production ni remplacer l'installation ULTRON27 existante. Il ne lance aucun moteur IA et ne modifie aucun fichier de configuration d'un moteur. Il ne télécharge rien, ne demande pas de privilège administrateur, n'inscrit rien dans le registre/PATH, ne crée aucun service, tâche planifiée ou hook. Aucun coût supplémentaire.

## Prérequis

- Obtenir localement la révision revue de la branche pilote, sans installer ECC ni npm install. Vérifier la provenance du code ; le manifeste SHA-256 est un contrôle d'intégrité local, pas une signature de publication.
- Node.js déjà disponible (tests Linux réalisés avec 24.24.0 ; viser une version LTS compatible Windows 10/11, à vérifier). Ne pas installer de dépendances pour utiliser ces modules.
- Répertoire parent local, existant, absolument identifié, canonique, privé, hors dépôt Git, hors synchronisation cloud et partage réseau. Pas de lien, jonction ou ACL donnant accès à d'autres utilisateurs. Le programme ne peut pas prouver l'ACL Windows. Vérifier les droits dans les propriétés de sécurité Windows avant l'usage. Rester dans un environnement local maîtrisé : aucune protection garantie contre une modification hostile concurrente.
- Le programme utilise un dossier dédié nommé ULTRON27-Intelligence-Core ; il n'adopte pas un dossier préexistant.

## Commandes PowerShell (exemples manuels, non exécutés sous Windows)

Depuis la racine du dépôt local revu, après avoir créé et vérifié le répertoire parent choisi :

```powershell
$parent = (Resolve-Path -LiteralPath 'C:\Users\VotreNom\AppData\Local\ULTRON27-Pilot').Path
node .\intelligence\install-pilot.cjs status "$parent"
node .\intelligence\install-pilot.cjs install "$parent" --confirm
$cli = Join-Path $parent 'ULTRON27-Intelligence-Core\cli.cjs'
node $cli --help
```

Installation : liste fixe de douze modules locaux (lot 7) ; copie exclusive, manifeste des hachages, vérification immédiate. En cas d'échec partiel, inspecter le dossier ; aucun nettoyage récursif automatique. Les scripts ne créent pas le parent.

Audit d'un projet local déjà autorisé, par exemple :
```powershell
$project = (Resolve-Path -LiteralPath 'C:\Projets\MonProjet').Path
node $cli audit "$project"
```
Le JSON est un inventaire réduit, pas un export des commandes, secrets ou permissions effectives. Ne pas rediriger le résultat vers un service externe.

Prévisualisation de consigne par tâche : fournir l'ID GitHub, le nom owner/repo et le commit effectivement vérifiés. Exemple fictif :
```powershell
node $cli preview 123 owner/repo aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa claude-code review
node $cli compaction codex
```
Aucun agent lancé ni fichier créé par ces commandes. Le CLI ne propose que des consignes à lire/copier dans une session existante autorisée. Les métadonnées du dépôt sont fournies par l'opérateur, non vérifiées via Git.

## Compaction et moteurs

- Claude Code : la documentation officielle présente CLAUDE_CODE_AUTO_COMPACT_WINDOW. Ne proposer 200000 qu'après vérification de la version et du modèle/install réel ; conserver les settings existants. Documentation : https://code.claude.com/docs/en/claude-code-on-the-web ; https://code.claude.com/docs/en/settings.
- Codex : le schéma officiel documente model_auto_compact_token_limit (et son mode de comptage). Proposer 200000 seulement si le contexte effectif est suffisant, la version est compatible et la configuration effective a été inspectée. Ne jamais substituer la variable de Claude ni modifier le scope natif. Documentation : https://developers.openai.com/codex/config-reference/ ; https://developers.openai.com/cookbook/examples/codex/iterating-development-workflows-with-codex.
- Le helper compactionProposal exige une attestation explicite de connaissance de la valeur existante, de la version et d'une fenêtre modèle strictement supérieure à 200000 pour émettre une proposition sur un réglage absent. C'est une borne conservatrice du pilote, pas une détection automatique. Si une valeur différente existe, elle est préservée et signalée. Si une valeur 200000 existe, la préserver (sans attester de son efficacité).
- Ollama / autres moteurs : aucun équivalent technique attesté ; consignes manuelles uniquement.
- L'API bas niveau de mémoire exige windowsAclConfirmed:true sous Windows avant lecture/écriture ; cette valeur est une déclaration de l'appelant, non une vérification d'ACL. Le CLI n'expose pas la mémoire persistante. Les instantanés ne doivent pas être rangés dans le dossier du programme.

## Désinstallation

Depuis exactement la même révision source du pilote :
```powershell
node .\intelligence\install-pilot.cjs status "$parent"
node .\intelligence\install-pilot.cjs uninstall "$parent" --confirm
```
Le programme ne retire que les douze modules de ce lot et leur manifeste si **tous** correspondent aux fichiers de confiance de cette révision et qu'aucun contenu supplémentaire n'existe. Refus en cas de lien, dossier étranger, fichier modifié, manquant ou ajouté. Pas de suppression de mémoire, de fichier de projet ou d'autre dossier. Sauvegarder manuellement les données propres à l'utilisateur si nécessaire. Pour mettre à jour : vérifier, désinstaller avec la version d'origine, installer une nouvelle version revue. Ne pas écraser une ancienne version. Une opération interrompue peut laisser un état partiel ; ne pas relancer une suppression de force.

## Validation

Node 24.24.0 sous Linux : 55 tests réussis, 0 échec, 1 ignoré (contrôle spécifique Windows). Essais sur dossiers temporaires. Windows 10/11, ACL, exécution réelle de Claude/Codex et intégration Tauri restent non validés. Aucune campagne réelle de consommation de tokens ni de qualité n'a été exécutée.

Mise à jour lot 6 : le programme inclut le banc d'essai hors ligne et l'audit de métadonnées npm. Si une ancienne installation du lot 5 existe, utiliser sa révision source originale pour la désinstaller avant d'installer ce lot. Résultats et protocole : docs/INTELLIGENCE-BENCHMARK-KIT.md. Tests cumulés Linux : 66 réussis, 0 échec, 1 ignoré (Windows).

Mise à jour lot 7 : bench-report produit seulement le JSON agrégé destiné à l'écran Intelligence Core de l'application. L'installateur dispose de douze modules. Pour vérifier une installation Windows hors ligne (Node déjà présent), voir docs/INTELLIGENCE-WINDOWS-RECETTE.md. Tests cumulés Linux : 74 réussis, zéro échec, un ignoré (Windows).

## Extension PC INTELLIGENCE

L’installateur actuel vérifie **19 fichiers** de code et de collecte, puis son manifeste. Il ajoute au lot initial les composants PC, le lanceur PowerShell et le module facultatif d’essai en console. Aucune exécution automatique. Pour retirer une installation antérieure, utiliser l’installateur de sa révision d’origine. La distribution portable PC est indépendante de cette installation. Voir [le guide](PC-PORTABLE.md) et [la recette](PC-VALIDATION.md).
