# ULTRON27 INTELLIGENCE CORE — revue statique ciblée (16 décembre 2026)

## Périmètre et provenance

Source officielle : https://github.com/affaan-m/ECC/tree/bf100d562a6643406a67a0ec3c63a6b68058112f
Révision figée : bf100d562a6643406a67a0ec3c63a6b68058112f. Version déclarée 2.2.3, MIT, Node >=18.
Lecture de sources par le connecteur GitHub (26 fichiers obtenus sur 27 demandés ; scripts/hooks/observe.js non obtenu). Aucun clone complet ni exécution de code amont ; ce n'est pas un audit exhaustif, un scan d'avis de sécurité, un SBOM validé ou une certification.
Les chemins ci-dessous sont relatifs à la révision figée. Aucun fichier amont n'est installé ou incorporé au pilote ; seules des idées de conception sont reprises.

| Fonction / source | Observation / décision |
|---|---|
| package.json, package-lock.json | 5 dépendances directes de production : @iarna/toml, ajv, js-yaml, sql.js, zod ; lockfile v3, 304 entrées hors racine. Aucune entrée hasInstallScript constatée, URLs résolues registry.npmjs.org. Ces signaux ne prouvent pas l'intégrité de la chaîne logicielle. Pilote sans nouvelle dépendance. |
| hooks/hooks.json | 28 actions, sur 8 événements de cycle de vie (PreToolUse 10, UserPromptSubmit 2, PreCompact 1, SessionStart 2, PostToolUse 2, PostToolUseFailure 2, Stop 8, SessionEnd 1). Exécution automatique de commandes : suspendue. |
| install.ps1 ; scripts/install-plan.js ; scripts/install-apply.js | Installation et planification distinctes ; le script PowerShell peut lancer npm install --ignore-scripts --no-audit --no-fund. Aucun téléchargement, installation ni écriture de settings autorisé. |
| .mcp.json | npx -y chrome-devtools-mcp@1.15.0 : téléchargement possible et accès navigateur. Refusé dans le pilote. |
| skills/continuous-learning-v2/SKILL.md ; scripts/hooks/observe-runner.js | Apprentissage par observations et confiance, périmètre projet mais repli global, promotion vers global, analyse Haiku en arrière-plan ; runner Bash (Git Bash/WSL selon contexte). Retenir les observations numériques et revue manuelle uniquement. Refuser repli, promotion, processus et requêtes supplémentaires. |
| scripts/memory.js ; scripts/memory-mcp.mjs ; scripts/lib/memory-vault.js ; docs/design/ecc-memory-vault.md | Mémoire locale et coffre opt-in, contrôles de formes de secrets, portée utilisateur désactivée par défaut. Ne pas importer, activer MCP, ni conserver de transcriptions ou prompts. |
| skills/iterative-retrieval/SKILL.md | Lecture ciblée progressive ; conserver comme consigne manuelle, sans collecte externe. |
| skills/strategic-compact/SKILL.md ; scripts/hooks/suggest-compact.js ; scripts/hooks/pre-compact.js | Séparer fenêtre physique, limite de compaction native et seuil de rappel ; conservation des décisions/tests/blocages. Préserver la politique 200000 si réellement prise en charge ; ne pas éditer les paramètres globaux. |
| scripts/hooks/session-start.js ; scripts/hooks/session-end.js ; scripts/lib/llm-summary.js | Résumé de session : le helper peut lire une transcription, en sélectionner jusqu'à 7000 caractères et lancer claude --model ... -p (Haiku par défaut, réutilise authentification Claude). Rejet : activité IA supplémentaire et données de session. |
| scripts/hooks/cost-tracker.js | Comptage par transcription et estimation tarifaire ; ne pas confondre estimation, quota et facturation réelle. Mesurer via journaux locaux autorisés, export agrégé seulement. |
| scripts/hooks/context-gate.js ; scripts/hooks/gateguard-fact-force.js ; scripts/harness-audit.js | Gate de contexte et garde-fous : risque de double contrôle et de conflits avec le moteur ; inventaire local en lecture seule comme première étape. Pas d'activation. |
| scripts/auto-update.js ; docs/security/supply-chain-incident-response.md | Mise à jour avec sous-processus ; documentation de réponse aux incidents. Épingler révision, revue des changements et retours arrière manuels. Pas de mise à jour automatique. |

