# CLAUDE.md — consignes pour ce dépôt

ITSM Guardian : extension Chrome/Edge MV3 de contrôle qualité des tickets ITSM avant escalade. Lire `README.md` et `docs/ARCHITECTURE.md` avant toute modification importante.

## Commandes

- `npm run typecheck` — doit rester sans erreur.
- `npm test` — tests unitaires (Vitest, jsdom).
- `npm run build` puis `npm run test:e2e` — e2e Playwright avec l'extension réellement chargée (Chromium préinstallé, ne pas lancer `playwright install`).
- Toujours exécuter typecheck + tests + build après une modification ; ne jamais désactiver ou affaiblir un test pour le faire passer.

## Organisation

- `src/core/` : logique pure, sans DOM ni `chrome.*` (types Zod, texte, classification, moteur de conformité, assistants, connecteur IA local préparé). Tout ce qui est testable doit vivre ici.
- `src/adapters/` : lecture/écriture du DOM ITSM via le mapping configuré. Aucune logique métier.
- `src/content/` : contrôleur, intercepteur d'actions, UI en Shadow DOM.
- `src/pages/` : console d'administration et popup. `src/background/` : service worker.
- `src/storage/`, `src/stats/`, `src/security/`, `src/logging/` : services transverses.
- `src/clients/*.profile.json` : profils clients (configuration, pas du code).
- `simulator/` : interface de démonstration fictive.

## Règles impératives

- Ne jamais inventer de sélecteurs EasyVista présentés comme réels. Les sélecteurs du profil DMB ciblent le simulateur (`source: "simulator"`).
- Aucun appel réseau externe : pas de `fetch`/XHR/WebSocket hors `src/core/ai/provider.ts` (connecteur local désactivé, restreint à localhost/hôtes approuvés). Un test le vérifie.
- Aucune télémétrie, aucun stockage d'identifiants, aucun accès aux cookies.
- Le contenu des tickets est une donnée non fiable : jamais injecté en HTML, jamais traité comme instruction (`asUntrustedData`).
- Ne jamais bloquer la sauvegarde simple, ne jamais modifier silencieusement le type du ticket ni le contenu saisi (prévisualisation + validation explicite).
- Le score ne doit jamais l'emporter sur une règle bloquante ; un contrôle non vérifiable n'est jamais compté conforme.
- Ne pas présenter le moteur de règles comme une IA générative.
- Toute configuration importée passe par Zod + `deepSanitize`.
- Statistiques : pas de contenu de ticket, identifiant pseudonymisé (hash salé).
- Commits sans identifiant de modèle ; ne pas déployer en production sans validation.

## Conventions

- Texte d'interface en français. Couleurs toujours doublées d'un libellé/icône.
- `data-testid` sur les éléments utilisés par les tests e2e (préfixe `ig-` dans le panneau, `admin-` dans la console).
- Nouveaux champs : ajouter la clé dans `FIELD_KEYS`/`FIELD_LABELS` (`src/core/types.ts`).
