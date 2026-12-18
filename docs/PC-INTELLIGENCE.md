# ULTRON27 PC INTELLIGENCE — pilote Windows 10/11

## Architecture et gouvernance

La collecte, le tableau et les analyses sont en lecture seule. Pas de service permanent, de tâche automatique, d’élévation, de télémétrie, de requête de réputation, d’appel payant ni d’installation ECC. Les correctifs, le registre, le démarrage, le pare-feu, les antivirus et les services restent hors du champ des commandes de modification. Le module ne propose aucune suppression de doublons.

L’export et l’historique exigent un accord distinct. Les deux essais facultatifs de parallélisme requièrent une autorisation nominative et se limitent à l’environnement de la console. Ils laissent les paramètres utilisateur et machine, les projets, Claude Code, Codex et la compaction à 200 000 tokens inchangés.

### Composants
- Diagnostic.cmd et pc-portable.ps1 lancent un seul processus Windows PowerShell sans profil. Le délai de 60 secondes ne vise que son propre collecteur. Le contrôle des permissions du dossier d’export refuse les entrées héritables non reconnues. Il ne garantit ni le chiffrement ni l’absence d’un logiciel de synchronisation.
- pc-trial.psm1 gère uniquement CARGO_BUILD_JOBS et OLLAMA_NUM_PARALLEL pour une console. Aucune commande utilisateur n’est exécutée par le module.
- pc-collect.ps1 : collecteur PowerShell Windows natif ponctuel, sans commande de modification.
- pc-runner.cjs : lancement **explicite** du collecteur local par PowerShell Windows sans profil ni shell intermédiaire, délai maximal 60 secondes et sortie limitée. Session de supervision en avant-plan, 2–6 échantillons, 60–600 s entre relevés ; interruption possible, pas de persistance en arrière-plan.
- pc-model.cjs : schéma fermé et moteur d'analyse déterministe partagé à l'identique avec le frontend (app/pc-model.js). Alertes, comparaison avant/après, recommandations et transitions dédupliquées.
- pc-history.cjs : historique immuable, création exclusive et empreinte SHA-256, isolé par alias opaque de poste, 500 observations maximum par poste, limite d'inventaire 2000, sans suppression automatique. Pas de noms de processus, PID, noms de démarrage, chemins, adresses IP ou commandes dans l'historique ; les lettres de volumes et compteurs restent locaux.
- pc-storage.cjs : vérification explicite d'un dossier local, lecture bornée et candidats doublons par taille et SHA-256.
- app/pc-view.js : tableau de bord en français, import d'un relevé JSON local, référence avant/après, état des capteurs et liste des signaux. Rien n'est ajouté au stockage navigateur ou SQLite ; pas d'IPC supplémentaire.
- CLI et installateur autonome INTELLIGENCE CORE réutilisés ; l'ancien logiciel, sa base SQLite, ses moteurs et les projets métiers ne sont pas modifiés.

WATCHTOWER : la supervision web métier (collecteurs, données et alertes e-commerce) reste dans son projet. Le principe d'incident dédupliqué est réutilisé localement : transitions new-signal/not-observed (l'absence de signal n'est pas une résolution). L'historique reprend les garde-fous du Core (safe-files, création exclusive, hachage et scope). Pas de second collecteur web, aucun envoi des données PC, aucun code privé copié, pas d'appel à l'API WATCHTOWER ni écriture de son dépôt. Toute future passerelle devra être limitée à des agrégats autorisés et revue séparément.

## Métriques, limites et sources Windows

| Domaine | Capteur / mesure | Limite |
|---|---|---|
| CPU | Win32_Processor.LoadPercentage | Moyenne des CPU exposés, un instant ; ne mesure pas un processus individuel. |
| GPU | Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Moteur le plus sollicité, pas une charge globale ni une température GPU. Compteur absent possible. |
| RAM | Win32_OperatingSystem (mémoire visible et libre) | Mémoire utilisée calculée ; pas une mesure de pagination. |
| Disques | Win32_LogicalDisk locaux ; compteur PhysicalDisk _Total | Capacité et libre, activité si dans la plage 0–100 ; certaines valeurs agrégées dépassent 100 et sont refusées. |
| Température | MSAcpi_ThermalZoneTemperature, root/wmi | Zones ACPI seulement, pas nécessairement CPU/GPU ; pas d'invention si capteur absent. |
| Réseau | Win32_PerfFormattedData_Tcpip_NetworkInterface | Pics réception/émission par interface, pas un débit total garanti. TCP établi, hors boucle locale et écoute toutes interfaces. Pas d'adresse IP, capture de trafic ou DNS. |
| Processus / démarrage | Get-Process, Win32_StartupCommand | Top 12 mémoire, jusqu'à 20 noms de démarrage, nombre recensé ; pas de ligne de commande. Startup CIM ne couvre pas tous les services et tâches planifiées. Les noms peuvent être sensibles : rester locaux. |
| Développement / IA | Somme des WorkingSet64 pour une liste de noms de processus connus | Heuristique partielle, mémoire partagée potentiellement comptée plusieurs fois, pas une mesure de tokens ou d'allocation GPU. |
| SSD | Get-PhysicalDisk et Get-StorageReliabilityCounter (4 premiers disques) | Santé, wear, température si pilote les expose ; pas de prédiction fiable de panne. Numéros anonymisés par relevé, pas numéro de série. |
| Mises à jour | Get-HotFix et deux indicateurs registre du redémarrage | Relevé CBS incomplet, aucune recherche Windows Update en ligne. |
| Sauvegardes | Dernier événement lu dans les journaux Microsoft-Windows-Backup disponibles | Pas de preuve de réussite, couverture partielle, aucun accès aux fichiers sauvegardés ; vérifier la restauration. |
| Sécurité | Get-MpComputerStatus, Get-MpThreat | État déclaré de Defender et menaces actives si propriété disponible ; ne remplace ni antivirus ni audit sécurité. |

