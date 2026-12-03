# SYNC-0315b — PC : « 1 fichier en attente d'iCloud » sans fin, sens iPhone → PC bloqué

Ticket M (150k). Chapitres : PRD § 18 (états dégradés), ADR 0011 (journaux, §21, §33), ADR 0014 (journal technique). Relecture sync-icloud obligatoire (D-26).

## Constat d'Ali du 03/12 (0.31.4 sur les deux appareils, essais sans donnée réelle lue par un agent)

- PC : « Synchro incomplète depuis plus de 24 h », dernière synchro 20/11 06:51, « 1 fichier en attente d'iCloud », dernière modification de
  l'iPhone lue : 27/11 06:38 ; Synchroniser ne change rien. iPhone : « À jour », lit le PC jusqu'au 30/11. Sens iPhone → PC bloqué.
- Dossier iCloud Drive/Spartiate « Toujours conserver sur cet appareil », coches vertes partout, aucune erreur iCloud.
- Journaux PC : `folder-extra-files {"count":3}`, `sync-rust ignored-entry`, `cloud-pending {"files":1}` (×2 à 09:50), puis seulement `received`.

## Lecture du code (0.31.4, lecture seule)

1. **`folder-extra-files` ne compte que des entrées sous `devices\`** (dossier `devices`, dossiers d'appareils, dossiers d'époque :
   `store.rs`, `scan_within`, `list_device_top`, `list_epochs`), jamais la racine de Spartiate : les 3 entrées ne sont **pas** l'export et
   les deux journaux posés à la racine. Ce sont 3 noms non stricts dans un dossier d'appareil ou d'époque (copies de conflit d'iCloud
   « j-00000012 2.spj », « state 2.spx », substituts, autres).
2. `lastSyncAt` du PC n'avance que si plus rien n'est attendu (`engine.ts`, `advanced = … && pending.size === 0`) : une seule attente
   permanente fige « dernière synchro » au 20/11 même si des lectures ont eu lieu ensuite.
3. Une page de journal reste « en attente » sans rien journaliser dans cinq cas (`read_journal`) : état de l'appareil illisible, tête dans
   une autre époque, segment annoncé **absent**, segment **dans le nuage**, segment présent mais **plus court** que ce que l'état annonce
   (version ancienne livrée par iCloud). Le moteur ne gardait que le marqueur `<appareil>/<époque>` : aucun nom dans les Journaux.
4. La ligne `cloud-pending` n'était écrite que quand le **nombre** changeait, sans nom ni cause.

## Hypothèses d'Ali

1. Faux positif d'attributs (fichier épinglé vu « dans le nuage ») : seuls `RECALL_ON_DATA_ACCESS`, `RECALL_ON_OPEN` et `OFFLINE` font
   « dans le nuage » (`files.rs`, `is_cloud`) ; `PINNED` n'y entre pas. Tranché par la commande de diagnostic (colonne des attributs) et
   par la cause `cloud` de la nouvelle ligne.
2. Référence morte (segment annoncé absent ou plus court) : causes `absent` et `short` de la nouvelle ligne.
3. Lien avec les entrées ignorées : très probable (point 1 ci-dessus) ; catégorie désormais journalisée.

## Fait dans ce ticket (diagnostic)

- Rust : `ReadPage.wait` (`state`, `epoch`, `absent`, `cloud`, `short`), `next.segment` = segment attendu ; entrées ignorées classées par
  identifiant fixe (`ignored-segment-copy`, `ignored-snapshot-copy`, `ignored-state-copy`, `ignored-icloud-stub`, `ignored-other`), une fois
  par session et par catégorie (ADR 0014 : aucun détail en production).
- TypeScript : `cloud-pending {files, file, kind, why}` (nom technique `<appareil 8>/<époque>/j-NNNNNNNN.spj`), réécrite quand le fichier
  ou la cause change.
- Tests : `tests/unit/sync/awaitedFile.test.ts` (3 rouges sur 0.31.4, verts après), `src/domain/sync/pendingFiles.test.ts`,
  `sync_all_cloud.rs` (`sync_0315b_*`).

## Relecture sync-icloud (D-26)

À corriger, deux points mineurs, sans perte ni changement de lecture ou de publication ; traités ainsi :
- Nombre affiché : quand un segment est `short` et que le suivant est listé dans le nuage, l'écran compte 2 fichiers au lieu de 1 (le
  marqueur masqué par son enfant devient un fichier nommé). C'est plus exact ; c'est accepté et consigné ici.
- `advanced` / `lastSyncAt` : une clé de segment posée par le lecteur peut maintenant être élaguée dans le même cycle (reprise lue jusqu'à
  la tête), là où le marqueur restait jusqu'au cycle suivant. « Dernière synchro » avance donc un cycle plus tôt. C'est accepté et consigné ici.
- Marqueur d'époque sans listage : cause `absent` (avant : `unknown`).
- Non testé : le dédoublonnage par catégorie en production (`mod.rs`, compilé hors test-hooks).

## Sortie de la commande de diagnostic (Ali, 03/12 14:48)

- `devices\012bc529…` (iPhone) : `state.spx` 5 656 o (03/12 10:24) ; `e0001-8597dd67…\j-00000001.spj` 964 299 o (29/11 14:51) ;
  `s-00000002.sps` (23/11), `s-00000003.sps` (02/12 17:21) ; aucun `j-00000002`, aucune copie de conflit.
- Attributs : 0x00080420 partout (Pinned, ReparsePoint, Archive), aucun Offline ni Recall : **hypothèse 1 écartée**.
- **Hypothèse 3 écartée pour le dossier de l'iPhone** ; les 3 entrées en trop sont ailleurs sous `devices\` (dossier du PC à lister).
- Indice : état du jour, journal figé au 29/11, lecture du PC arrêtée au 27/11. L'état est chiffré (données réelles : aucune lecture par un
  agent) : `short` ou `absent` est tranché par la ligne `cloud-pending` de la 0.31.5, qui porte désormais `at` (segment:enregistrements
  présents, où la lecture s'arrête) et `head` (segment:enregistrement annoncés par l'état de l'iPhone).

## Reste

Correctif selon la sortie de la commande de diagnostic d'Ali (liste de `devices\012bc529…`) : si une copie de conflit d'un segment porte la
version longue, lecture de la copie (en-tête et lignes authentifiés par position, rien n'est renommé ni supprimé), avenant à l'ADR 0011.
