# ECC — contrôle de la chaîne logicielle (lot 6, 16/12/2026)

Révision étudiée : https://github.com/affaan-m/ECC/tree/bf100d562a6643406a67a0ec3c63a6b68058112f. Le fichier package-lock.json v3 a été lu au SHA figé via GitHub, converti en JSON réécrit localement pour analyse. Son empreinte de représentation locale (JSON compact suivi d'un LF, **pas** le hash du blob Git original) est 41a05462649d9fab82ce9da8c284c47a84f3d7e9edb5d02c9e64aafe97605be7. Aucun paquet téléchargé ou installé.

Commande réelle lancée avec notre code original supply-chain.cjs via CLI lock-audit sur ce fichier public : 304 entrées hors racine ; 294 dev, 10 non-dev, 0 optional ; 304 URL de tarballs HTTPS au registre npm, 304 champs SRI sha512 d'apparence valide ; zéro entrée marquée hasInstallScript ou link, zéro entrée invalide, zéro avertissement de métadonnées. **Ce n'est ni une vérification d'intégrité des tarballs, ni un audit de vulnérabilités des 304 dépendances**. Les scripts d'installation de paquets, la provenance des binaires et le comportement de la version réelle ne sont pas prouvés par le lockfile.

## Dépendances d'exécution verrouillées (directes / transitives)
| Paquet | Version | Statut |
|---|---|---|
| @iarna/toml | 2.2.5 | directe |
| ajv | 8.20.0 | directe |
| js-yaml | 5.5.0 | directe |
| sql.js | 1.16.0 | directe |
| zod | 4.6.7 | directe |
| fast-deep-equal | 3.1.3 | transitive |
| fast-uri | 3.1.9 | transitive |
| argparse (sous js-yaml) | 3.0.4 | transitive |
| json-schema-traverse | 1.0.0 | transitive |
| require-from-string | 2.0.2 | transitive |

Recherche publique ciblée (non exhaustive) :
- https://github.com/fastify/fast-uri/security/advisories/GHSA-wjr9-j795-jxcr : la branche 3.1.3–3.1.8 est affectée par une erreur d'interprétation d'hôte URL ; 3.1.9 est indiquée comme corrigée. La version verrouillée correspond à cette correction, sans exclure d'autres avis.
- https://github.com/ajv-validator/ajv/releases : les notes de 8.19.0 mentionnent une correction de pollution de prototype ; 8.20.0 est verrouillée. Pas de preuve d'absence d'autres défauts.
- https://github.com/nodeca/js-yaml/blob/master/CHANGELOG.md : la version 5.4.1 contient un durcissement du traitement des séquences de fusion, 5.5.0 est verrouillée. Pas de scan exhaustif.
- https://github.com/colinhacks/zod/security/advisories : aucun avis affiché sur cette page consultée, sans valeur de certification.
- https://github.com/affaan-m/ECC/security/policy et https://github.com/affaan-m/ECC/releases : politique de revue de distribution et notes de 2.2.1 (correctifs de PowerShell, d'installateur, de désinstallation). Ne pas confondre release annoncée et comportement vérifié du SHA figé.

## 12 sources amont supplémentaires lues (51 fichiers distincts cumulés, revue ciblée)
| Source | Décision |
|---|---|
| scripts/ci/scan-supply-chain-iocs.js | Scanner de signes connus ; option home peut étendre la portée vers des fichiers utilisateur. Ne pas lancer ; aucun inventaire privé global autorisé. |
| skills/security-scan/SKILL.md ; commands/security-scan.md | AgentShield propose installation globale/npx et option de correction. Préférer une revue du binaire, de la version, des dépendances et du périmètre avant usage ; aucun téléchargement ni auto-fix dans Core. |
| skills/gateguard/SKILL.md ; scripts/lib/powershell-destructive-command.js | Gate de première action et analyse des commandes PowerShell. Intérêt sécurité, surface importante et limites des expressions dynamiques ; ne pas activer un hook global. |
| scripts/hooks/hookify-runtime.js ; hooks/README.md ; rules/common/hooks.md | Runtime de hooks capable de lancer un sous-processus ; profils et mécanismes de blocage. Pas de hook ajouté ni d'altération de permissions. |
| .codex/AGENTS.md ; .codex-plugin/README.md | Projection spécifique Codex, événements plus restreints, revue de confiance des hooks et synchronisation de config possible. Aucun sync ni plugin natif installé. |
| skills/safety-guard/SKILL.md | Consigne de prudence explicitement consultative, non équivalente à une règle appliquée par le moteur. Retenir la distinction conseil / contrôle effectif. |
| docs/security/evidence/gateguard-fact-force-agentshield.md | Rapport de scan amont borné au périmètre hooks/scripts et limites déclarées sur les bibliothèques. Ne pas extrapoler à notre système ni à l'ensemble d'ECC. |

Le nouvel outil local vérifie uniquement des métadonnées de lockfiles npm v3 : URL du registre, forme sha512, marqueurs scripts/liens, nombre d'entrées. Sortie agrégée, lecture bornée, pas de commande externe, aucun audit des avis en ligne initié par le programme, aucune autorisation de déploiement.

## Feu rouge avant installation ECC
Arbre intégral indisponible via clone dans l'environnement actuel ; 51 fichiers consultés ne constituent pas une revue exhaustive. Il reste à obtenir l'arbre complet, recenser tous les installateurs/manifestes et workflows, vérifier provenance et empreintes de tarballs, correspondre toutes les dépendances aux avis actuels, vérifier comportements et droits sous Windows et moteurs réels. Aucun module brut ECC activé. Aucun coût supplémentaire, aucun transfert de données locales.
