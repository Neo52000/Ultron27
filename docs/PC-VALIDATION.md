# PC Intelligence 0.3.0-rc1 · Rapport du 17 décembre 2026

**Décision** — pilote portable utilisable pour la recette locale. Aucune installation sur les postes de l’utilisateur, aucune fusion avec main et aucun déploiement généralisé.

[Code testé](https://github.com/Neo52000/Ultron27/commit/60091e2615d6a8dc69e4a76adbc00f6f7986a860) · [Exécution Windows](https://github.com/Neo52000/Ultron27/actions/runs/50140500198) · [Guide du pilote](PC-PORTABLE.md)

## Contrôles effectués

| Contrôle | Résultat et portée |
|---|---|
| Suite Node sous Linux x64, Node 24.24.0 | 105 réussis, 0 échec, 1 ignoré car spécifique à Windows |
| Suite Node sous Windows Server 2022 | 103 réussis, 0 échec, 3 ignorés propres à POSIX ou aux liens sur cet environnement |
| Installation et retrait du Core | 7 contrôles sur 7 réussis sur les deux plateformes, 19 fichiers et un manifeste, dossier temporaire dédié |
| Collecteur Windows PowerShell | Exécuté par Node et par le lanceur PowerShell seul. Le mode de contrôle n’enregistre aucune donnée de poste |
| Essais Dev et IA | Consentement, session unique, comparaison simulée, retrait du module, préservation d’un changement tiers, restauration après erreur. Test réel du profil Dev dans une console jetable avec lecture avant et après et refus d’attribuer un résultat sans confirmation de charge |
| Archive finale | Production sur Linux et Windows, extraction dans un chemin avec une espace, comparaison des empreintes, contrôle natif du collecteur extrait. Les 12 entrées du manifeste ont été vérifiées |
| Tableau | Simulation de l’interface dans Node, dont contrôle de l’orbe, des fichiers en attente, du format d’historique, du mélange de postes, de l’effacement et des plans. 11 contrôles repris avec le code de l’archive. Vérification du dessin SVG isolé et des empreintes CSP |
| Données et budget | Aucun relevé des postes privés transmis, aucun transfert vers WATCHTOWER, aucun appel de modèle ni achat. L’exécution GitHub est limitée au dépôt public sur un exécuteur standard, sans publication d’archive de diagnostic |

Les totaux des plateformes se recouvrent. Le premier essai Windows avait montré trois échecs du scanner parce que les fichiers fictifs se trouvaient sous AppData. Les tests utilisent désormais un répertoire temporaire indépendant dans le profil. Le scanner maintient l’exclusion de ce dossier et l’applique aussi à ses descendants. Les dossiers de synchronisation connus sont refusés. Les contrôles par nom ne détectent pas tous les points de montage, synchronisations ou lecteurs mappés.

## Consommation réelle

Lors de la dernière exécution, 17 des 19 indicateurs étaient disponibles sur la machine virtuelle. L’appel complet a duré 12,545 s dont 11,456 s chronométrées par le collecteur. Le processus PowerShell avait consommé 2,781 s CPU et atteint 235,84 Mio de mémoire résidente au point d’observation. Ces chiffres ne couvrent pas les fournisseurs CIM ni la consommation de tous les processus Windows. Le premier appel varie sensiblement selon l’état de la machine. La session est bornée et se déroule au premier plan.

Sur Linux, 10 000 analyses du même relevé fictif ont pris 129,14 ms au total, 198,46 ms de temps CPU et une mémoire résidente Node de 38,82 à 46,77 Mio. La mesure concerne uniquement l’analyse JavaScript. Aucun gain sur les tokens ou l’inférence IA n’en découle.

## Mesure avant et après limitation du parallélisme

Le test hors ligne exécute cargo check sur huit bibliothèques fictives sans dépendances, 1 200 fonctions par bibliothèque. Il utilise la chaîne Rust déjà présente. Après chauffe exclue, trois passages par réglage avec répertoires de sortie distincts sont alternés dans l’ordre 4, 1, 1, 4, 4, 1. Les durées et les pics observés sont des médianes de trois passages par réglage. La somme des mémoires résidentes de rustc est échantillonnée toutes les 25 ms environ. Elle peut manquer un pic ou compter plusieurs fois la mémoire partagée.

| Campagne | 4 tâches | 1 tâche | Effet mesuré |
|---|---|---|---|
| [Première série](https://github.com/Neo52000/Ultron27/actions/runs/50140059800) | 190,08 Mio · 531 ms | 46,64 Mio · 1 170 ms | −75,5 % de mémoire observée, durée ×2,20 |
| [Archive finale](https://github.com/Neo52000/Ultron27/actions/runs/50140500198) | 147,88 Mio · 508 ms | 45,96 Mio · 1 134 ms | −68,9 % de mémoire observée, durée ×2,23 |

**Choix** — conserver le parallélisme habituel par défaut. Tester le profil Dev uniquement si la mémoire disponible limite réellement le travail. Ces mesures n’établissent aucun gain sur une application métier, un moteur IA, le PC de l’utilisateur ou un projet Rust complet. Le profil IA a été testé sans lancement d’Ollama. Aucun changement de contexte ou de configuration utilisateur.

## Reproduire et contrôler

Depuis les sources revues, lancer les commandes suivantes. Le générateur Python contrôle l’archive en mémoire si aucun dossier de sortie n’est précisé.

    npm test
    node scripts/recette-intelligence.cjs
    node scripts/pc-benchmark.cjs
    python scripts/pc-package.py

Sous Windows, le contrôle facultatif de coût reste local.

    node scripts/pc-check-windows.cjs --collect-local

Empreintes SHA-256 reproduites sur les deux plateformes

    256882744085d95b1e0ad7e9c5ee28d4eb620666a6b39438f7b5a6b856ee5eec  ULTRON27-PC-Intelligence-0.3.0-rc1.zip
    b8c0aa256308d90dccf2a92148cc0627cbec9e2bbd6eb1c2910a1ceefe4fc77c  Tableau-de-bord.html

## Recette restant à réaliser sur les postes cibles

- Tester les éditions Windows 10 et 11 utilisées, comme utilisateur standard. Vérifier les stratégies locales sans les affaiblir, les pilotes GPU, les sondes ACPI et SSD, les permissions et la restauration des sauvegardes.
- Lancer Diagnostic.cmd depuis l’Explorateur. Tester le refus, puis un export consenti dans un emplacement local privé. Vérifier la lisibilité et la suppression manuelle d’un export fictif. Le test serveur a contrôlé les droits du dossier sans effectuer cet export.
- Vérifier le rendu et les interactions du tableau complet dans Edge et Tauri. Le navigateur distant ne pouvait pas joindre le serveur local de développement. Les tests DOM simulés ne constituent pas une recette visuelle.
- Mesurer la charge et vérifier l’absence de trafic indésirable sur chaque configuration, puis tester une session complète. Les signaux réseau sont des indices agrégés. L’association à une application ou à une destination exige une vérification humaine.
- Comparer chaque charge réelle avant et après sur la même machine. Vérifier le retour arrière, sans modifier les services critiques. Conserver la règle des 200 000 tokens lorsqu’elle est prise en charge. La compilation et la signature EXE/MSI de Tauri restent hors de cette distribution portable.
