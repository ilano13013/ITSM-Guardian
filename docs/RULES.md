# Référence du moteur de règles

## Structure d'une règle

```
SI    conditions (client implicite, actions, types de ticket, catégories, sujets, priorités, groupes, conditions sur champs ET/OU)
ALORS contrôle (voir ci-dessous)
SINON résultat avec sévérité, message, conseil de correction, consignes liées
SAUF  exceptions (conditions sur champs : la règle devient « Non applicable »)
```

## Contrôles disponibles

| Type | Effet |
|---|---|
| `required` | Le champ est renseigné |
| `minLength` | Longueur minimale |
| `pattern` | Expression régulière (validée, longueur bornée) |
| `forbiddenValues` / `allowedValues` | Liste de valeurs interdites / autorisées |
| `quality` | Analyse qualité du critère (titre, localisation, téléphone, matériel, contexte, description, tâches, analyse, sujet, texte libre) : vide, insuffisant, générique (`.`, `RAS`, `voir ticket`, `idem`…), charabia |
| `consistency` | Cohérence titre/description, sujet/contenu, tâches/analyse, catégorie/type |
| `referential` | Valeur présente dans un référentiel du client (sujets, catégories, groupes) |
| `conditionalRequired` | Champ requis si une condition est vraie |
| `classification` | Type sélectionné cohérent avec la classification (confirmation possible) |
| `acknowledgement` | Consigne marquée comme lue |

## Sévérités et états

- Sévérités : **INFO** (poids 1), **WARNING** (2), **BLOCKER** (3). Une sévérité distincte peut s'appliquer quand le résultat est incertain (`uncertainSeverity`).
- États : **Conforme**, **Non conforme**, **À confirmer**, **Non applicable**, **Non vérifiable**.
- Score = poids des contrôles conformes / poids des contrôles évaluables. « Non vérifiable » et « Non applicable » sont exclus du score ; la **couverture** mesure la part vérifiable.
- L'escalade est autorisée **uniquement** s'il n'y a aucun BLOCKER non satisfait (non conforme, à confirmer non confirmé, ou non vérifiable avec la politique « bloquer »). Le score ne l'emporte jamais.

## Règles DMB (profil pilote)

| Id | Sévérité | Actions | Objet |
|---|---|---|---|
| dmb-title | BLOCKER | escalade, transfert | Titre explicite, synthétique, professionnel |
| dmb-location | BLOCKER | escalade, transfert | Localisation (agence, chantier, site, bureau…) |
| dmb-callbackNumber | BLOCKER | escalade, transfert | Numéro de rappel exploitable |
| dmb-equipment | BLOCKER | escalade, transfert | Matériel identifié |
| dmb-context | BLOCKER | escalade, transfert | Circonstances |
| dmb-description | BLOCKER | escalade, transfert | Description précise |
| dmb-tasks | BLOCKER | escalade, transfert | Manipulations réalisées |
| dmb-analysis | BLOCKER | escalade, transfert | Conclusions des investigations |
| dmb-subject | BLOCKER | escalade, transfert | Sujet renseigné et cohérent |
| dmb-classification | BLOCKER | escalade, transfert | Type cohérent avec le contenu |
| dmb-category-type | WARNING | escalade, transfert | Catégorie cohérente avec le type |
| dmb-assignment-group | BLOCKER | transfert | Groupe d'affectation renseigné |
| dmb-p1-ack | BLOCKER | escalade, transfert | Consigne P1 lue (priorité « P1 - Critique ») |
| dmb-error-message | INFO | escalade, transfert | Message d'erreur exact dans la description |

Les référentiels (sujets, catégories, groupes, playbooks) du profil DMB sont des **données de démonstration** à remplacer par ceux du client.

## Classification Incident / Demande

Heuristique à base de signaux pondérés (« ne fonctionne plus », « erreur », « impossible de » → incident ; « souhaite », « installer », « création de compte », « besoin » → demande), pondérés selon le champ (titre, description, contexte…). Cas ambigus (installation + dysfonctionnement) → **Indéterminé** avec question de levée de doute : « Le logiciel était-il déjà installé et fonctionnel sur le poste ? ». Le score affiché est un indice de confiance heuristique, pas une probabilité. Des signaux supplémentaires peuvent être ajoutés par client (Consignes → Classification).

## Tester une règle

Console → Règles → une règle → **Tester** : saisir des valeurs de champs fictives et visualiser l'état, la sévérité et le message obtenus.
