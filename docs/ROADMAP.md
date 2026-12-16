# Feuille de route et critères d'acceptation

## Phases

| Phase | Contenu | État |
|---|---|---|
| 1 — Fondations | Extension MV3, builds, stockage, profils clients, sécurité des URL | ✅ |
| 2 — Contrôle qualité | Moteur de règles, 9 critères DMB, classification, score/couverture | ✅ |
| 3 — Assistance | Panneau technicien, assistant de qualification, assistant rédactionnel, consignes | ✅ |
| 4 — Blocage | Intercepteur, modes observation/blocage, modale, relance, dérogations | ✅ |
| 5 — Administration | Console, mapping visuel, éditeur de règles, versions, import/export | ✅ |
| 6 — Pilotage | Dashboard local, KPI, CSV, données de démonstration | ✅ |
| 7 — Démonstration et tests | Simulateur 7 scénarios, tests unitaires et e2e, documentation | ✅ |
| 8 — Pilote DMB | Mapping sur l'instance EasyVista réelle, observation, ajustement des règles et référentiels, validation, blocage progressif | À faire (nécessite accès client) |
| 9 — Industrialisation | Publication magasin privé, déploiement GPO/Intune, configuration centralisée | Prévu |
| 10 — Plateforme | Backend Guardian (statistiques consolidées, configuration centrale), Entra ID (rôles), API REST EasyVista, blocage côté serveur, IA locale (Ollama) optionnelle | Interfaces prêtes (`src/integrations`, `src/core/ai`) |

## Critères d'acceptation du MVP

| Critère | Couverture |
|---|---|
| Extension chargeable dans Chrome/Edge | `npm run build` → `dist/extension` ; e2e avec l'extension chargée |
| Panneau sur les URL autorisées uniquement | e2e « inactif hors des URL autorisées » |
| 9 critères DMB contrôlés en qualité (pas seulement présence) | Tests `quality`, `engine` ; e2e scénarios 1, 4, 5 |
| Classification Incident/Demande/Indéterminé avec justification (exemples A, B, C) | Tests `classifier` ; e2e scénarios 2 et 6 |
| Incohérence de type signalée, correction validée par le technicien, jamais silencieuse | e2e scénario 2 |
| Blocage de l'escalade non conforme en mode blocage, modale, relance, pas de double soumission | e2e scénarios 1 et 4 |
| Mode observation sans blocage | e2e |
| Sauvegarde jamais bloquée | e2e |
| Non vérifiable jamais compté conforme, score ne prime pas sur un bloquant | Tests `engine` ; e2e scénario 7 |
| Assistant de qualification (questions VPN, pas de questions d'incident sur une demande) | Tests `platform` ; e2e scénario 3 |
| Aide rédactionnelle prévisualisée, validée, annulable | e2e |
| Console : clients, mapping, règles sans code, consignes, versions, import/export | Tests stockage ; usage manuel |
| Dashboard local, filtres, CSV | Tests stats ; e2e dashboard |
| Séparation des clients | Tests stockage |
| Aucune communication externe | Test de scan, postbuild, e2e (enregistrement des requêtes) |
| Documentation complète | `README.md`, `docs/`, `CLAUDE.md` |
