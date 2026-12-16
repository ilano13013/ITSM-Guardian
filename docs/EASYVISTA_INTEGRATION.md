# Intégration EasyVista

## Principe

ITSM Guardian ne modifie ni le code, ni la base, ni les permissions d'EasyVista et n'utilise aucune API EasyVista dans le MVP. Il **lit** les champs affichés dans la page du technicien et **intercepte localement** les clics sur les boutons d'escalade et de transfert.

## Ce qui n'est pas connu (et n'est pas inventé)

Les sélecteurs HTML réels d'EasyVista ne sont pas documentés publiquement de façon stable et varient selon la version, le paramétrage et les formulaires du client. **Aucun sélecteur EasyVista n'est fourni.** Les sélecteurs du profil DMB (`#sim-…`, `[data-sim-field=…]`) ciblent uniquement le simulateur ; ils portent `source: "simulator"` et devront être remplacés.

## Champs à mapper

Titre, Localisation, Numéro de rappel, Matériel, Contexte, Description, Tâches, Analyse, Sujet, Type de ticket, Catégorie, Sous-catégorie, Priorité, Groupe d'affectation, Numéro de ticket, Message d'erreur, et éventuellement Utilisateur, Impact, Urgence, Statut. Boutons : **Escalader**, **Transférer**, **Enregistrer** (la sauvegarde n'est jamais bloquée ; son mapping sert à l'observation).

Un champ non mappé ou introuvable rend les règles associées **non vérifiables** : elles ne sont jamais comptées conformes et, selon la politique du client (`unverifiablePolicy`), bloquent ou avertissent.

## Procédure de mapping

1. Ajouter l'URL de l'instance dans le profil client (permission d'hôte accordée).
2. Ouvrir un ticket (formulaire de qualification complet), panneau → onglet **Config**.
3. Pour chaque champ : **Sélectionner**, cliquer sur le champ dans la page. ITSM Guardian propose plusieurs candidats (id stable, `name`, attributs `data-*`, `aria-label`, libellé associé, chemin CSS) avec le nombre d'éléments correspondants ; choisir de préférence un sélecteur **unique et stable** (éviter les identifiants générés dynamiquement).
4. Faire de même pour les boutons d'escalade et de transfert.
5. Compléter dans la console (Configuration ITSM) les **sélecteurs de secours** (`label:Localisation`, `xpath:…`), les valeurs du champ type (« Incident », « Demande »…), les référentiels (sujets, catégories, groupes).
6. Vérifier le **diagnostic** (onglet Config) : tous les champs « trouvés ».

Syntaxe des sélecteurs :

| Préfixe | Exemple | Remarque |
|---|---|---|
| `css:` (défaut) | `css:#txtTitle` | `>>>` traverse un shadow root ouvert : `css:ev-form >>> input[name=title]` |
| `label:` | `label:Localisation` | Champ associé à un libellé visible |
| `xpath:` | `xpath://td[.='Analyse']/following-sibling::td//textarea` | En dernier recours |

Les iframes **de même origine** peuvent être chaînées (`frames`) ; les iframes d'une autre origine ne sont pas accessibles.

## Validation avant passage en blocage

- Mode observation pendant une période pilote ; suivi du dashboard (taux de non-conformité, faux positifs).
- Couverture 100 % sur les formulaires utilisés (incident, demande).
- Tests sur les différents écrans d'escalade/transfert (bouton de barre d'outils, menu, raccourci…). Un chemin d'escalade non mappé n'est pas intercepté.
- Vérifier après chaque mise à jour EasyVista (le diagnostic signale les champs perdus).

## Évolutions prévues

- `EasyVistaRestClient` (`src/integrations/contracts.ts`) : lecture complémentaire via l'API REST EasyVista, avec un compte de service et un jeton gérés par l'organisation — jamais d'identifiants saisis par le technicien.
- Blocage côté serveur (règle métier EasyVista ou backend Guardian) pour un contrôle non contournable.
