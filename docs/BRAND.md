# Identité visuelle

## Nom et signature

**ITSM Guardian** — *Quality before escalation.*

## Logo

Un **bouclier** (protection, garde-fou) contenant une **coche** (conformité). Fichiers :

- `public/brand/logo-mark.svg` — symbole seul ;
- `public/brand/logo-horizontal.svg` — symbole + nom ;
- `public/icons/icon{16,32,48,128}.png` — icônes de l'extension (`npm run icons`) ;
- composants React `LogoMark` et `Wordmark` (`src/ui/Logo.tsx`).

Zone de protection : au moins la largeur de la coche autour du symbole. Ne pas déformer, ne pas changer les couleurs du dégradé, ne pas poser sur un fond bleu électrique.

## Couleurs

| Rôle | Nom | Valeur |
|---|---|---|
| Fond principal sombre / en-têtes | Bleu nuit 900 | `#0B1530` |
| Surfaces sombres | Bleu nuit 800 / 700 | `#111E42` / `#1A2A57` |
| Accent, actions principales | Bleu électrique 500 | `#2F6BFF` |
| Accent survol | Bleu électrique 600 | `#1F55E6` |
| Conforme | Vert | `#16A34A` |
| Avertissement / À confirmer | Ambre | `#F59E0B` |
| Bloquant / Non conforme | Rouge | `#DC2626` |

Les couleurs d'état sont réservées aux états et sont **toujours accompagnées d'une icône et d'un libellé** (accessibilité, daltonisme). Graphiques du dashboard : une seule teinte de marque pour une série unique ; Incident / Demande en couleurs catégorielles distinctes (`#257DE0` / `#F47230`).

## Typographie

Segoe UI Variable / Segoe UI (postes Windows), repli Inter / system-ui.

## Thèmes

Clair et sombre (réglage dans le panneau et la console). Le panneau utilise un en-tête bleu nuit dans les deux thèmes.

## Ton

Professionnel, factuel, bienveillant : on explique ce qui manque et comment le corriger (« Veuillez corriger les éléments signalés avant de poursuivre. »), sans culpabiliser.
