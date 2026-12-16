# Guide d'installation

> Ne pas déployer sur un environnement réel sans validation préalable par SEA TPI et le client, et dans le respect des politiques de gestion des extensions en vigueur.

## 1. Compiler

```bash
npm install
npm run build
npm run package     # optionnel : release/itsm-guardian-<version>.zip
```

Le dossier à charger est `dist/extension`.

## 2. Installation pilote (poste de test)

1. Ouvrir `chrome://extensions` (Chrome) ou `edge://extensions` (Edge).
2. Activer le **Mode développeur**.
3. Cliquer sur **Charger l'extension non empaquetée** et sélectionner `dist/extension`.
4. Épingler l'icône ITSM Guardian dans la barre d'outils.
5. Ouvrir la **Console d'administration** (icône → Console, ou « Options de l'extension »).
6. Vérifier que le profil **DMB — Demathieu Bard** est présent (installé par défaut).
7. Dans **Clients → DMB**, ajouter l'URL de l'instance EasyVista du client (ex. `https://<instance>/*` — motif précis, jamais `*://*/*`) puis **Enregistrer** ; accepter la demande de permission du navigateur pour cet hôte.
8. Ouvrir un ticket EasyVista, puis réaliser le **mapping** des champs et des boutons depuis l'onglet **Config** du panneau (voir [EASYVISTA_INTEGRATION.md](EASYVISTA_INTEGRATION.md)).
9. Laisser le client en **mode observation** et vérifier sur plusieurs tickets réels (couverture 100 %, aucune fausse alerte bloquante, boutons détectés).
10. Faire valider le comportement par le référent qualité / Team Leader.
11. Passer en **mode blocage** (Clients → Mode d'application, confirmation demandée), d'abord sur un groupe pilote.

## 3. Démonstration avec le simulateur

```bash
npm run simulator    # http://127.0.0.1:5175
```

Le simulateur est déjà autorisé dans le manifeste ; le panneau s'affiche immédiatement. Scénarios : `http://127.0.0.1:5175/#/ticket/1` à `#/ticket/7`.

## 4. Déploiement centralisé (après validation)

L'extension doit être publiée dans un magasin privé (Chrome Web Store en visibilité privée / non répertoriée, ou Microsoft Edge Add-ons), ou hébergée en interne (fichier `.crx` + manifeste de mise à jour XML) selon la politique de l'organisation.

Stratégies usuelles (à valider avec l'équipe poste de travail du client) :

| Navigateur | Stratégie | Valeur |
|---|---|---|
| Chrome | `ExtensionInstallForcelist` | `<id_extension>;<url_de_mise_à_jour>` |
| Edge | `ExtensionInstallForcelist` | `<id_extension>;<url_de_mise_à_jour>` |
| Chrome / Edge | `ExtensionSettings` | `runtime_allowed_hosts` / `runtime_blocked_hosts` pour restreindre les hôtes |

Distribution via GPO (modèles ADMX Chrome/Edge) ou Intune (profil de configuration « Catalogue des paramètres »).

Configuration : exporter le profil client validé (Clients → Exporter) et l'importer sur les postes (import JSON), en attendant la configuration centralisée prévue en phase ultérieure. Les permissions d'hôte optionnelles doivent être accordées une fois par poste, ou pré-autorisées via `ExtensionSettings`.

## 5. Désinstallation et purge

- Console → **Sécurité & données** → purger les données collectées ou réinitialiser.
- La désinstallation de l'extension supprime tout le stockage local.
