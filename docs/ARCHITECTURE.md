# Documentation technique

## Vue d'ensemble

```
┌───────────────────────── Navigateur du technicien ─────────────────────────┐
│                                                                             │
│  Page ITSM (EasyVista / simulateur)                                         │
│   ├─ Content script (content.js, IIFE)                                      │
│   │   ├─ ConfigurableDomAdapter ── lit les champs via le mapping (Zod)       │
│   │   ├─ GuardianController ────── MutationObserver + input/change           │
│   │   │     └─ core: classify → evaluate → adviseQualification              │
│   │   ├─ ActionInterceptor ─────── capture click/submit (escalade/transfert) │
│   │   └─ UI React dans un Shadow DOM (panneau, modale, toasts, picker)       │
│   │                                                                         │
│  Service worker (background.js)                                             │
│   └─ enregistre dynamiquement le content script sur les URL autorisées      │
│                                                                             │
│  Pages d'extension : admin.html (console) · popup.html                      │
│                                                                             │
│  chrome.storage.local : profils clients, versions, stats, audit, réglages   │
└─────────────────────────────────────────────────────────────────────────────┘
                      Aucune communication externe dans le MVP
```

## Modules

| Module | Emplacement | Responsabilité |
|---|---|---|
| Modèle de données | `src/core/types.ts` | Schémas Zod : profil client, règles, consignes, playbooks, mapping, snapshot, résultats |
| Analyse de texte | `src/core/text/` | Normalisation, détection de textes vides/génériques/suspects (`.`, `RAS`, `voir ticket`, charabia), numéros de téléphone |
| Classificateur | `src/core/classification/classifier.ts` | Signaux pondérés par champ, Incident / Demande / Indéterminé, justification, score heuristique, questions |
| Moteur de conformité | `src/core/compliance/` | Analyseurs qualité par critère, évaluation des règles (conditions, exceptions, confirmations), score et couverture |
| Assistant de qualification | `src/core/assistant/qualification.ts` | Sujets détectés (playbooks), questions non encore répondues, manquants, à confirmer, actions suggérées vs réalisées |
| Assistant rédactionnel | `src/core/writing/assistant.ts` | Reformulation, tâches, analyse, titre — déterministe |
| IA locale (préparée) | `src/core/ai/provider.ts` | Interface `IntelligenceProvider` ; `RuleBasedProvider` (actif) ; `LocalLlmProvider` (Ollama-compatible, non branché) |
| Intégrations futures | `src/integrations/contracts.ts` | Interfaces REST EasyVista, backend, Entra ID |
| Adaptateurs ITSM | `src/adapters/` | Résolution des sélecteurs (`css:`, `label:`, `xpath:`, `>>>` shadow DOM, iframes même origine), lecture/écriture, diagnostics |
| Contrôleur | `src/content/controller.ts` | Cycle de vie, rafraîchissement temporisé, décisions, confirmations, dérogations, statistiques |
| Intercepteur | `src/content/interceptor.ts` | Blocage local des escalades/transferts |
| UI technicien | `src/content/ui/` | Panneau latéral, onglets, modale, picker de mapping |
| Console admin | `src/pages/admin/` | Clients, configuration ITSM, règles, consignes, dashboard, versions, sécurité |
| Stockage | `src/storage/` | Accès `chrome.storage.local` (ou mémoire en test), validation, versionnement |
| Statistiques / audit | `src/stats/` | Événements pseudonymisés, KPI, CSV, données de démonstration, dérogations |
| Sécurité | `src/security/` | Motifs d'URL, pseudonymisation, assainissement |
| Journalisation | `src/logging/logger.ts` | Tampon local de 200 entrées, sans contenu de ticket |

## Flux de contrôle