Documentation officielle :  
https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-processor  
https://learn.microsoft.com/en-us/powershell/module/storage/get-storagereliabilitycounter  
https://learn.microsoft.com/en-us/powershell/module/nettcpip/get-nettcpconnection  
https://learn.microsoft.com/en-us/powershell/module/defender/get-mpcomputerstatus  
https://learn.microsoft.com/en-us/powershell/module/defender/get-mpthreat  
https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/get-hotfix  

Données inaccessibles ou invalides restent null (affichées indisponibles), pas zéro. Les résultats d'un fournisseur peuvent être partiels et ne sont pas authentifiés par Core.

## Démarrage local en mode pilote

Depuis une copie locale revue du dépôt, avec Node LTS déjà présent, sur un poste autorisé :

    node --version
    npm test
    node scripts/recette-intelligence.cjs
    node intelligence/cli.cjs pc-sample --collect-local

Le dernier appel lance le collecteur PowerShell natif uniquement sur Windows, avec délai et taille bornés, sans contourner les règles d'exécution. En cas de refus, ne pas désactiver les protections. Les commandes de supervision ou d'analyse n'ont aucune clé API. La sortie JSON peut contenir des noms de processus/programmes ; ne pas la coller dans un service cloud ni l'envoyer sur GitHub.

Pour créer un export JSON, suivre [le guide portable](PC-PORTABLE.md). Dans les exemples ci-dessous, $dest contient le chemin absolu du fichier créé volontairement. Le lanceur utilise une création exclusive et conserve les fichiers préexistants.

Ouvrir app/index.html localement, onglet PC Intelligence, importer ce relevé. L'écran accepte 64 Kio maximum et valide le schéma. Les données restent en mémoire d'interface ; effacer retire l'affichage, sans garantie d'effacement physique. Le fichier tests/fixtures/pc-snapshot.synthetic.json peut servir à la démonstration ; il est explicitement fictif.

    node intelligence/cli.cjs pc-analyze "$dest"
    node intelligence/cli.cjs pc-plan "$dest" dev-memory
    node intelligence/cli.cjs pc-plan "$dest" engine-concurrency
    node intelligence/cli.cjs pc-plan "$dest" startup-review
    node intelligence/cli.cjs pc-plan "$dest" storage-review

Les plans ont un état de référence, une procédure de revue, une exigence de sauvegarde et un retour arrière manuel. Ils ne donnent aucune autorisation d'exécution et n'arrêtent jamais un service. Pour les intégrations futures, aucune action irréversible ou à risque n'est éligible sans validation explicite du diff système, preuve de sauvegarde restaurable, état initial, protection de composants critiques et essais réels de rollback. Ne pas modifier le moteur ou son contexte uniquement pour faire baisser un compteur.

## Historique et supervision bornée

