ULTRON27 PC INTELLIGENCE · Pilote portable 0.3.0-rc1
====================================================

DÉCOUVRIR LE TABLEAU DE BORD

1. Extrayez toute l’archive dans un dossier local privé, hors cloud et hors dépôt Git.
2. Ouvrez Tableau-de-bord.html dans un navigateur moderne. Aucun serveur requis.
3. Cliquez sur « Afficher l’orbe » puis « Voir la démonstration ».
   Les trois relevés de démonstration sont fictifs. L’orbe reprend la priorité du
   premier signal et son libellé. Elle n’écoute pas et ne lance aucune analyse.
4. Cliquez sur « Effacer de l’écran » pour vider la vue. Les fichiers restent intacts.

MESURER UN POSTE AUTORISÉ

Sur Windows, en utilisateur standard, lancez Diagnostic.cmd. Le collecteur emploie
Windows PowerShell 5.1. Si Windows bloque le script, conservez vos protections.
La collecte ponctuelle peut prendre plusieurs secondes. Une entrée vide quitte
le programme sans créer de relevé. Pour conserver le résultat, vérifiez que le
dossier %LOCALAPPDATA% est privé et non synchronisé, puis tapez ENREGISTRER.
Le programme refuse certains droits trop larges et crée un nouveau fichier sans
écraser les anciens. Le chemin apparaît dans la console. L’export contient des
noms de processus et de programmes. Gardez-le sur ce poste.

Ouvrez Tableau-de-bord.html, choisissez le fichier JSON comme « Relevé actuel ».
Dans la boîte de sélection, vous pouvez saisir %LOCALAPPDATA% dans la barre
d’adresse. Les fichiers commencent par ULTRON27- et finissent par .pc-snapshot.json.

Une température ACPI ne correspond pas forcément au CPU. Un moteur GPU très
sollicité ne décrit pas l’ensemble de la carte. Un événement de sauvegarde
ne prouve pas une restauration possible. Un signal TCP demande une vérification
locale dans le Moniteur de ressources. Aucune adresse de destination n’est exportée.
Un compteur absent reste inconnu. Ne désactivez aucun service de protection.

AVANT ET APRÈS

Gardez un relevé avant une intervention autorisée. Répétez la même tâche sur le
même poste à charge comparable, puis prenez un second relevé entre 30 secondes
et 24 heures après le premier. Chargez le plus ancien dans « Relevé avant
optimisation », le plus récent dans « Relevé actuel » et cochez la confirmation.
L’écart vaut après moins avant. Mesurez également le temps de votre tâche.
Une baisse de la mémoire peut s’accompagner d’un temps de calcul plus long.

ESSAIS FACULTATIFS ET RÉVERSIBLES

Dans Windows PowerShell 5.1 ouvert dans le dossier extrait, sans élévation,
consultez d’abord l’aperçu. Ces commandes ne lancent ni moteur ni compilation.

    Import-Module .\intelligence\pc-trial.psm1
    Start-UltronTrial -Profil Dev

Après accord explicite, choisissez un seul essai dans une console dédiée.

    Start-UltronTrial -Profil Dev -Confirmer LIMITER-DEV

ou

    Start-UltronTrial -Profil IA -Confirmer LIMITER-IA

Le profil Dev fixe CARGO_BUILD_JOBS à 1. Le profil IA fixe OLLAMA_NUM_PARALLEL
à 1. Seule la console courante et les nouveaux processus lancés depuis celle-ci
héritent de ce réglage. Un moteur déjà lancé reste inchangé. Le réglage IA peut
déjà correspondre au comportement par défaut. La fenêtre de contexte reste intacte.

La première mesure intervient avant le changement. Reproduisez votre charge
de référence hors ligne depuis cette console. Après au moins 30 secondes,
pendant une phase comparable, lancez la mesure finale et la restauration.

    Stop-UltronTrial -ChargeComparable

Pour revenir en arrière sans attester la charge, utilisez Stop-UltronTrial.
La restauration est tentée même si la mesure échoue. Une valeur changée par
un tiers est préservée. La fermeture de la console élimine son réglage temporaire.
Les programmes déjà lancés conservent leur environnement jusqu’à leur fermeture
normale. Aucun service n’est arrêté. Aucun gain n’est garanti.

SUPERVISION ET DOUBLONS AVEC NODE.JS 22 OU 24 DÉJÀ PRÉSENT

Les fonctions ci-dessus fonctionnent sans Node. Pour les fonctions suivantes,
lancez les commandes depuis le dossier extrait. Aucun npm install. Remplacez
les chemins d’exemple par des dossiers existants, privés, locaux et hors Git.
Vérifiez les droits et l’absence de synchronisation avant toute confirmation.

    node scripts/pc-check-windows.cjs --collect-local
    node intelligence/pc-runner.cjs "C:\MesRelevesPrives" pc-a 3 60 --private-confirmed

Le premier contrôle affiche seulement les coûts et la couverture. Le second
enregistre trois relevés agrégés, séparés d’au moins 60 secondes. Sélectionnez
ensemble les fichiers pc-…json dans « Historique local », sans les renommer.
L’alias pc-a désigne un seul poste. Les empreintes détectent les modifications
accidentelles. Elles n’attestent pas l’origine du fichier.

    node intelligence/pc-storage.cjs "C:\DossierLocalATrier" --local-folder-confirmed

Ce contrôle affiche les chemins relatifs des doublons possibles sans suppression.
Ne pointez jamais vers un disque entier, un partage, une arborescence système
ou des fichiers à la demande. Les limites sont de 2 000 entrées, huit niveaux,
8 Mio par fichier et 64 Mio de lecture. Un résultat partiel est signalé.

RETRAIT ET VALIDATION

Fermez les essais et la supervision, puis retirez le dossier extrait après avoir
vérifié son contenu. Les exports et historiques sont indépendants. Gérez-les
séparément. Aucun service, aucune tâche planifiée, aucun changement du registre.
Le contrôle sur Windows Server ne valide pas les pilotes et les politiques de
chaque PC Windows 10 et 11. Testez le poste cible avant tout usage généralisé.
