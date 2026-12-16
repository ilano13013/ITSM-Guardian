# Sécurité et confidentialité

## Engagements du MVP

| Exigence | Mise en œuvre | Vérification |
|---|---|---|
| Aucun transfert de données clients vers Internet | Aucun `fetch`/XHR/WebSocket/beacon dans le code (hors connecteur IA local désactivé) ; CSP `connect-src 'self'` sur les pages d'extension | Test unitaire de scan du code source, scan post-build des URL, test e2e enregistrant toutes les requêtes (aucune requête externe) |
| Aucun appel à une API IA externe | Moteur de règles local ; `LocalLlmProvider` limité à `localhost`/`127.0.0.1`/hôtes approuvés explicitement, non activé | Tests `isEndpointAllowed` |
| Aucune télémétrie externe | Statistiques et journaux uniquement dans `chrome.storage.local` | — |
| Aucun stockage d'identifiants, aucun mot de passe | Aucun champ d'identifiant, aucune lecture de champ `password` | — |
| Aucune extraction de cookies | Pas de permission `cookies` | Test du manifeste |
| Aucun contournement d'authentification / permissions EasyVista / accès API non autorisé | L'extension agit uniquement dans la session déjà ouverte par le technicien, sur ce qu'il voit ; aucun appel API | — |
| Aucune modification de base de données | Seuls les champs du formulaire sont modifiés, et uniquement après validation explicite du technicien | Tests e2e rédaction (prévisualisation, insertion, restauration) |
| Permissions minimales | `storage`, `scripting` ; hôtes du simulateur uniquement ; hôtes clients en permissions **optionnelles** demandées par l'administrateur | Test du manifeste |
| Activation limitée aux URL autorisées | Enregistrement dynamique par motif + double vérification à l'exécution ; motifs trop larges refusés (`<all_urls>`, `*://*/*`, `https://*/*`, TLD seul) | Tests URL, test e2e « inactif hors URL autorisées » |
| Validation des configurations importées | Zod strict + taille max 5 Mo + assainissement (`deepSanitize` : balises, `javascript:`, gestionnaires d'événements, caractères de contrôle, clés `__proto__`) ; client importé forcé en observation | Tests stockage |
| Protection contre l'injection HTML/JS | Rendu React exclusivement textuel (aucun `dangerouslySetInnerHTML`), UI isolée en Shadow DOM, expressions régulières bornées (`safeRegex`) | Tests |
| Journalisation minimale | Tampon de 200 entrées techniques, sans contenu de ticket ; journal de debug désactivé par défaut | — |
| Purge des données locales | Console → Sécurité & données : purge par client, réinitialisation complète | Tests stockage |
| Conservation configurable | `retention.statsDays` (90 j par défaut), `retention.auditDays` (180 j) | Test de rétention |

## Données conservées

- **Configuration** des clients (règles, consignes, mapping).
- **Statistiques** : horodatage, identifiant de ticket **pseudonymisé** (SHA-256 avec sel local aléatoire, tronqué), action, résultat, types, catégorie, sujet, identifiants des règles/champs en échec, score, couverture. **Aucun contenu de ticket**, aucun numéro de rappel, aucun nom d'utilisateur, aucun texte saisi.
- **Audit** : modifications de configuration, dérogations (motif, justification, nom déclaré du Team Leader).

Le contenu intégral des tickets n'est jamais stocké ; il n'est traité qu'en mémoire dans l'onglet de la page.

## Contenu de ticket = donnée non fiable

Le contenu des tickets n'est jamais interprété comme une instruction. Pour le futur connecteur d'IA locale, il est délimité (`asUntrustedData`), les balises de fermeture sont neutralisées, la consigne système rappelle qu'il s'agit de données, et la réponse est validée par un schéma strict ; en cas d'écart, repli sur le moteur de règles.

## Export CSV

Les valeurs commençant par `=`, `+`, `-`, `@`, tabulation ou retour chariot sont préfixées d'une apostrophe (protection contre l'injection de formules).

## Limites de sécurité

Le blocage étant local, il **n'est pas un contrôle de sécurité** : un utilisateur peut désactiver l'extension, utiliser un autre navigateur ou une autre interface. Les dérogations sont déclaratives (non authentifiées) dans le MVP. Un contrôle non contournable nécessite un blocage côté serveur (voir [ROADMAP.md](ROADMAP.md)).

## Signalement

Toute vulnérabilité doit être signalée en interne à l'équipe SEA TPI responsable du projet, sans divulgation publique.