## Chevauchements et frontières

- WATCHTOWER : propriétaire de la surveillance, validations de code, SQL, formatage, collecte Netlify et signalements. Intelligence Core ne lance aucun scan ou test de WATCHTOWER ; propose une instruction de revue ou un constat de duplication. BOT SHIELD conserve ses contrôles trafic.
- SEO INTELLIGENCE : propriétaire des données et décisions SEO, GSC, contenu, concurrence, maillage, backlinks, ROI. Core ne collecte aucun résultat SEO et ne partage pas de mémoire entre dépôts. Les doublons fonctionnels ci-dessus reposent sur le périmètre connu, pas sur un audit de leur code actuel.
- Claude Code : prévisualisation de consignes, inventaire JSON local. La variable CLAUDE_CODE_AUTO_COMPACT_WINDOW=200000 est proposée exclusivement lorsque la prise en charge est attestée par l'appelant, jamais appliquée.
- Codex : prévisualisation de consignes ; présence de config.toml et hooks.json relevée, pas de parsing ni édition. Ne pas appliquer une variable Claude.
- Ollama / autres : prévisualisation générique uniquement, aucun appel moteur, aucune équivalence des hooks présumée.

## Nouveau lot local

- memory.cjs : écrire uniquement quatre catégories d'observations énumérées et leurs nombres succès/échecs. Instantanés nommés par hachage du couple ID/nom du dépôt et du contenu, validation du commit à la lecture, création exclusive, aucun texte libre, aucun partage ni promotion. Identité fournie par l'appelant : pas d'authentification Git autonome.
- safe-files.cjs : chemins absolus canoniques, refus des liens détectés, lecture bornée et contrôle du descripteur. Utiliser uniquement des répertoires maîtrisés (pas de garantie contre une mutation hostile concurrente).
- audit.cjs : inventaire du projet seul, sans lecture des configurations utilisateur/globales, commandes jamais divulguées, comptage des hooks et MCP. Une commande répétée indique un point de revue, pas une double exécution prouvée. Les entrées invalides peuvent avoir été partiellement comptées.
- benchmark.cjs : groupes homogènes modèle/version/commit/protocole/comptabilité, distinction stricte synthétique/mesuré. Un label mesuré reste déclaratif ; preuve indépendante obligatoire.

Aucun programme planifié, aucune installation, aucun hook, aucun processus IA ou appel API facturable supplémentaire. Coût supplémentaire engagé : 0 €.
Stockage : répertoire local privé, hors dépôts Git, sauvegardes partagées et synchronisation cloud. Sur Windows, vérifier les ACL soi-même avant tout essai (le code ne les vérifie pas). Sous POSIX, permissions privées exigées. Pas de récupération/effacement automatique ; supprimer uniquement les instantanés identifiés après sauvegarde autorisée. Désactivation : ne pas invoquer les modules ; retour arrière par revert des commits du pilote.
L'API Node est expérimentale et sans intégration UI/natif. Pas de preuve de fonctionnement Windows 10/11, Tauri ou d'un moteur réel.

## Validation et barrières restantes

Tests exécutés sur Node 24.24.0, Linux : 45/45, dont neuf tests mémoire/audit et deux supplémentaires benchmark. Aucun moteur invoqué ; les gains réels en tokens, qualité, sécurité et temps ne sont pas mesurés.
Avant toute intégration native ou diffusion : revue de l'arbre amont complet et des avis de sécurité, vérifier les versions des moteurs, ACL Windows et fonctionnement Windows 10/11, vérifier projets WATCHTOWER/SEO réels sans écriture, puis campagne appariée de 20 tâches minimum par moteur/modèle/protocole. Critères provisoires : médiane d'économie tokens >=10%, régression de temps médiane <=20%, aucune régression qualité/sécurité par tâche et zéro échec de sécurité candidat. Revue humaine finale obligatoire. Pas de déploiement interprojets automatique.
