# Guide utilisateur

## Pour le technicien

### Le panneau ITSM Guardian

Sur les pages ITSM autorisées, un panneau s'affiche à droite de l'écran. Il est **redimensionnable** (bord gauche), **repliable** (bouton en haut) et s'adapte au thème clair/sombre.

En-tête :

- client actif et numéro du ticket ;
- **score de qualité** (sur les contrôles évaluables) et **couverture** (part des contrôles qui ont pu être vérifiés) ;
- type sélectionné / type recommandé ;
- statut d'escalade : **Autorisée** ou **Bloquée** (avec le nombre de points bloquants).

> Le score est indicatif. Un ticket à 90 % avec un point bloquant reste bloqué.

### Onglet Contrôle

La liste des critères (Titre, Localisation, Numéro de rappel, Matériel, Contexte, Description, Tâches, Analyse, Sujet, classification…) avec pour chacun : icône + libellé d'état (Conforme, Non conforme, À confirmer, Non applicable, Non vérifiable), sévérité, message, conseil. Boutons :

- **Aller au champ** : place le curseur dans le champ concerné ;
- **Confirmer** : pour les points « À confirmer » (la confirmation est annulée si la valeur change) ;
- **Consigne** : affiche la consigne liée.

### Onglet Assistant

- Classification proposée (Incident / Demande / Indéterminé), justification, signaux détectés, score heuristique (ce n'est **pas** une probabilité).
- En cas d'incohérence : « Incohérence de qualification détectée : ce ticket semble correspondre à une demande. » Vous pouvez **corriger le type** (après confirmation) ou **conserver** le type actuel ; rien n'est modifié automatiquement.
- Sujets détectés, **questions à poser** (celles dont la réponse figure déjà dans le ticket ne sont pas proposées), informations manquantes, actions suggérées et actions déjà réalisées, sujet suggéré issu du référentiel.

### Onglet Rédaction

Reformulation professionnelle, mise en forme des tâches, structuration de l'analyse, suggestion de titre. Chaque proposition est **prévisualisée** ; elle n'est insérée qu'après clic sur « Insérer », et peut être **annulée** (restauration de la valeur d'origine). L'outil n'invente aucune information (pas de numéro, pas de manipulation).

### Onglet Consignes

Consignes du client applicables au ticket courant (procédures, rappels P1…). Les consignes à lecture obligatoire (ex. P1) doivent être marquées comme lues avant l'escalade.

### Onglet Config

Diagnostic de détection des champs et des boutons (trouvé / non trouvé, sélecteur utilisé) et **mapping visuel** : « Sélectionner » puis cliquer sur l'élément dans la page ; des sélecteurs candidats sont proposés et enregistrés dans une nouvelle version du profil.

### Lors d'une escalade ou d'un transfert

- **Mode observation** : l'action se fait normalement ; les écarts sont seulement signalés.
- **Mode blocage** : si des points bloquants subsistent, une fenêtre **« Escalade refusée »** (ou « Transfert refusé ») liste les éléments manquants avec « Aller au champ ». Corrigez, puis **Relancer la vérification** : si tout est conforme, l'action est relancée automatiquement, une seule fois.
- La **sauvegarde** du ticket n'est jamais bloquée.
- Si les dérogations sont activées par l'administrateur : section « Demande de dérogation » dans la fenêtre de blocage (motif, justification, nom du Team Leader) puis « Escalader sous dérogation ». La dérogation est déclarative (non authentifiée dans le MVP), tracée localement et limitée dans le temps.

## Pour l'administrateur

Ouvrir la console : icône de l'extension → **Console d'administration** (ou page d'options).

| Section | Usage |
|---|---|
| Vue d'ensemble | État des clients, mode, règles actives, dernières modifications |
| Clients | Créer, cloner, importer/exporter (JSON), dupliquer, supprimer ; URL autorisées (demande de permission) ; fonctionnalités ; **mode observation / blocage** ; politiques (non vérifiable, localisation, téléphone, matériel) ; dérogations ; conservation |
| Configuration ITSM | Mapping des champs et des boutons : sélecteurs, sélecteurs de secours, mapping visuel (réalisé depuis l'onglet Config du panneau, sur la page ITSM), valeurs de types, référentiels (sujets, catégories, groupes) |
| Règles | Éditeur SI / ALORS / SINON sans code : conditions, contrôle, sévérité, message, conseil, consignes liées, exceptions ; **tester** une règle sur un ticket saisi ; dupliquer, désactiver, supprimer |
| Consignes | Consignes (import CSV `titre;type;contenu`), playbooks (sujets, déclencheurs, questions, actions, types de ticket), signaux de classification supplémentaires |
| Dashboard qualité | KPI, filtres (client, période, type, catégorie, sujet, non-conformité, criticité), graphiques et tableaux, export CSV, données de démonstration |
| Journal & versions | Historique des modifications, restauration d'une version |
| Sécurité & données | Purge des données collectées, réinitialisation, journal technique |
| Limites & à propos | Limites connues du MVP |

Toute configuration importée est validée et assainie ; un client importé est forcé en mode observation.
