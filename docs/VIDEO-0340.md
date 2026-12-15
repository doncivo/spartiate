# VIDEO-0340 — Vidéos d'exercices par lien externe (lot 0.34, point 2 ; BL-222, D-1050, D-1074)

Statut : **en attente des réponses d'Ali** (Q-VIDEO-1 à Q-VIDEO-5) ; le socle indépendant des réponses est codé, aucun lien n'est intégré.
Branche `VIDEO-0340` depuis `origin/main` `9ef14330a`. Budget M. Chapitres PRD : 14 (bibliothèque, champ `media`), 13 (séance), 18 (écrans),
22 (sécurité : CSP, capabilities). Décisions : D-1130, D-1131 (plage réservée D-1130 à D-1139). Relecture sync-icloud : non requise tant que
Q-VIDEO-2 n'est pas tranchée (aucun fichier de synchro touché) ; requise si la réponse est B.

## Passe product-owner : critères

| # | Étant donné / quand / alors | Tests | État |
| --- | --- | --- | --- |
| 1 | Liste des exercices embarqués avec un lien proposé et sa source, relue par Ali avant intégration. Compte exact : **196** (conforme à D-1050). | `docs/VIDEO-0340-liens.md` (script) | fait, à relire |
| 2 | Un exercice avec un lien https : sur la fiche et en séance, bouton « Voir la vidéo » sous l'illustration, mention « S'ouvre dans le navigateur ; réseau requis. » ; un appui ouvre le lien une fois dans le navigateur du système. | `ExerciseVideoLink.test.tsx` | fait |
| 3 | Sans lien, lien invalide (http, javascript:, identifiant, espace, trop long) ou sans ouvreur (iPhone avant D-1131) : aucun bouton, aucune mention. | `ExerciseVideoLink.test.tsx`, `videoLink.test.ts` (domaine) | fait |
| 4 | Échec d'ouverture (permission, système, fenêtre bloquée) : « Impossible d'ouvrir la vidéo. Vérifie le réseau puis réessaie. » visible, bouton toujours là. | `ExerciseVideoLink.test.tsx`, `platform/videoLink/videoLink.test.ts` | fait |
| 5 | Contenu : `videoUrl` absent, `null` ou https ; toute autre valeur refusée par `validate-content`. | `scripts/content/validate.test.ts` | fait |
| 6 | Ouverture par un seul point d'appel `src/platform/videoLink` ; aucune vidéo copiée ; aucune permission Tauri changée dans ce ticket. | `platform/videoLink/videoLink.test.ts`, relecture | fait |
| 7 | Lien par défaut intégré au contenu (196 exercices). | — | **attend Q-VIDEO-1** |
| 8 | Lien modifiable par Ali depuis la fiche (saisie, effacement, retour au lien par défaut), stocké selon Q-VIDEO-2. | — | **attend Q-VIDEO-2, Q-VIDEO-5** |
| 9 | Ouverture effective sur PC (scope opener) et sur iPhone (opener iOS + capability). | — | **attend Q-VIDEO-3** |
| 10 | Bundle de départ ≤ 358 400 octets gzip ; bouton et textes dans le bloc à la demande `ExerciseMedia` (catalogue `fr.trainingMedia`). | `npm run test:bundle` (CI) | à vérifier en CI |

Garde « rien ne disparaît » : aucun exercice ne porte de lien, donc aucun élément nouveau ni retiré sur la fiche ou en séance ;
inventaires `docs/refonte/inventaire/*.json` inchangés.

## Questions pour Ali

- **Q-VIDEO-1 : lien par défaut des 196 exercices.** Sans accès web vérifiable, aucune vidéo précise n'a été choisie (aucune n'est inventée).
  A — lien de **recherche YouTube** construit depuis le nom anglais de l'exercice (règle R1, les 196 liens sont dans docs/VIDEO-0340-liens.md ;
  toujours une page de résultats, jamais une vidéo morte, mais la vidéo n'est pas choisie) ;
  B — aucun lien par défaut : le bouton n'apparaît que pour les exercices dont Ali a saisi un lien ;
  C — liste de vidéos précises choisies par un agent avec accès web, relue ligne par ligne par Ali (ticket à part, plus long ; A en attendant).
  Recommandation : **A** (couvre les 196 tout de suite, remplaçable exercice par exercice par Ali ; C plus tard si les résultats déçoivent).