Utiliser un dossier **existant**, privé, canonique, local, hors Git et cloud ; les ACL Windows doivent être vérifiées manuellement. Choisir un alias local opaque, ex. pc-bureau (pas le nom d'hôte ni un identifiant client). La confirmation ne vérifie pas les ACL. Le CLI peut écrire uniquement des instantanés agrégés dans ce dossier explicite. Aucun nettoyage de rétention automatique : si la limite est atteinte, l'opérateur décide après sauvegarde autorisée.

    $hist = (Resolve-Path -LiteralPath 'C:\PilotLocal\historique').Path
    node intelligence/cli.cjs pc-history-save "$dest" "$hist" pc-bureau --private-confirmed
    node intelligence/cli.cjs pc-history-list "$hist" pc-bureau --private-confirmed
    node intelligence/pc-runner.cjs "$hist" pc-bureau 3 60 --private-confirmed

La dernière commande est une session de trois collectes séparées de 60 s au moins, en avant-plan, maximum six et délai 60–600 s. Elle sauvegarde les agrégats seulement. Ctrl+C interrompt la supervision ; les observations précédentes restent. L'empreinte contrôle l'intégrité de fichier, pas l'identité réelle du poste ni l'origine de la mesure. L'alias est déclaré par l'opérateur. L'analyse de deux observations sauvegardées s'effectue avec pc-history-analyze suivi du dossier, alias, digest actuel, digest précédent et --private-confirmed. Les photos synthétiques/réelles ne sont pas mélangées.

## Signaux, vérification et connexions inhabituelles

Seuils provisoires : CPU >=85 %, RAM >=85 %, moteur GPU >=95 %, disque >=90 %, volume <10 % libre, zone ACPI >=85 °C, compteur wear >=80 %, changement TCP hors loopback >= max(2× précédente, précédente +20). Aucun seuil n'établit une cause ou un diagnostic. Mesurer à nouveau sur le même poste, au moins 30 s plus tard et maximum 24 h pour signal répété. Une hausse de connexions hors loopback peut inclure des services LAN normaux. Pour la vérification humaine : Moniteur de ressources ou Get-NetTCPConnection local avec OwningProcess, contrôler l'éditeur et les règles existantes ; ne pas bloquer de destination, désactiver de pare-feu ou arrêter un processus. Les événements new-signal/not-observed sont dédupliqués par signal durant une session. Un signal disparu ou un compteur indisponible n'est pas une résolution confirmée. Aucune réputation d'IP, analyse de signatures réseau ni détection exhaustive d'intrusion n'est implémentée.

## Stockage et doublons

L'utilisateur choisit expressément un dossier de données local non synchronisé **dont il maîtrise le contenu**, pas un lecteur complet, ni un répertoire système. Vérifier l'absence de fichiers cloud à la demande : lire un placeholder pourrait provoquer un téléchargement hors contrôle. Le scanner ne suit pas les liens/jonctions détectés, refuse fichiers hardlink et fichiers vides, limite la profondeur (8), les entrées (2000), la taille individuelle (8 Mio), les octets lus (64 Mio) et les groupes (100). Les candidats ont taille et SHA-256 identiques au moment de lecture ; noms relatifs uniquement, aucun contenu exporté, aucun fichier supprimé. Résultat partiel possible, économie potentielle ne signifie pas réelle. Pas de garantie face aux changements simultanés hostiles.

    $folder = (Resolve-Path -LiteralPath 'C:\MesDocumentsLocaux\DossierATrier').Path
    node intelligence/cli.cjs pc-duplicates "$folder" --local-folder-confirmed

Ne pas scanner de dossier privé d'autrui, dossiers d'application/production, partage ou stockage cloud. Ne pas envoyer les chemins retournés ailleurs.

## Avant/après et coût des ressources

Après une action manuelle autorisée et un retour arrière documenté, obtenir deux relevés du même poste et de charge comparable. Dans l'onglet PC Intelligence, choisir les deux relevés, confirmer même poste/charge et visualiser les écarts. CLI :

    node intelligence/cli.cjs pc-compare "C:\PilotLocal\before.pc-snapshot.json" "C:\PilotLocal\after.pc-snapshot.json" --same-device-and-workload

Delta après − avant. Ne pas attribuer une causalité à deux mesures ponctuelles ; comparer plusieurs sessions équivalentes. Les données absentes ne sont pas imputées. Pour le stockage, vérifier séparément l'espace libre et la sauvegarde restaurable ; aucune modification automatique.

## Orbe et historique du tableau de bord

« Afficher l’orbe » active un indicateur graphique facultatif. Il suit les imports et la priorité du premier signal. Aucun microphone ni processus de collecte ne lui est relié. Le mouvement est limité et respecte la préférence de réduction des animations. Une étiquette distingue la simulation, l’attente et les points à vérifier.

« Historique local » lit deux à six fichiers agrégés du même alias. Le navigateur vérifie la forme canonique, les deux empreintes SHA-256 du nom et l’absence d’inventaires privés. Le contrôle exige Web Crypto. Une nouvelle sélection invalide la confirmation précédente. Après confirmation du poste et de la charge, les relevés sont ordonnés. La première et la dernière mesures alimentent les écarts. Une hausse TCP encore présente au relevé suivant reste un signal à examiner. La supervision émet une seule transition pour ce signal continu.

Les comparaisons exigent une source identique, 30 secondes à 24 heures d’intervalle, une mémoire totale compatible si mesurée et au moins un indicateur de performance commun. Des durées de collecte seules ne suffisent pas. L’alias et les empreintes n’authentifient pas le poste.

## Essais de parallélisme

Voir [les commandes et conditions de retour arrière](PC-PORTABLE.md). Un seul essai peut être actif dans la console. La mesure de départ précède le changement. La mesure finale précède la tentative de restauration, même en cas d’erreur. Une modification tierce est préservée. La mesure CPU est générale. La fermeture d’une console n’annule pas l’environnement déjà hérité par ses enfants.

- [Cargo · CARGO_BUILD_JOBS](https://doc.rust-lang.org/cargo/reference/environment-variables.html)
- [Ollama · concurrence et mémoire](https://docs.ollama.com/faq)
- [Windows PowerShell · environnement du processus](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_environment_variables?view=powershell-5.1)

Les contrôles réellement exécutés et les limites sont consignés dans [PC-VALIDATION.md](PC-VALIDATION.md).
