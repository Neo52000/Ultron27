# CLAUDE.md

Application Windows Tauri 2, interface dans `app/`. Contexte : `README.md`, `docs/`.

<!-- JARVIS:SKILLS:START -->

## JARVIS — SKILLS WORKFLOW

### Avant

- **Décision importante** (architecture, données, sécurité, coût) : `/grill-me` pour éprouver le plan avant de coder. Déclenchement manuel. Inutile pour une correction simple. Attendu pour toute permission nouvelle, tout accès au PC et toute donnée locale.
- **Besoin d'une compétence** : `find-skills` pour chercher. Relire la source, la licence et les scripts, puis demander l'accord avant toute installation. Version épinglée par commit, dans `skills-lock.json`.

### Pendant

- **Interface** : `frontend-design` pour un écran nouveau ou une refonte demandée, en gardant les styles de `app/`. Pas d'animation continue inutile : l'application tourne en permanence.
- **Données du PC** : jamais de relevé, journal ou identifiant réel dans le dépôt, qui est public.

### Après

- `npm test`, puis `cargo fmt --manifest-path src-tauri/Cargo.toml --check` si du Rust change. Un test Linux ne valide pas le comportement Windows : le dire.

<!-- JARVIS:SKILLS:END -->