- **Q-VIDEO-2 : stockage du lien modifié par Ali.**
  A — **local à l'appareil** (réglage local, aucune synchro : un lien changé sur le PC n'est pas vu sur l'iPhone) ;
  B — **publié en synchro** (table ou colonne publiée, migration additive, relecture sync-icloud, export/import) : changé une fois, vu partout.
  Recommandation : **B** (Ali utilise les deux appareils ; un lien saisi deux fois serait une perte de temps et une source d'écart).
- **Q-VIDEO-3 : adresses que l'app accepte d'ouvrir** (porte la permission Tauri `opener:allow-open-url`, aujourd'hui limitée au dépôt des versions,
  et l'enregistrement de l'opener sur iPhone).
  A — **toute adresse https** (Ali colle le lien de son choix ; le navigateur du système l'ouvre) ;
  B — **YouTube seulement** (`youtube.com`, `youtu.be` ; un autre lien est refusé à la saisie, avec un message).
  Recommandation : **A** (l'ouverture se fait hors de l'app, dans le navigateur ; la règle https sans identifiant reste appliquée).
- **Q-VIDEO-4 : libellés et place.** Bouton secondaire « Voir la vidéo » sous l'illustration (fiche et séance), mention dessous
  « S'ouvre dans le navigateur ; réseau requis. », échec : « Impossible d'ouvrir la vidéo. Vérifie le réseau puis réessaie. »
  A — tels quels ; B — autres libellés ou autre place (à dicter). Recommandation : **A**.
- **Q-VIDEO-5 : exercices personnalisés.**
  A — **oui**, même champ et même saisie depuis leur fiche ; B — non, exercices embarqués seulement.
  Recommandation : **A** (même fiche, même geste ; coût faible si Q-VIDEO-2 = B).

## Passe training (agent du module) : conception retenue

- **Contrat** (D-1130) : `ExerciseBase.videoUrl?: string | null`, champ JSON `videoUrl` facultatif, distinct de `media.video` (fichier du paquet,
  inchangé). Domaine pur `src/domain/training/videoLink.ts` : `normalizeVideoLink`, `exerciseVideoLink`, `VIDEO_LINK_MAX_LENGTH` (2 048).
  `toEmbeddedExercise` ne pose le champ que s'il porte un lien retenu. Même règle dans `validate-content.mjs`.
- **Façade** (D-1131) : `src/platform/videoLink/index.ts` — `VideoLinkOpener`, `VideoLinkError` (`video-link-invalid`, `video-link-open-failed`),
  `createOpenerVideoLink` (PC, `@tauri-apps/plugin-opener` importé à la demande), `createWindowVideoLink` (navigateur de développement,
  `noopener,noreferrer`), `resolveVideoLinkOpener` (iPhone : `null`), `getVideoLinkOpener` / `setVideoLinkOpener` (injection de test).
- **Écran** : `src/features/training/media/ExerciseVideoLink.tsx`, rendu par `ExerciseMedia` (bloc déjà à la demande sur la fiche, LibraryView,
  et en séance, ActiveSession) : rien au départ. Bouton `ui/Button` secondaire, mention reliée par `aria-describedby`, erreur `role="alert"`.
  Textes dans `src/i18n/fr.trainingMedia.ts` (catalogue chargé avec le bloc) ; CSS par jetons seulement.
- **Sécurité** : CSP inchangée (l'ouverture se fait hors de la WebView) ; **aucune permission Tauri changée**. Conséquence assumée : tant que
  Q-VIDEO-3 n'est pas tranchée, un lien ouvert sur PC serait refusé par le scope opener (message d'échec visible) ; aucun lien n'existant,
  rien n'est visible pour Ali.
- Reste à coder après les réponses : intégration des liens (script, pas à la main, D-51), saisie depuis la fiche (Q-VIDEO-2, Q-VIDEO-5),
  scope opener et opener iOS (Q-VIDEO-3), relecture security-privacy de la capability, relecture sync-icloud si Q-VIDEO-2 = B.

## Passe qa-test

- Preuve rouge : commit `4600e13e1` (tests seuls ; 3 fichiers sans module, 1 test du validateur en échec).
- Vert : commit de code de cette branche ; local : `videoLink.test.ts` (domaine, plateforme), `src/features/training/media/`, `media.test.ts`,
  `scripts/content/validate.test.ts`, `content.test.ts`, `content02.test.ts` : 8 fichiers, 131 tests verts ; typecheck et lint des fichiers touchés.
- Gardes : `prudent-review.mjs --write` (section générée de docs/decisions-a-prendre.md seulement, D-1130 et D-1131) ;
  `self-computed-tests.mjs --write` : relevé inchangé. Suite complète, bundle, e2e : CI.

## Passe code-reviewer

Relecture du diff à froid, appuyée sur les tests : **approuvée pour le socle**, le ticket reste ouvert (critères 7 à 9).

- Couches : domaine pur (aucun import Tauri ni React) ; ouverture seulement par `src/platform/videoLink` ; l'écran ne connaît ni Tauri ni `window`.
- Sécurité : seul https sans identifiant est ouvert, vérifié deux fois (domaine à l'affichage, façade à l'ouverture) ; `noopener,noreferrer` en
  navigateur ; aucune capability ni CSP modifiée ; aucun appel réseau de l'app.
- Échec silencieux : aucun (rejet → `role="alert"`, bouton gardé). Correction de revue : l'échec était un booléen, réutilisable sous l'exercice
  suivant si le bloc était réutilisé ; il est désormais rattaché au lien (`failedUrl`).
- Bundle : bouton, façade et textes dans le bloc à la demande `ExerciseMedia` ; `@tauri-apps/plugin-opener` importé à la demande ; mesure locale
  `npm run test:bundle` avant push.
- Écart signalé : le validateur refuse un `videoUrl` avec espaces de bord, le domaine les retire ; voulu (contenu strict, saisie tolérante).
- Écart de méthode : `prudent-review.mjs --write` réécrit la section générée de docs/decisions-a-prendre.md (garde CI) ; aucune Q- n'y est écrite.