1. Le service worker enregistre `content.js` pour les motifs d'URL des clients actifs **dont la permission d'hôte a été accordée** (`chrome.scripting.registerContentScripts`). Le simulateur est déclaré statiquement.
2. `content.js` vérifie à nouveau l'URL (`urlMatchesAny`) et sélectionne le profil client correspondant ; sinon il ne fait rien.
3. Le contrôleur crée l'adaptateur, observe le DOM (MutationObserver) et les saisies (`input`/`change` en capture), avec un délai de 250 ms (max 1 s).
4. À chaque rafraîchissement : `snapshot` → `classify` → `evaluate` → `adviseQualification` ; l'état est publié vers l'UI (`useSyncExternalStore`).
5. Lors d'un clic sur un bouton d'escalade/transfert mappé, l'intercepteur décide **de façon synchrone** à partir d'une évaluation fraîche :
   - mode observation : jamais de blocage, événement statistique enregistré ;
   - mode blocage et règles bloquantes non satisfaites : `preventDefault` + `stopImmediatePropagation`, modale « Escalade refusée » ;
   - conforme : action laissée passer.
6. « Relancer la vérification » réévalue ; si conforme, l'action d'origine est rejouée une seule fois (jeton à usage unique), le verrou empêche la double soumission.
7. La sauvegarde simple n'est jamais interceptée. En cas d'erreur interne, l'intercepteur laisse passer (fail-open) et journalise.

## Moteur de règles

Voir [RULES.md](RULES.md). Points clés : 3 sévérités (INFO, WARNING, BLOCKER) ; 5 états (Conforme, Non conforme, À confirmer, Non applicable, Non vérifiable) ; score = somme pondérée (1/2/3) des contrôles **évaluables** uniquement ; couverture distincte ; l'escalade n'est autorisée que sans bloquant, quel que soit le score.

## Stockage

| Clé | Contenu |
|---|---|
| `ig.settings` | Réglages (thème, client par défaut, journal de debug) |
| `ig.clientIndex` | Index des clients (id, code, nom, actif, motifs d'URL) |
| `ig.client.<id>` | Profil client validé par Zod |
| `ig.versions.<id>` | 30 dernières versions archivées |
| `ig.stats.<id>` | Événements statistiques pseudonymisés |
| `ig.audit.<id>` | Journal d'administration et dérogations |
| `ig.diagnostics.<id>` | Dernier diagnostic de détection des champs |
| `ig.salt` | Sel local aléatoire de pseudonymisation |

Chaque client est isolé dans ses propres clés ; aucune règle d'un client ne s'applique à un autre.

## Builds

- `vite.config.ts` : `admin.html`, `popup.html`, `background.js` (module) → `dist/extension`, plus `public/` (manifest, icônes, logos).
- `vite.content.config.ts` : content script en IIFE autonome (`dist/extension/content.js`), CSS Tailwind injectée dans le Shadow DOM (`?inline`, rem → px pour ne pas dépendre de la taille de police de la page hôte).
- `vite.simulator.config.ts` : simulateur → `dist/simulator`, port 5175 strict.
- `scripts/postbuild.mjs` : vérifie la présence des fichiers et l'absence d'URL externes dans le bundle.

## Tests

- `tests/unit/` (Vitest, jsdom) : classificateur (exemples A/B/C et variantes), qualité de texte, rédaction, moteur de règles, DOM/sélecteurs, stockage, statistiques, sécurité des URL, assistant, IA locale, absence d'appels réseau, manifeste.
- `tests/e2e/` (Playwright) : extension réellement chargée dans Chromium sur le simulateur ; scénarios 1 à 7, mode observation, rédaction, dashboard, inactivité hors URL autorisées, absence de requêtes externes.

## Points d'extension

- **Nouvel ITSM** : ajouter la valeur dans `ITSM_KINDS`, créer un profil avec son mapping ; l'adaptateur configurable suffit tant que l'outil est en DOM. Pour un ITSM non DOM, implémenter `ItsmAdapter`.
- **API EasyVista REST** : implémenter `EasyVistaRestClient` (lecture seule, via jeton fourni par l'organisation, jamais d'identifiants stockés).
- **Backend / blocage serveur** : `GuardianBackend.validateEscalation` (contrôle non contournable côté serveur).
- **Entra ID** : `AuthProvider` pour les rôles administrateur / team leader / technicien.
- **IA locale** : `LocalLlmProvider` (Ollama), avec repli systématique sur les règles et validation Zod des réponses.
