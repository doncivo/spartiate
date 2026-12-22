# Réglages GitHub à faire par Ali (CI-4)

**Ne fais rien avant que l’agent t’annonce la version 0.34.6 publiée** (PC et iPhone).

But : la clé qui signe les mises à jour PC et le jeton qui publie ne doivent être lisibles que par une publication (un tag), plus par n'importe quelle branche.

Toi seul manipules les valeurs. Ne les colle jamais dans une session d'agent ni dans une capture d'écran ; si un assistant t'accompagne, il te dit où cliquer, tu saisis les valeurs toi-même, écran non partagé.

GitHub ne réaffiche jamais un secret : tu vas le ressaisir depuis ta sauvegarde.

## Ordre à respecter

| Quand | Étapes | Effet sur les publications |
| --- | --- | --- |
| Après l’annonce de la 0.34.6, de préférence avant la fusion de la branche AUDIT-CI | 1 à 4 | Aucun : les secrets actuels du dépôt restent en place et servent tant que ceux de `signing` manquent. |
| Fusion dans `main` (par l'agent) | | Aucun. |
| Après une première publication PC réussie avec le nouveau workflow | 5 et 6 | La clé n'est plus lisible hors d'un tag `v*`. |

Ne fais aucune de ces étapes pendant qu'une publication est en cours.

## Préparer les environnements

1. **Retrouver la clé.** D'après `docs/SPA-002.md` (étapes 1 à 3), tu dois avoir :
   - le fichier `spartiate-updater.key`, sur ton PC dans le dossier `.spartiate-signing` de ton profil Windows (`%USERPROFILE%\.spartiate-signing`) ;
   - sa copie en pièce jointe dans ton coffre chiffré, et une copie de secours chiffrée hors du PC ;
   - son mot de passe, dans ton gestionnaire de mots de passe.

   Si tu ne retrouves pas le fichier ou le mot de passe : **arrête-toi ici**, ne supprime rien, ne régénère aucune clé (les applications installées n'accepteraient plus les mises à jour), et préviens l'agent. La fusion reste sans risque.

2. **Créer l'environnement `signing`.** Page <https://github.com/doncivo/spartiate/settings/environments>.
   1. Bouton « New environment », nom `signing`, bouton « Configure environment ».
   2. Ne coche pas « Required reviewers ».
   3. Rubrique « Deployment branches and tags » : dans la liste, choisis « Selected branches and tags ».
   4. Bouton « Add deployment branch or tag rule » : « Ref type » = **Tag**, « Name pattern » = `v*`, bouton « Add rule ».

3. **Y saisir les deux secrets.** Même page, rubrique « Environment secrets », bouton « Add environment secret », une fois par secret :
   - nom `TAURI_SIGNING_PRIVATE_KEY`, valeur : tout le contenu du fichier `spartiate-updater.key` (ouvre-le avec le Bloc-notes, « Tout sélectionner », copier, coller dans GitHub, ferme sans enregistrer). Pas le fichier `.pub` ;
   - nom `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, valeur : le mot de passe de la clé.

   Les noms doivent être exacts. Efface ensuite le presse-papiers **et son historique** : touches Windows + V, puis « Effacer tout » (si une entrée est épinglée, supprime-la aussi).

4. **Limiter l'environnement `releases`.** Même page des environnements, clique sur `releases`.
   1. « Deployment branches and tags » : « Selected branches and tags ».
   2. « Add deployment branch or tag rule » : « Ref type » = **Tag**, motif `v*`, « Add rule ».
   3. Une seconde règle : « Ref type » = **Tag**, motif `ios-v*`, « Add rule ».
   4. Ne touche pas à son secret `RELEASES_TOKEN`.

## Après une première publication réussie

La preuve est une version publiée par un tag posé **après** la fusion **et après la saisie des deux secrets** (étape 3). Elle doit montrer, dans <https://github.com/doncivo/spartiate/actions/workflows/build-windows.yml>, les jobs « Signer l'installeur » et « publish » en vert.

5. **Vérifier avant de supprimer.** Page des environnements, `signing` : les deux noms de l'étape 3 y figurent, et les deux ont été saisis **avant** cette publication (compare la date affichée à côté de chaque secret à celle du run). S'il en manque un, ou s'il a été saisi ou modifié après, la publication ne prouve rien pour lui : ne supprime rien et attends la publication suivante.

6. **Supprimer les anciens secrets du dépôt.** Page <https://github.com/doncivo/spartiate/settings/secrets/actions>, rubrique « Repository secrets » (pas « Environment secrets ») : icône corbeille en face de `TAURI_SIGNING_PRIVATE_KEY`, confirme ; puis de même pour `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

   Après cela, un tag posé avant la fusion ne peut plus être re-signé (relancer son seul job « publish » reste possible pendant 30 jours).

## Contrôle final

- <https://github.com/doncivo/spartiate/settings/environments> : `signing` = 1 règle (tag `v*`), 2 secrets ; `releases` = 2 règles (tags `v*` et `ios-v*`), 1 secret.
- <https://github.com/doncivo/spartiate/settings/secrets/actions> : plus aucun secret `TAURI_…` sous « Repository secrets ».
- La publication suivante (PC et iPhone) passe au vert. C'est la seule preuve complète.

L'agent peut vérifier les noms et les règles, sans jamais lire de valeur.

## Retour arrière

- **La signature échoue avant l'étape 6** (mauvaise valeur collée) : dans `signing`, supprime les deux secrets ; les secrets du dépôt reprennent le relais. Relance les jobs en échec. Rien n'a été publié.
- **La signature échoue après l'étape 6** : ressaisis les deux secrets (étape 3) depuis ta sauvegarde, puis relance les jobs en échec.
- **Une publication est refusée par une règle** (message « not allowed to deploy to … due to environment protection rules ») : dans l'environnement nommé, corrige le motif, ou repasse « Deployment branches and tags » à « No restriction », puis relance.
- **Tout annuler** : repasse `releases` à « No restriction », recrée les deux secrets dans « Repository secrets » s'ils ont été supprimés, supprime l'environnement `signing`. Le workflow peut rester tel quel.

## Ce que cela ne couvre pas

Un compte ou un outil ayant le droit d'écriture sur le dépôt peut encore poser un tag `v*` sur un commit modifié. L'empêcher demanderait une règle de protection des tags (ruleset), non préparée ici.
