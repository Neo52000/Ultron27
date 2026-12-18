# Revue des recouvrements et sélection ECC — Lot 5

Le 16/12/2026, lecture statique autorisée de 16 fichiers de documentation et de code du dépôt ma-papeterie-v1, à une révision main figée. L'analyse ci-dessous ne copie ni code métier, ni données, ni paramètres privés d'un projet vers un autre. Elle décrit les frontières de responsabilité seulement. Aucun changement dans le dépôt e-commerce, aucune consultation de base de données ou de service métier.

| Fonction | Propriétaire existant / constat | Décision Core |
|---|---|---|
| Supervision, contrôle d'état, hystérésis, déduplication et score | WATCHTOWER : moteur et déduplication vérifiés dans le code, collecteur et contrôle d'intégrité présents | Ne pas réimplémenter ; aucune collecte. |
| Authentification d'ingestion et garde-fous | WATCHTOWER : vérification HMAC et règles de périmètre présentes | Aucune route, clé, signature ou donnée importée. |
| SEO technique et alertes | WATCHTOWER : contrôles SEO présents et en relation avec le module métier | Conserver cette supervision ; aucun contrôle parallèle. |
| Collecte/sources SEO, scoring, opportunités et import des mesures | SEO INTELLIGENCE : service, radar et import typé présents | L'agent métier existant conserve ses tâches, sans collecte concurrente. |
| Rapports et décisions SEO | Agent spécialisé déjà présent ; autonomie bornée et données manquantes différenciées des observations | Pas de nouvel agent SEO, pas d'écriture sur la production. |
| Agents spécialisés, orchestration, validation humaine | STUDIO IA : orchestrateur et architecture de validation présents | Pas de second orchestrateur, pas de sous-agents automatiques. |
| Réduction du contexte MCP | Audit de connecteurs et mécanisme de désactivation sélective documentés dans le projet | Ne pas désactiver de connecteur ; audit local en lecture seule et mesure indépendante. |

Les documents décrivent des garanties d'exploitation, mais l'état de déploiement, les réglages effectifs, les permissions et la couverture de tests des modules existants n'ont pas été vérifiés. Le recouvrement fonctionnel ne signifie pas que les mécanismes sont identiques. Aucun code ni état confidentiel de ma-papeterie-v1 n'est publié ici.

## Complément d'audit officiel ECC : 13 fichiers supplémentaires

Révision : https://github.com/affaan-m/ECC/tree/bf100d562a6643406a67a0ec3c63a6b68058112f. Au total 39 fichiers amont examinés par lots, toujours non exhaustif.

| Source ECC (relative à la révision) | Retenir / exclure |
|---|---|
| agents/planner.md, agents/architect.md | Plan borné et décisions d'architecture. Consignes ponctuelles, sans modèle Opus imposé ni invocation automatique. |
| agents/tdd-guide.md, agents/code-reviewer.md, agents/security-reviewer.md | Tests de régression, revue du diff, validation entrées et permissions. Les définitions ont des outils d'écriture et/ou Bash selon l'agent : ne pas installer ni reprendre les autorisations. Réutiliser les contrôles du projet plutôt que les lancer deux fois. |
| agents/build-error-resolver.md | Diagnostic minimal ciblé, sans changement architecture ; utile manuellement en cas d'échec. Ne pas lancer un build ou nouvelle requête IA depuis Core. |
| agents/refactor-cleaner.md | Détection de doublons ; outils externes proposés et suppressions possibles : revue manuelle, pas d'installation ni nettoyage automatique. |
| skills/skill-stocktake/SKILL.md | Inventaire et révision des compétences ; la méthode peut déclencher plusieurs sous-agents. Limiter à un inventaire local et dédupliqué. |
| skills/skill-host-compat/SKILL.md | Vérifier frontmatter et portabilité de consignes : utile à la phase d'adaptateurs, pas de copie indistincte des hooks. |
| skills/continuous-learning/SKILL.md et evaluate-session.sh | V1 déclarée obsolète au profit de v2 ; ne pas activer les deux. V2 non installée également (voir premier audit). |
| skills/prompt-optimizer/SKILL.md | Préparer une consigne ciblée sur la tâche, sans exécuter. Ne pas ajouter tout le catalogue de skills au contexte. |
| SECURITY.md | Politique de versions, surfaces de distribution et signalement, pas une preuve d'absence de vulnérabilité. |

Page officielle des avis : https://github.com/affaan-m/ECC/security/advisories consultée le 16/12/2026 ; aucun avis publié n'était affiché lors de cette lecture. Cela ne couvre ni les dépendances ni les incidents non publiés ou externes. L'identifiant d'avis signalé dans un commentaire de l'auto-update n'a pas pu être vérifié par la page directe ; statut inconnu, aucune conclusion de correction. L'installation ECC reste interdite en l'absence de revue exhaustive et d'analyse des dépendances sur l'arbre complet.

Décision : Intelligence Core reste une couche de consignes, inventaire et apprentissage local strict. L'installation portable ne déploie que son code original sans dépendance. Aucune fusion/généralisation avant essais Windows et mesures réelles ; aucun changement de configuration globale, aucun coût engagé.
