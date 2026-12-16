# Limites connues

## Blocage local contournable

Le blocage se fait dans le navigateur du technicien en interceptant le clic sur les boutons mappés. Il peut être contourné : désactivation ou suppression de l'extension (sauf installation forcée par stratégie), autre navigateur, autre poste, application mobile, API, raccourcis clavier ou menus non mappés, actions groupées. ITSM Guardian est un **garde-fou de qualité**, pas un mécanisme de conformité opposable. Un contrôle non contournable relève d'une règle côté EasyVista ou d'un backend.

## Sélecteurs EasyVista

Aucun sélecteur EasyVista réel n'est fourni. Le mapping doit être réalisé et validé sur l'instance du client, et revérifié après chaque mise à jour d'EasyVista. Les iframes d'origine différente et les shadow roots fermés ne sont pas accessibles.

## Analyse heuristique

- La classification Incident / Demande et l'analyse qualité reposent sur des règles et des listes de signaux en français. Ce n'est **pas** une intelligence artificielle générative. Faux positifs et faux négatifs sont possibles ; d'où le mode observation, l'état « À confirmer » et la validation par le technicien.
- Le score de classification est un indice heuristique, pas une probabilité.
- L'assistant rédactionnel est déterministe (corrections, mise en forme) : il ne comprend pas le sens et n'ajoute aucune information.

## Données et référentiels

- Les sujets, catégories, groupes, playbooks et consignes du profil DMB sont des **données de démonstration**.
- Les statistiques sont locales à chaque poste ; il n'y a pas de consolidation multi-postes dans le MVP (export CSV manuel).
- Configuration non centralisée : import/export JSON.

## Dérogations

Déclaratives, non authentifiées (nom du Team Leader saisi librement), désactivées par défaut.

## Autres

- Navigateurs : Chrome et Edge (Chromium 110+). Firefox non pris en charge.
- Le simulateur est une interface fictive : son comportement ne garantit pas celui d'EasyVista.
- L'analyse des pièces jointes et des échanges (mails, historique) n'est pas couverte.
