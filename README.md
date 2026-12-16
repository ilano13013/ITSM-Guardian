# ITSM Guardian

> **Quality before escalation.**

ITSM Guardian est une extension Chrome / Edge (Manifest V3) qui s'affiche par-dessus l'outil ITSM (EasyVista en priorité) pour aider les techniciens N1 des centres de services à **qualifier correctement un ticket avant de l'escalader ou de le transférer**.

Elle :

- contrôle en temps réel la qualité des informations saisies (9 critères DMB : titre, localisation, numéro de rappel, matériel, contexte, description, tâches, analyse, sujet) ;
- assiste le technicien pendant l'appel (questions à poser selon le sujet, informations manquantes, actions suggérées) ;
- vérifie la cohérence **Incident / Demande** et signale les incohérences, sans jamais corriger le type silencieusement ;
- propose une aide rédactionnelle déterministe (reformulation, mise en forme des tâches, structuration de l'analyse, titre), toujours prévisualisée et validée par le technicien ;
- **empêche localement** l'escalade ou le transfert d'un ticket non conforme (mode blocage), ou se contente de signaler (mode observation) ;
- offre une console d'administration sans code (clients, mapping visuel des champs, règles, consignes, versions, import/export) et un dashboard qualité local.

**Pilote :** Demathieu Bard (code `DMB`), centres de services SEA TPI.

Le MVP est **entièrement local** : aucun serveur, aucune API IA externe, aucune télémétrie, aucune modification d'EasyVista, aucune API EasyVista obligatoire.

> ⚠️ Le blocage est réalisé dans le navigateur du technicien : il est **contournable** (désactivation de l'extension, autre navigateur, API…). C'est un garde-fou de qualité, pas un contrôle de sécurité. Voir [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

> ⚠️ Les sélecteurs HTML fournis ciblent **uniquement le simulateur de démonstration**. Les sélecteurs réels d'EasyVista ne sont pas connus et ne sont pas inventés : ils doivent être relevés avec le mapping visuel sur l'instance du client. Voir [docs/EASYVISTA_INTEGRATION.md](docs/EASYVISTA_INTEGRATION.md).

## Démarrage rapide

Prérequis : Node.js 20+ et Chrome 110+ ou Edge 110+.

```bash
npm install
npm run build          # typecheck + extension (dist/extension) + simulateur (dist/simulator)
npm run simulator      # sert le simulateur sur http://127.0.0.1:5175
```

Puis dans `chrome://extensions` ou `edge://extensions` : activer le **mode développeur**, **Charger l'extension non empaquetée**, choisir `dist/extension`. Ouvrir http://127.0.0.1:5175 : le panneau ITSM Guardian apparaît à droite.

Détails : [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev:simulator` | Simulateur en mode développement (port 5175) |
| `npm run build` | Typecheck, build pages + service worker, build du content script, build du simulateur, vérifications post-build (fichiers requis, absence d'URL externes) |
| `npm run simulator` | Sert le simulateur compilé (port 5175) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Tests unitaires et d'intégration (Vitest) |
| `npm run test:e2e` | Tests de bout en bout (Playwright, extension réellement chargée dans Chromium) — nécessite `npm run build` |
| `npm run package` | Crée `release/itsm-guardian-<version>.zip` |
| `npm run icons` | Régénère les icônes PNG à partir du logo |

## Simulateur

Le simulateur (`simulator/`) est une **interface de démonstration fictive inspirée d'un outil ITSM**. Ce n'est pas EasyVista et il n'en reproduit pas le code. Il contient 7 scénarios fictifs (`#/ticket/1` à `#/ticket/7`) :

1. Incident Outlook incomplet
2. Demande mal classifiée (installation Visio)
3. Incident VPN (assistant de qualification)
4. Ticket conforme
5. Tentative de contournement de qualification (`.`, `RAS`, `voir ticket`…)
6. Classification ambiguë (installation + dysfonctionnement)
7. Champ non détecté (structure HTML de la localisation modifiée → diagnostic)

## Documentation

| Document | Contenu |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Documentation technique : modules, flux, stockage, builds |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | Guide utilisateur (technicien) et administrateur |
| [docs/INSTALLATION.md](docs/INSTALLATION.md) | Installation pilote et déploiement centralisé |
| [docs/EASYVISTA_INTEGRATION.md](docs/EASYVISTA_INTEGRATION.md) | Intégration EasyVista : mapping, validation, passage en blocage |
| [docs/RULES.md](docs/RULES.md) | Référence du moteur de règles et des règles DMB |
| [docs/SECURITY.md](docs/SECURITY.md) | Sécurité, données, confidentialité |
| [docs/LIMITATIONS.md](docs/LIMITATIONS.md) | Limites connues |
| [docs/BRAND.md](docs/BRAND.md) | Logo et identité visuelle |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Feuille de route et critères d'acceptation |
| [CLAUDE.md](CLAUDE.md) | Consignes pour les contributions assistées |

## Stack

React 18 · TypeScript (strict) · Vite 6 · Tailwind CSS 3 · Chrome Storage · Shadow DOM · MutationObserver · Zod · Vitest · Playwright · Lucide · Recharts.
