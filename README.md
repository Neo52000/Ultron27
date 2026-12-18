# ULTRON27 — V0.3.0 RC2
Assistant personnel Windows 10/11, prototype local. Le propriétaire autorise la publication des sources même si le dépôt est public. Aucun identifiant, secret ni fichier de données utilisateur ne doit être publié. Budget API supplémentaire cible : 0 €.

## Aperçu
Ouvrir app/index.html dans Edge ou Chrome. Le registre utilise le stockage navigateur si disponible. Le chat nécessite l'application native.

## Compilation Windows
Installer Node.js 22, Rust stable (MSVC), Visual Studio C++ Build Tools, Edge WebView2 et activer VBScript si nécessaire pour WiX.
- npm install --no-audit --no-fund
- npm test
- npm run dev
- npm run build

Installateurs non signés : src-tauri/target/release/bundle/nsis et src-tauri/target/release/bundle/msi. Ne pas désactiver les protections Windows. Le workflow manuel doit être lancé seulement si les quotas disponibles permettent une compilation sans facturation.

## PC Intelligence (pilote intégré)
Le menu PC Intelligence accueille les relevés locaux, l’orbe, les signaux et la comparaison avant/après. La démonstration est fictive. Lancer le fichier `pc-intelligence/Diagnostic.cmd` du dossier installé (ou `src-tauri/pc-intelligence/Diagnostic.cmd` dans les sources) en utilisateur standard, puis importer le JSON. Aucun lancement automatique, aucune élévation ni transmission des relevés. Voir le LIRE-MOI.txt du kit intégré, qui conserve les scripts originales du module 0.3.0-rc1. Ne jamais publier les relevés du poste. Les tests Node validant la logique ne remplacent pas des essais Windows 10/11 réels.

## IA locale
Installer Ollama séparément (https://ollama.com/), désactiver son mode cloud suivant sa documentation, et installer manuellement un modèle adapté au matériel. Aucun téléchargement automatique. Les filtres de modèles ne garantissent pas à eux seuls que le processus Ollama reste hors ligne.

## Limites
Tauri 2, interface HTML/CSS/JS, SQLite, Ollama en loopback. Mémoire manuelle, non chiffrée, une seule sauvegarde. Aucun accès aux comptes externes, shell, automatisation ou fournisseur payant. Les messages restaurés sont utilisés dans les requêtes suivantes. La suppression SQL ne garantit pas l'effacement physique. Ne pas conserver de secrets. OpenJarvis, OpenUltron et TechEnClair ne sont pas intégrés : audit et licences à vérifier.
Cette version est une adaptation de l'archive V0.2.1 : icônes réduites et procédure d'import privé initial omise car devenue obsolète. Aucun test Windows, Rust ou Ollama réel n'est validé. Les lockfiles doivent être générés et les dépendances auditées avant release. Pas de licence commerciale décidée.

## Suite prévue
Intégration Claude Code/Codex et dialogue vocal : non implémentés. Aucune API payante ou exécution de commande arbitraire ajoutée.
