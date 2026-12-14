# Constats à faire par Ali

Liste unique des constats sur appareil qui restent ouverts (backlog, matrice des capacités, CHANGELOG 0.28.0, 0.28.1, 0.29.0 et 0.29.1).

**Usage.** Pour chaque constat : coche `- [ ]` → `- [x]` et note la date (AAAA-MM-JJ) et la version installée à la fin de la ligne. Écris « OK » ou « KO » et une phrase, sans valeur personnelle (pas de poids, de mesure, de cible chiffrée ni de date de séance réelle). Un constat concluant fait passer la ligne de `docs/capability-matrix.md` à CONFIRMED et, pour le backlog, la ligne à « fait » (D-36). Un constat non concluant reste UNVERIFIED ; note ce qui s'est passé.

**Sécurité.** Ne supprime aucune app et ne fais aucune nouvelle installation par-dessus l'existante : la mise à jour passe par « Mettre à jour » dans SideStore. Ne lance aucun installeur. Les captures restent hors du dépôt et ne montrent ni données de santé ni code d'appairage.

**Repères.** « Plus › X » désigne l'écran Plus puis la ligne X. Les libellés sont ceux de `src/i18n/fr*.ts` ; un libellé marqué « (à vérifier) » n'a pas été relu à l'écran.

---

## iPhone

### Aujourd'hui

- [ ] **BL-016** — Aujourd'hui, pendant un cycle de programme : regarde le repère sous le titre → il affiche « Semaine n sur m » (n et m à l'écran) ; en semaine de décharge, un badge « Décharge » en bronze ; sans cycle, rien. Date : ____ Version : ____
- [ ] **CHANGELOG 0.29.0** — Aujourd'hui, carte du poids et des pas : l'objectif de pas (8 000 par défaut) s'affiche et se règle → la valeur suit le réglage, sans écrire de donnée de santé. Date : ____ Version : ____

### Entraînement › Séance

- [ ] **BL-020 (journée rouge)** — Entraînement, un jour où la récupération est dans la zone rouge (Recovery 33 ou moins), séance ouverte : « Accepter l’allègement » → les charges affichées sont environ 5 % plus basses, arrondies vers le bas au matériel ; séries et répétitions inchangées ; sans jour rouge, aucun bandeau. Date : ____ Version : ____
- [ ] **§ 13.7** — Entraînement › Séance : lance un repos (ou le minuteur de test, Plus › À propos et diagnostic), verrouille l'iPhone, attends la fin, déverrouille → la fin est à l'heure prévue (pas de dérive), le minuteur reprend après le verrouillage, et l'arrêt est correct. Date : ____ Version : ____
- [ ] **§ 23.3 (verrouillage)** — Démarre une séance, verrouille l'iPhone deux minutes, déverrouille → la séance est retrouvée telle quelle (séries saisies conservées). Date : ____ Version : ____
- [ ] **§ 23.3 (visuel)** — Parcours manuel des écrans Aujourd'hui, Entraînement, Nutrition, Progrès et Plus, en thème clair puis sombre → aucun texte coupé, aucun contraste manifestement illisible. Date : ____ Version : ____
- [ ] **H-4 (Live Activity, deux défauts)** — Lance le minuteur de test (Plus › À propos et diagnostic › Minuteur de test, 60 s), verrouille l'iPhone → le décompte est lisible sur l'écran verrouillé (texte clair sur fond de la charte) ; à la fin, l'activité affiche « Terminé » et non 0:00 ; la notification « Minuteur terminé » arrive à l'échéance. Date : ____ Version : ____
- Renvoi : **H-35** se coche dans Entraînement › Cardio ci-dessous (même geste).
- [ ] **C-078 (SEANCE-0292)** — Entraînement › Séance, séance ouverte : tape une charge et des répétitions dans une série SANS la valider, attends deux secondes, ferme l'app de force (balayage vers le haut), rouvre-la et reviens à la séance → la saisie est là et la série est toujours « À faire ». Date : ____ Version : ____
- [ ] **§ 10.3 (SEANCE-0292)** — Sur un iPhone où Spartiate n'a jamais demandé les notifications (sinon : sans objet, coche « sans objet ») : fais une première séance avec un repos → aucune demande pendant la séance, le repos reste visible dans l'app ; « Terminer la séance » → iOS demande l'autorisation des notifications. Date : ____ Version : ____

### Entraînement › Cardio

- [ ] **C-083 (SEANCE-0292)** — Entraînement › Cardio, formulaire : touche « Heure de début » → un sélecteur d'heure s'ouvre (24 h) ; touche « Durée » → le pavé numérique a une virgule ; tape « 45,30 » et enregistre → la séance affiche 45:30. Avec VoiceOver, pendant un suivi GPS : l'annonce de la distance ne revient pas plus d'une fois par minute (pas à chaque dizaine de mètres). Date : ____ Version : ____
- [ ] **H-35** — Entraînement › Cardio › « Démarrer le suivi GPS » : autorise « pendant l'utilisation », marche un parcours de distance connue (par exemple 1 km mesuré) app ouverte, puis passe brièvement en arrière-plan et reviens → l'autorisation est demandée en français ; la distance est juste à environ 5 % près ; l'écart observé après le retour est noté tel quel ; « Arrêter et reporter » remplit durée et distance ; la séance porte « Suivi GPS · Tracé gardé sur cet appareil ». Date : ____ Version : ____
- [ ] **BL-021 (refus de la localisation)** — Réglages iOS › Spartiate › Localisation (à vérifier) : refuse ; puis Entraînement › Cardio › « Démarrer le suivi GPS » → le refus est dit par un texte à l'écran et la saisie à la main reste possible. Remets ensuite l'autorisation si tu le souhaites. Date : ____ Version : ____
- [ ] **BL-021 (Exertion avec cardio)** — le lendemain d'une séance cardio longue saisie, regarde la carte de récupération (écran à confirmer) → l'Exertion de la veille est plus haute, et la phrase « L'Exertion compte la musculation et le cardio saisi (minutes × ressenti). » est présente. Date : ____ Version : ____

### Entraînement › Routines et Importer un programme

- [ ] **H-40 (coller)** — Entraînement › Routines › Importer un programme : colle un bloc préparé avec le guide (ou des lignes « Squat 4×8-10 ») → l'aperçu montre chaque exercice rapproché de la bibliothèque et les lignes non reconnues ; rien n'est écrit avant « Créer la routine » ; la routine créée se retrouve sur le PC après synchro. Date : ____ Version : ____
- [ ] **H-40 (photo)** — même écran, « Lire une photo ou une capture » : photo d'un programme papier, puis capture d'écran d'un programme (inventé ou public) → part des exercices lus sans retouche, lignes « non reconnues » montrées, routine créée après confirmation. Date : ____ Version : ____
- Renvoi : **BL-017 (routine)** se coche dans « Les deux appareils › Synchro ».

### Entraînement › Matériel

- [ ] **BL-019 (« Salle complète »)** — Entraînement › Matériel : « Salle complète » est active par défaut ; ton historique et tes routines sont intacts ; si un exercice de ta routine n'existe pas dans cette salle, il porte l'avertissement habituel. Date : ____ Version : ____

### Entraînement › Bibliothèque

- [ ] **H-8** — Entraînement › Bibliothèque › fiche d'exercice : relis les 14 correspondances d'images (liste dans `docs/MEDIA-02.md`, section « Constats à faire par Ali » ; notamment les pressions aux haltères, le pull-over au câble, le développé militaire et le rowing barre prise large) → l'image montre le même mouvement ; sinon note le nom de l'exercice. Relis aussi les exercices de tes routines. Date : ____ Version : ____
- [ ] **BL-009** — Bibliothèque › fiche d'un exercice avec photo réduite : l'image est lisible en thème clair et en thème sombre (réglage du thème : Plus, à vérifier). Date : ____ Version : ____
- [ ] **BL-012** — même fiche, en thème sombre : le fond de l'image inversée est-il encore noir, au lieu de la teinte de la carte ? « Oui » = défaut toujours présent (BL-012 reste ouvert). Date : ____ Version : ____
- [ ] **BL-132 (iPhone)** — Bibliothèque › fiche d'un exercice sans photo (pictogramme, mention « pictogramme » sous le dessin) : les deux positions (départ et arrivée) et le muscle principal en bronze correspondent au mouvement ; regarde aussi quelques pictogrammes de ta routine. Date : ____ Version : ____

### Progrès

- [ ] **BL-016 (Strength Score)** — Progrès › Strength Score : chaque groupe affiche un score, ou « — » avec sa raison s'il manque des données ; jamais « 0 » pour un groupe sans donnée. Lis aussi la note sur la source des normes (voir « Documents » ci-dessous). Date : ____ Version : ____
- [ ] **BL-019 (fibres Renpho)** — Nutrition › Journal : saisis un repas un jour où l'import Renpho avait déjà mis un total de fibres → Progrès › Corps montre toujours les fibres de ce jour (elles ne disparaissent pas au repas saisi). Date : ____ Version : ____
- [ ] **CHANGELOG 0.29.0 (bilan)** — Progrès › Bilan de la semaine : chaque phrase indique d'où vient son chiffre ; une semaine sans données dit « pas assez de données » et pas 0 ; l'export en Markdown fonctionne. Date : ____ Version : ____
- [ ] **H-32** — Progrès › Corps, verrouillage de l'app désactivé : ouvre Corps avec une photo, puis balaie vers le sélecteur d'apps → aucune photo visible dans l'aperçu ; quitte Corps, balaie de nouveau → aperçu normal. Date : ____ Version : ____
- [ ] **H-27** — Progrès › Corps › « Ajouter une photo » : la photothèque et l'appareil photo sont proposés ; la photo s'affiche et reste après relance de l'app ; aucune photo n'est envoyée sur le réseau (rien à voir dans l'app). Date : ____ Version : ____
- Renvoi : **H-19a / C-113** se coche dans « Réglages iOS » ci-dessous ; **C-152** dans « Plus » ci-dessous.

### Nutrition

- [ ] **BL-016 (Stratégie avec cible à venir)** — Nutrition › Stratégie, après une cible acceptée avec une date future : la cible en vigueur et, à côté, « À partir du… » avec la cible à venir sont affichées ; « Fixer ma cible » n'est pas pré-rempli avec une valeur prête à écraser ; un enregistrement qui passe devant une cible future demande une confirmation. Date : ____ Version : ____
- Renvoi : **BL-017 (cible du jour)** se coche dans « Les deux appareils › Synchro ».
- [ ] **CHANGELOG 0.29.0 (repas rapides)** — Nutrition › Journal : « Copier le repas d’hier » puis « Copier la journée d’hier » → les repas arrivent au journal, la quantité se modifie avant l'ajout, et les repas favoris sont enregistrés comme recettes d'une portion. Date : ____ Version : ____
- [ ] **H-12 (scan, gestes 1 à 4)** — Nutrition › Journal › recherche d'un aliment, par scan de code-barres :
  1. scanne un produit de marque → fiche Open Food Facts, provenance et attribution visibles ;
  2. recherche « skyr » et appuie sur « Chercher en ligne » → résultats en ligne ;
  3. refais le même scan en mode avion → fiche lue du cache, sans réseau ;
  4. scanne un code inconnu → message et fiche personnelle pré-remplie.
  Refuse ensuite la caméra une fois pour voir le chemin Réglages › Spartiate › Appareil photo (à vérifier). Date : ____ Version : ____

### Récupération

- [ ] **BL-018 (réveil avec « Au lit »)** — Plus › Apple Santé : pour la dernière nuit importée, l'heure de réveil est la fin du dernier segment endormi, et non la fin du bloc « Au lit » (un long bloc « Au lit » ne repousse pas le réveil). Date : ____ Version : ____
- [ ] **BL-018 (stades inconnus)** — Plus › Apple Santé : une nuit contenant un stade non reconnu affiche la raison « stade de sommeil inconnu » ; un stade connu n'est jamais compté comme absent. Date : ____ Version : ____
- [ ] **BL-018 (relecture à 45 s)** — Plus › Journaux : après une ouverture de l'app sans nouveauté, une seule entrée « recovery-import-reread » (ok ou skipped) apparaît environ 45 s plus tard ; aucune boucle. Date : ____ Version : ____
- [ ] **BL-018 (journal de recalcul)** — Plus › Journaux (à vérifier) : après une lecture, les entrées « recovery-import-diag-sleep » donnent le nombre de nuits courtes et longues ; le recalcul de règle se fait sans fichier importé. Date : ____ Version : ____
- [ ] **H-25 (pas.csv)** — lance le raccourci « Spartiate — récupération », puis Plus › Apple Santé › Raccourcis : ligne « Pas (pas.csv) » → le fichier est lu sans refus, ou les lignes rejetées portent leur raison à l'écran. Note en mots le séparateur, la décimale et le fuseau (pas les valeurs). Date : ____ Version : ____

### Plus

- [ ] **H-17 (verrou, activation)** — Plus › « Verrouillage Face ID » : désactivé par défaut ; active-le → Face ID est demandé ; refuse une fois → rien n'est activé, un message le dit. Date : ____ Version : ____
- [ ] **H-17 (verrou, relance)** — verrou activé : ferme puis rouvre l'app → écran de verrou ; Face ID → déverrouillé ; annule Face ID puis « Déverrouiller » → le repli sur le code de l'iPhone s'affiche. Date : ____ Version : ____
- [ ] **H-17 (verrou, arrière-plan)** — retour au premier plan après plus de 30 s → verrou ; après moins de 30 s → pas de verrou ; dans le sélecteur d'apps, aucun contenu lisible. Date : ____ Version : ____
- [ ] **H-41 (Apple Intelligence)** — Plus › Journaux › Outils de test › « Essai Apple Intelligence » → « Lancer l’essai » : note (ou capture hors dépôt) la réponse ou le message d'erreur et son motif. Le log de `build-ios.yml` indique si le SDK contient FoundationModels. Date : ____ Version : ____
- [ ] **H-38 / C-152 (sauvegarde iCloud)** — Réglages › [ton nom] › iCloud › Gérer le stockage › Sauvegardes › cet iPhone : Spartiate est absent ou n'occupe que quelques Ko. Vérifie que le journal reste visible dans Fichiers › Sur mon iPhone › Spartiate › Journal, et que Plus › À propos et diagnostic n'affiche aucune ligne rouge « sauvegarde iCloud ». Pour C-152, note si la base et les photos sont comptées dans la sauvegarde (la liste par app suffit ; ne regarde pas les fichiers). Date : ____ Version : ____
- [ ] **CHANGELOG 0.28.0 (thème clair)** — Plus en thème clair : interrupteurs éteints nettement visibles ; anneau de focus visible au clavier sur le PC (voir la section PC). Date : ____ Version : ____
- [ ] **CHANGELOG 0.28.1 (gêne)** — Profil › Blessures : déclare une gêne fictive (par exemple « une gêne fictive » sur un muscle), puis marque-la « guérie » → la gêne passe à l'état guéri (libellé à l'écran à confirmer). Date : ____ Version : ____

### Réglages iOS (texte agrandi, transversal)

- [ ] **H-19a / C-113 (Dynamic Type)** — Réglages iOS › Luminosité (chemin de la matrice ; à vérifier sur ton iOS) › Taille du texte, au plus grand. Ouvre Aujourd'hui, une séance, Nutrition, Progrès et Plus → le texte grandit, aucun écran ne déborde, aucun bouton n'est coupé. Date : ____ Version : ____

### Recette

- [ ] **§ 23.1 h (recette signée)** — exécute l'itération en cours de `docs/qa/iphone.md`, après l'avoir mise à jour (son état date du 4 novembre) ; consigne une capture datée et le verdict. Date : ____ Version : ____

---

## PC

### Aujourd'hui

- [ ] **BL-016 (repère)** — Aujourd'hui, pendant un cycle : « Semaine n sur m » sous le titre ; semaine de décharge : badge « Décharge » ; sans cycle, rien. Date : ____ Version : ____

### Entraînement › Séance

- [ ] **BL-014** — Démarre une séance sur le PC, fenêtre à la largeur d'usage (environ 1 210 px) : aucune coupure, aucun débordement horizontal, les boutons restent accessibles au clavier. Date : ____ Version : ____

### Entraînement › Routines

- [ ] **BL-013 (lâcher sur un champ)** — Entraînement › Routines : glisse la poignée d'un exercice et lâche-la sur un champ (« Nom du jour », nom de la routine, champ d'un exercice) → aucun texte n'est inséré dans le champ. Date : ____ Version : ____
- [ ] **BL-013 (réordonner et clavier)** — éditeur d'une routine : glisse un exercice par sa poignée, puis un jour ; sur une poignée, Alt+↑ et Alt+↓ déplacent l'élément d'un cran ; avec le Narrateur, l'annonce donne la position. Date : ____ Version : ____
- [ ] **H-40 (photo, PC)** — Entraînement › Routines › Importer un programme › « Lire une photo ou une capture » : une photo d'un programme papier et une capture d'écran → lignes lues, exercices rapprochés, lignes non reconnues montrées, routine créée après confirmation. Date : ____ Version : ____
- Renvoi : **BL-017 (routine, PC)** se coche dans « Les deux appareils › Synchro ».

### Entraînement › Bibliothèque

- [ ] **BL-009 (PC)** — Bibliothèque › fiche d'un exercice avec photo réduite : lisible en thème clair et en thème sombre. Date : ____ Version : ____
- [ ] **BL-012 (PC)** — même fiche, en thème sombre : fond noir au lieu de la teinte de la carte ? « Oui » = défaut présent. Date : ____ Version : ____
- [ ] **BL-132 (PC, planche)** — ouvre `docs/maquettes/propositions/pictogrammes/planche.html` dans un navigateur : relis les 6 essais (Fente bulgare, Hip thrust à la barre, Tirage visage, Élévation latérale poulie, Squat gobelet, Relevé de jambes suspendu), puis les 8 de la routine (Enroulement du tronc, Extension triceps au-dessus de la tête, Fente bulgare, Hip thrust, Relevé de jambes suspendu, Rowing machine appui poitrine, Tirage visage, Élévation latérale poulie), en portant une attention particulière aux cas douteux (planche Copenhague, dips, dead bug, squat cosaque) → chaque pose correspond au mouvement. Les corrections vont dans `scripts/content/pictograms/specs.mjs`, puis `node scripts/content/build-pictograms.mjs`. Cas douteux corrigés : à lister dans `docs/MEDIA-03.md` ou la fiche du lot (à compléter après ta relecture). Date : ____ Version : ____

### Progrès

- [ ] **BL-016 (Strength Score, PC)** — Progrès › Strength Score : mêmes attendus que sur iPhone (score par groupe, « — » avec sa raison, jamais 0). Date : ____ Version : ____
- [ ] **CHANGELOG 0.29.0 (bilan, PC)** — Progrès › Bilan de la semaine : phrases sourcées, « pas assez de données » plutôt que 0, export en Markdown. Date : ____ Version : ____

### Nutrition

- Renvoi : **BL-017 (cible du jour, PC)** se coche dans « Les deux appareils › Synchro ».

### Plus

- [ ] **BL-019 (export, colonne unit)** — Plus › Export complet (CSV et JSON) : ouvre `csv/measurement.csv` dans Excel → la colonne `unit` est lisible (cm, pct, kg, g ; vide si inconnue). Date : ____ Version : ____
- [ ] **CHANGELOG 0.28.1 (clic droit)** — Plus › Journaux, puis une entrée du journal : clic droit, puis (autre essai) Maj+F10 → un menu contextuel apparaît ; double-clic sur une séance de l'historique l'ouvre. Date : ____ Version : ____
- [ ] **CHANGELOG 0.28.1 (barre latérale)** — replie la barre latérale puis déplie-la → la mise en page reste correcte. Date : ____ Version : ____
- [ ] **CHANGELOG 0.28.0 (thème clair, PC)** — Plus en thème clair : interrupteurs éteints visibles ; navigue au clavier (Tab) : un anneau de focus bleu bien visible. Date : ____ Version : ____
- [ ] **H-39 (capture d'appairage)** — Plus › Appareils et synchro : lance l'appairage ; pendant que le code est affiché, fais une capture (Impr. écran ou Outil Capture) → la fenêtre est noire ou vide dans la capture, et le code n'apparaît pas. Ne garde ni ne publie cette capture (elle contient le code si elle échoue). Date : ____ Version : ____

### Largeur et écrans

- [ ] **BL-015 (écrans à 1 210 px)** — parcours Aujourd'hui, Entraînement, Nutrition, Progrès et Plus à la largeur d'usage (environ 1 210 px) → aucun écran ne déborde, aucun texte n'est coupé. Date : ____ Version : ____
- [ ] **BL-015 (« Pris » en erreur)** — ce cas ne se provoque pas à la demande : si une erreur survient après « Pris » depuis une notification, note-la ; l'état doit rester visible sur Aujourd'hui. Date : ____ Version : ____

---

## Les deux appareils

Ces constats demandent les deux appareils : coche-les après avoir fait le geste sur chacun.

### Synchro

- [ ] **H-34 (rappel retiré)** — Nutrition › Compléments : active « Rappels sur cet iPhone » ; ajoute un complément dont la prise tombe bientôt ; coche la prise sur le PC avant l'heure ; rouvre l'iPhone après synchro → aucune notification à l'heure de la prise (la notification suivante de cette heure n'est plus planifiée). Note l'heure du test, pas une valeur personnelle. Date : ____ Version : ____
- [ ] **BL-020 (favoris)** — Nutrition › Rechercher un aliment, requête vide : tes favoris d'avant sont là sur chaque appareil ; un favori ajouté sur l'un apparaît sur l'autre après synchro ; retiré d'un côté et ajouté de l'autre, les deux gestes sont gardés. Date : ____ Version : ____
- [ ] **BL-021 (cardio saisi sur PC)** — saisis une séance cardio sur le PC (Entraînement › Cardio, sans GPS) ; après synchro, la séance apparaît sur l'iPhone, sans tracé, avec sa durée, sa distance et son ressenti. Date : ____ Version : ____
- [ ] **BL-015 (bandeau « appareil plus ancien »)** — provoque ce cas seulement si un appareil est resté en version précédente (sinon, note « non rencontré ») : le bandeau nomme le bon appareil à mettre à jour et ne propose rien d'autre. Date : ____ Version : ____
- [ ] **BL-017 (routine et cible)** — après la mise à jour (0.27.0 et suivantes) : Entraînement › Routines, ta routine : chaque jour porte son jour de la semaine (un import le fait si la mise à jour ne l'a pas fait) ; un jour de la semaine lance le jour prévu pour ce jour-là ; Nutrition › Stratégie : la cible du jour est la cible en vigueur, et une cible planifiée à date future n'est pas battue par une décision antérieure. Au lancement d'un cycle, la durée proposée reprend ton dernier réglage ; en cours de cycle, un changement de durée ne s'applique qu'après confirmation. Date : ____ Version : ____
- [ ] **BL-157 (clé de synchro après une mise à jour SideStore)** — avant une mise à jour SideStore N → N+1, note sur l'iPhone que la synchro fonctionne (Plus › Appareils et synchro : dernière synchro récente, une saisie faite sur le PC visible sur l'iPhone) ; après la mise à jour par « Mettre à jour » dans SideStore, vérifie que la synchro reprend sans redemander la clé ni l'appairage (une nouvelle saisie du PC arrive sur l'iPhone). Date : ____ Version : ____

### Documents (sans appareil, à lire)

- [ ] **H-11 (licence Ciqual, BL-156)** — lis la section « Licence — table Ciqual de l'Anses » de docs/licences.md et la page de l'entrepôt citée (DOI 10.57745/RDMHWY) : la licence indiquée est bien la Licence Ouverte Etalab 2.0 ; dans Nutrition › Rechercher un aliment, tape « pomme » : l'attribution Ciqual est écrite sous les résultats. Date : ____
- [ ] **H-9** — relis dans `docs/licences.md` la section « Médias d'exercices » : sources, licences et attributions. Puis, sur l'iPhone, vérifie que l'attribution s'affiche sous une image (légende). Date : ____ Version : ____
- [ ] **H-37 (normes du Strength Score)** — sans objet depuis D-675 (moteur maison, aucune norme FitnessVolt) ; caduque à la livraison de BL-174. Texte d'origine : lis la documentation de la source des normes (FitnessVolt, citée dans `docs/licences.md`) : elle dit ce que mesurent les charges publiées (1RM ou charge totale). À défaut, compare un de tes scores avec la page de la source pour le même 1RM. Date : ____ Version : ____
- [ ] **H-8 (contenu)** — relis la bibliothèque (150 exercices) au regard de tes routines et programmes : les exercices qui te manquent ou qui te gênent sont notés. Date : ____ Version : ____

---

## 0.29.1

Après la mise à jour des deux appareils le même jour (CHANGELOG 0.29.1) :

- [ ] **BL-109 (écartés communs)** — iPhone, Entraînement › séance › « Retirer, ne plus proposer » sur un exercice ; puis PC, générer une séance du même jour de routine → l'exercice n'est plus proposé ; « Remettre » sur le PC → il revient sur l'iPhone. Date : ____ Version : ____
- [ ] **BL-120 (gênes communes)** — PC, Plus › Profil › Blessures, déclarer une gêne fictive ; iPhone, même écran → elle y est ; la marquer « guérie » sur l'iPhone → guérie sur le PC. Date : ____ Version : ____
- [ ] **BL-119 (zoom 150 %)** — PC, Paramètres Windows › Affichage › Échelle 150 % ; rouvrir Spartiate → barre latérale à gauche (jamais la barre d'onglets du bas), aucune bande horizontale à faire défiler, fenêtre entière à l'écran. Date : ____ Version : ____
- [ ] **Migration 21** — premier lancement après la mise à jour, sur chaque appareil → Plus › Journaux : aucune erreur de migration ; une sauvegarde « Avant mise à jour » existe ; tes anciens exercices écartés et tes gênes sont toujours là. Date : ____ Version : ____

- [ ] **0.29.1 (Progrès › Entraînement)** — sous chaque muscle, la ligne « Semaine dernière : n, dans / sous / au-dessus de la plage cible » (plage de 10 à 20) correspond aux séries de la semaine passée. Date : ____ Version : ____
- [ ] **0.29.1 (carte Adhérence)** — la carte Adhérence affiche « Prescriptions respectées » (séries faites, charges tenues). Date : ____ Version : ____
- [ ] **0.29.1 (Progrès › Bilan, Recommandations)** — la section « Recommandations » apparaît avec trois sous-parties (Entraînement, Nutrition, Sommeil et récupération), chacune avec sa règle, ou « aucune recommandation (pas assez de données) ». Date : ____ Version : ____

---

## 0.29.2

Après la mise à jour des deux appareils le même jour (CHANGELOG 0.29.2) :

- [ ] **C-103 (champ heure, D-670)** — iPhone, Journal › Rechercher › choisir un aliment : le champ « Heure » s'affiche en 24 h (jamais AM / PM). Si tu vois AM / PM, signale-le : deux champs H et M en 24 h le remplaceront (D-670). Date : ____ Version : ____
- [ ] **Migration 22** — premier lancement après la mise à jour, sur chaque appareil → Plus › Journaux : aucune erreur de migration ; une sauvegarde « Avant mise à jour » existe ; ton profil de matériel « Salle complète » est toujours le profil actif. Date : ____ Version : ____
- [ ] **C-105 (silhouette, D-671)** — iPhone, Progrès › Corps : toucher le cou, les épaules et la poitrine de la silhouette sélectionne bien la zone touchée, sans en prendre une voisine. Date : ____ Version : ____

## 0.29.3

Après la mise à jour des deux appareils le même jour (CHANGELOG 0.29.3) :

- [ ] **Migration 23** — premier lancement après la mise à jour, sur chaque appareil → Plus › Journaux : aucune erreur de migration ; une sauvegarde « Avant mise à jour » existe ; tes séances et tes profils de progression sont intacts. Date : ____ Version : ____
- [ ] **0.29.3 (séries ajoutées)** — pendant une séance, ajoute une série, termine, puis Progrès › Entraînement › Adhérence : la ligne « Séries ajoutées en séance : 1 » apparaît, et la série n'abaisse pas les prescriptions respectées ; même chiffre sur l'autre appareil après synchro. Date : ____ Version : ____
- [ ] **0.29.3 (planche)** — Entraînement › Bibliothèque › Planche : la photo s'affiche avec son auteur, sa licence et la mention de modification. Date : ____ Version : ____

## 0.29.4

Après la mise à jour des deux appareils le même jour (CHANGELOG 0.29.4) :

- [ ] **§ 13.3 b (« +30 s » de la notification)** — iPhone, pendant une séance, valide une série, verrouille l'iPhone et attends la notification de fin de repos ; appuie longuement dessus puis sur « +30 s » : l'app s'ouvre (après Face ID) et la séance affiche un repos d'environ 30 s, une nouvelle notification sonne à la fin. Date : ____ Version : ____
- [ ] **BL-108 (« Passer » de la notification)** — même geste avec « Passer » : l'app s'ouvre, aucun repos n'est en cours et la Live Activity a quitté l'écran verrouillé et la Dynamic Island. Date : ____ Version : ____
- [ ] **C-156 (Live Activity, deux départs rapprochés)** — iPhone, valide deux séries coup sur coup (moins d'une seconde d'écart) : une seule Live Activity dans la Dynamic Island, avec le libellé de la dernière série. Date : ____ Version : ____
- [ ] **C-159 (écran de confidentialité, H-32)** — iPhone, Progrès › Corps (photos ouvertes), balaie depuis le bas et garde le doigt pour ouvrir le sélecteur d'apps sans quitter l'app : l'aperçu de Spartiate est uni, sans photo. Date : ____ Version : ____
- [ ] **C-119 (Licences)** — iPhone, Plus › APP › Licences : la liste des polices, icônes et bibliothèques s'affiche (Cinzel, Lucide…), le retour ramène à Plus ; même chose sur le PC (Plus › Licences, panneau de droite). Date : ____ Version : ____
- [ ] **§ 18.3 a (procédure SideStore)** — iPhone, quand la signature expire dans moins de 24 h, « Voir » du bandeau « Spartiate expire dans … » ouvre Plus, et le bouton « Voir la procédure SideStore » de la ligne « Expire le … » ouvre « Actualiser avec SideStore » ; les libellés cités (« Mes apps », « Actualiser ») correspondent à ceux de ton SideStore. Date : ____ Version : ____
- [ ] **C-074 (minuit)** — PC, laisse Aujourd'hui ouvert au passage de minuit : la date de la barre du haut et le contenu passent au nouveau jour sans rien toucher. Date : ____ Version : ____
- [ ] **BL-002, BL-144 (CSP stricte)** — PC puis iPhone, ouvre Aujourd'hui, Nutrition (barres de macros), une séance (barre de repos), Progrès (graphiques), Plus › Appareils et synchro (QR code d'appairage sur le PC) et Entraînement › Bibliothèque (pictogrammes d'exercices) : tout s'affiche comme avant, aucun élément sans mise en forme ni barre vide. Date : ____ Version : ____
- [ ] **C-139 (Quitter)** — PC, clic droit sur l'icône de la zone de notification › Quitter, deux fois de suite rapidement : l'app se ferme proprement une seule fois, sans perte de la dernière saisie. Date : ____ Version : ____

## 0.29.5

Après la mise à jour des deux appareils le même jour (CHANGELOG 0.29.5) :

- [ ] **H-43, C-155 (synchro de l'iPhone)** — iPhone, Plus › Appareils et synchro, lance une synchro : elle se termine sans erreur ; Plus › APP › Journaux ne montre aucune erreur `io` répétée sur l'écriture de l'état. Date : ____ Version : ____
- [ ] **C-153 (accès au dossier)** — iPhone, après plusieurs synchros dans la journée, la synchro marche toujours (aucune erreur d'accès au dossier dans Plus › APP › Journaux). Date : ____ Version : ____
- [ ] **H-42, C-154 (copie de conflit)** — iPhone, après une semaine d'usage, Plus › APP › Journaux ne signale plus de copie de conflit « state 2.spx » nouvelle (une copie ancienne peut rester signalée une fois). Date : ____ Version : ____
- [ ] **C-076 (unités)** — PC puis iPhone, Aujourd'hui, une séance et Progrès : les durées (« min », « h »), les heures en 24 h et les nombres à virgule s'affichent comme avant. Date : ____ Version : ____

## 0.29.6

Après la mise à jour des deux appareils le même jour (CHANGELOG 0.29.6) :

- [ ] **C-085 (textes typés)** — PC puis iPhone, ouvre une séance en circuit, Progrès (dont la carte « Récupération : ce qui change ta Recovery »), Nutrition › Journal › Repas rapides, Plus › Export et import et « Tester le minuteur (60 s) » (PC : Plus › Journaux › Outils de test ; iPhone : Plus › APP › Journaux › Outils de test) : chaque texte s'affiche en entier, sans accolades ni nom technique à la place d'un mot, avec les nombres et les pluriels corrects. Date : ____ Version : ____

## 0.29.7

Après la mise à jour des deux appareils le même jour (CHANGELOG 0.29.7) :

- [ ] **C-085 (textes typés, suite)** — PC puis iPhone, ouvre Aujourd'hui, Entraînement › Proposer une séance (« Séance proposée », puis « Commencer cette séance »), Nutrition › Recettes, Progrès, Plus et Plus › Appareils et synchro : chaque texte s'affiche en entier, sans accolades ni nom technique à la place d'un mot, avec les nombres et les pluriels corrects. Date : ____ Version : ____

## 0.29.9

Après la mise à jour des deux appareils le même jour (CHANGELOG 0.29.9) :

- [ ] **BL-172 (raccourci récupération)** — voir la section « Décisions du 26/11 » ci-dessous : modifie le raccourci, puis Plus › Apple Santé › Récupération depuis Raccourcis › Importer maintenant : les quatre fichiers sont lus sans erreur. Date : ____ Version : ____
- [ ] **BL-171 (décision et décharge)** — iPhone ou PC, sur un exercice dont tu as décidé la charge depuis la dernière séance : pendant une semaine de décharge, la charge proposée est réduite (et non reprise telle quelle), avec la note « Référence : ta dernière décision, réduite comme une séance de ton historique. », et le bouton de décharge reste disponible. Date : ____ Version : ____
- [ ] **BL-176 (série corrigée)** — corrige la charge d'une série d'une séance terminée, puis Entraînement › Journal › la séance : la série affiche « corrigée : ancienne → nouvelle valeur ». Date : ____ Version : ____
- [ ] **BL-168 (Journaux)** — iPhone, Plus › APP › Journaux ; PC, Plus › Journaux : l'écran s'intitule « Journaux », l'export s'appelle `spartiate-journaux-…`, et aucun « Logs » n'apparaît, y compris dans Plus › Apple Santé. Date : ____ Version : ____
- [ ] **BL-173 (Stratégie)** — Nutrition › Stratégie : la ligne « Objectif du profil : … » montre l'objectif de ton profil ; « Modifier dans Plus › Profil et poids » ouvre l'écran « Profil et poids » ; le rythme se règle toujours ici. Date : ____ Version : ____

## Décisions du 26/11 (D-657 à D-678)

- [ ] **D-664, BL-172 (raccourci Santé)** — après la version qui livre BL-172 : modifie le raccourci « Spartiate — récupération » pour qu'il écrive toujours un saut de ligne final (étape 3 bis de la partie B.1 de docs/guide-raccourcis-sante.md : action Texte après Combiner le texte, terminée par un retour à la ligne, dans chacun des quatre blocs), lance-le, puis sur l'iPhone, Plus › Apple Santé › Récupération depuis Raccourcis › Importer maintenant : les quatre fichiers sont lus sans erreur. Tant que le raccourci n'est pas modifié, ces fichiers sont refusés ; `poids.csv` n'est pas concerné (D-680). Date : ____ Version : ____

## CSP stricte (D-650)

Ali garde la CSP stricte (Q-35, 26/11). À chaque mise à jour, ouvre ces écrans sur les deux appareils ; un élément sans mise en forme, une barre vide, un graphique ou un pictogramme absent est un défaut d'affichage à signaler (BL-002, BL-144).

- [ ] **PC** — Aujourd'hui ; Entraînement › Bibliothèque (pictogrammes d'exercices) ; une séance (barre de repos) ; Aujourd'hui, colonne de droite (barres de macros) ; Nutrition › Journal, Nutrition › Tableau de bord (graphiques) et Nutrition › Recettes ; Progrès (graphiques) et Progrès › Corps ; Plus › Appareils et synchro (QR code d'appairage) ; Plus › Licences ; Plus › Journaux ; Ctrl+K (palette). Date : ____ Version : ____
- [ ] **iPhone** — Aujourd'hui ; Entraînement › Bibliothèque ; une séance (barre de repos, puis la Live Activity) ; Nutrition › Journal et Nutrition › Recettes ; Progrès (graphiques) et Progrès › Corps ; Plus › Appareils et synchro ; Plus › APP › Licences ; Plus › APP › Journaux. Date : ____ Version : ____

## 0.30.0 (Strength Score maison)

Seuils validés (Q-42, D-744 : tractions et dips en simple proportion) ; après la mise à jour des deux appareils le même jour (version qui livre BL-174 ; D-740 à D-743, docs/STR-0300.md). Libellés nouveaux : « inconnu », « Détail par mouvement », « Méthode », « Méthode maison, version 1. », les niveaux Débutant, Novice, Intermédiaire, Avancé, Élite. Aucune valeur réelle notée ici.

- [ ] **BL-174 (carte Force)** — iPhone puis PC, Progrès › Force (ou la carte Strength Score de Progrès avant les onglets) : un score global avec son niveau et « N groupes sur 8 », les 8 groupes avec un score et « niveau · mouvement », ou « inconnu » et sa raison, jamais 0 ; plus aucun Fer, Bronze, Argent ni Or ; plus aucune mention de source ni de licence en bas de la carte. Date : ____ Version : ____
- [ ] **BL-174 (détail et contexte)** — même carte : la ligne de contexte dit ton poids, ton sexe et « catégorie : tous poids, ramenés à 80 kg » ; « Détail par mouvement » liste chaque mouvement fait avec e1RM, force relative, score et niveau ; la méthode se lit en quatre phrases. Date : ____ Version : ____
- [ ] **BL-174 (tractions et dips, D-744)** — même carte, section « Méthode » : la deuxième phrase dit « tractions et dips, en simple proportion : e1RM × 80 / poids de corps ». Date : ____ Version : ____
- [ ] **BL-174 (décharge)** — pendant une semaine de décharge, après une séance de décharge d'un mouvement de référence : la carte dit « Figé pendant la décharge, depuis le … » et le score ne bouge pas ; après la première séance ordinaire, la phrase disparaît. Date : ____ Version : ____

## 0.30.1 (Progrès en onglets et Mensurations)

Après la mise à jour des deux appareils le même jour (version qui livre BL-177 à BL-180 ; D-700 à D-719, docs/PROGRES-0301.md). Libellés nouveaux, à l'écran après cette version : les onglets « Récup », « Séances », « Bilan », « Force », « Corps », « Activité » et, dans Corps, les sous-onglets « Mesures », « Santé », « VISBODY », « Photos » ; les autres libellés nouveaux sont marqués « (nouveau libellé) ».

### iPhone

- [ ] **BL-177 (onglets)** — Progrès : les 6 onglets s'affichent dans l'ordre Récup, Séances, Bilan, Force, Corps, Activité ; chaque bloc d'avant se retrouve (Récup : Tendances sur 30 jours, ce qui change ta Recovery ; Séances : Constance, Adhérence, Volume par muscle ; Bilan : Bilan de la semaine ; Force : Strength Score ; Corps › Santé : Importé de Santé ; Corps › VISBODY : Bilans VISBODY ; Corps › Photos : Photos de progression ; Activité : Cardio, Objectifs, Pas par semaine, Cardio en zone 2, Notes du matin). Date : ____ Version : ____
- [ ] **BL-177 (onglet retenu)** — Progrès › Corps › Photos, puis Aujourd'hui, puis Progrès → Corps › Photos est rouvert ; touche encore Progrès → Récup s'affiche. Date : ____ Version : ____
- [ ] **D-703, BL-179 (« cm »)** — Progrès › Corps › Mesures, champ « Mesure (cm) » : « cm » tient sur une ligne à côté du champ, jamais coupé en « c » / « m ». Date : ____ Version : ____
- [ ] **BL-179 (silhouette)** — Progrès › Corps › Mesures : touche un point de la silhouette → la pastille de la même zone est choisie, et l'inverse ; les points sont verts, orange ou gris, et la légende sous la silhouette (nouveau libellé) dit ce que veut dire chaque couleur. Date : ____ Version : ____
- [ ] **BL-179 (courbe, ratios, symétrie)** — Progrès › Corps › Mesures, zone Tour de taille : choisis 4 sem., 3 mois, 6 mois puis Tout → la courbe change ; s'il existe un tour de taille importé de Santé, il est en pointillé ; sous la courbe, le rythme par mois et l'évolution du poids (nouveaux libellés) ; les 4 ratios et la symétrie bras, cuisses, mollets (nouveaux libellés) s'affichent, « inconnu » quand une mesure manque, jamais 0. Date : ____ Version : ____
- [ ] **BL-181, D-745 (repères des ratios)** — Progrès › Corps › Mesures, ratios : taille / hauteur avec sa bande et « non valable si IMC ≥ 35 » ; taille / hanches avec son seuil (0,90 homme, 0,85 femme) et « populations européennes » ; épaules / taille sans repère ; poitrine / taille avec 1,30 à 1,35 (homme) et « esthétique, sans valeur santé ». Date : ____ Version : ____
- [ ] **BL-179 (saisie guidée)** — Progrès › Corps › Mesures, saisie guidée (nouveau libellé) : les 11 zones défilent avec Passer et Suivant, un conseil de placement et la dernière valeur ; à la fin, les relevés montrent toutes les valeurs à la même date ; la saisie zone par zone fonctionne toujours. Aucune valeur réelle notée ici. Date : ____ Version : ____
- [ ] **BL-180 (rythme et rappel)** — Progrès › Corps › Mesures : « dernière séance de mesures il y a N jours » et « prochaine conseillée dans N jours » s'affichent ; le rythme se règle ; le matin du jour prévu, une notification de rappel arrive vers 09:00, sans zone ni valeur sur l'écran verrouillé ; l'interrupteur du rappel dans Corps la coupe. Date : ____ Version : ____

### PC

- [ ] **BL-177 (onglets au clavier)** — Ctrl+4 : les 6 onglets s'affichent dans le même ordre ; Tab jusqu'aux onglets, puis flèches gauche et droite, Début et Fin changent d'onglet ; chaque bloc d'avant se retrouve, comme sur l'iPhone ; sous-onglets de Corps au clavier aussi. Date : ____ Version : ____
- [ ] **BL-177 (onglet retenu)** — Progrès › Activité, puis Nutrition, puis Progrès → Activité est rouvert ; Ctrl+4 encore → Récup s'affiche. Date : ____ Version : ____
- [ ] **BL-179 (liste des zones)** — Progrès › Corps › Mesures : la liste « Zones · dernière · 4 sem. » est toujours là, ↑ ↓ changent de zone, chaque ligne porte une marque de tendance avec un mot ; courbe avec période, ratios, symétrie et saisie guidée comme sur l'iPhone ; la grille de 1, 2 ou 3 colonnes suit la largeur. Date : ____ Version : ____
- [ ] **BL-180 (rythme sur PC)** — Progrès › Corps › Mesures : le rythme se règle et les deux phrases « dernière séance… » et « prochaine conseillée… » s'affichent ; le PC dit que le rappel est émis sur l'iPhone (nouveau libellé) et n'envoie aucune notification. Date : ____ Version : ____

## 0.30.7 (séance, nutrition, moteur)

Après la mise à jour des deux appareils le même jour (version qui livre SEANCE-0307, NUTRI-0307 et MOTEUR-0307 ; D-880 à D-887, D-890 à D-894, D-900 à D-902). Aucune valeur réelle n'est à écrire ici.

### iPhone

- [ ] **BL-112 (distance en séance)** — Entraînement › une séance avec « Marche du fermier » : la série montre « Distance (m) » (pas « Répétitions ») et la cible « Cible : 20 m » ; saisis 24 kg et 20 m, valide (une interaction) → « 24 kg · 20 m » ; ferme l'app de force puis rouvre → la série est toujours validée ; à la séance suivante, la proposition est dite en mètres (« 24 kg × 20 m · … » ou « +2 kg et retour au bas de la plage »). Date : ____ Version : ____
- [ ] **BL-112 (séries de port d'avant la mise à jour)** — ouvre un exercice de port (marche du fermier) en séance : vérifie que la distance proposée a du sens ; si elle part d'une ancienne valeur de répétitions (1, 8…), corrige-la en séance (ta saisie devient la référence). Date : ____ Version : ____
- [ ] **C-074 (jour relu à minuit, Entraînement)** — un soir avec un cycle en cours, Entraînement ouvert avant minuit ; verrouille l'iPhone, rouvre l'app après minuit : la carte Séance et la section Cycle montrent le nouveau jour (séance du jour, semaine du cycle si elle change) sans quitter l'écran. Même essai sur Nutrition › Journal : la date du jour suit. Date : ____ Version : ____
- [ ] **C-067 (suivi GPS gardé)** — Entraînement › Cardio, « Démarrer le suivi GPS », marche une minute, puis ferme l'app de force (balayage vers le haut) et rouvre-la : le suivi est retrouvé (distance, « Suivi interrompu… ») ; « Reprendre le suivi » continue, « Arrêter et reporter » remplit le formulaire ; après « Enregistrer », rouvrir l'app ne propose plus rien. Date : ____ Version : ____
- [ ] **C-105, D-891 (photo de progression sans annulation)** — Progrès › Corps › Photos : touche « Ajouter une photo », puis annule dans le sélecteur de l'iPhone sans choisir. Le bouton « Ajouter une photo » doit rester actif (jamais bloqué sur « Ajout… ») ; touche-le à nouveau : le sélecteur se rouvre. Note OK ou KO et si l'annulation a laissé le bouton actif. Date : ____ Version : ____

### PC

- [ ] **§ 11 (réglages du moteur)** — Entraînement › Bibliothèque › Développé couché › « Réglages du moteur » : mets « Hausse maximale par séance » à 5, enregistre → « Réglages enregistrés » ; après synchro, la même fiche sur l'iPhone montre 5 ; « Revenir aux valeurs par défaut » vide le champ. Date : ____ Version : ____
- [ ] **C-074 (jour relu, Entraînement)** — Entraînement laissé ouvert passé minuit (ou PC sorti de veille le lendemain) : la carte Séance et la section Cycle montrent le nouveau jour sans rouvrir l'écran. Date : ____ Version : ____
- [ ] **C-068, D-890 (focus du journal des facteurs)** — Aujourd'hui, carte « Hier » du journal des facteurs : au clavier, Tab jusqu'à « Alcool », Espace coche la case ; le focus reste sur la case (l'anneau de focus ne disparaît pas) ; Tab passe à la case suivante, Espace la coche aussi, sans repartir du début. Date : ____ Version : ____

## 0.30.6 (coquille, Windows)

Après la mise à jour des deux appareils (version qui livre SHELL-0306 et WIN-0306 ; D-851 à D-862, D-871 à D-875).

### iPhone

- [ ] **C-120 (annonce de « Annuler »)** — réglages › Accessibilité › VoiceOver activé. Dans l'app, reporte ou duplique une routine (ou toute action qui affiche « Annuler » en bas) : VoiceOver lit seulement le message (« … reportée »), sans lire « Annuler » dans la même phrase ; le bouton « Annuler » reste atteignable en glissant. Date : ____ Version : ____
- [ ] **C-131 (heures en 24 h)** — dans Nutrition › ajout rapide (champ heure) et Entraînement › Cardio (champ heure) : l'heure se choisit en 24 h (13:30, pas 1:30 PM). Si l'iPhone est réglé en 12 h (Réglages › Général › Date et heure › Format 24 h désactivé), note ce que tu vois. Date : ____ Version : ____
- [ ] **D-809 (vocabulaire)** — Progrès › Force : le groupe s'appelle « Ischio-jambiers », comme dans Entraînement. Date : ____ Version : ____

### PC

À faire sur le PC avec la version qui livre WIN-0306 (D-871 à D-875). Aucune réinstallation, aucun installeur, aucune restauration : ces gestes ne modifient pas tes données.

- [ ] **C-131 (heures en 24 h)** — mêmes champs heure : 24 h, sans AM / PM. Date : ____ Version : ____
- [ ] **C-146 (fermeture de session Windows)** — PC. Pas à pas : (1) ouvre Spartiate sur Aujourd'hui, sans rien saisir ; (2) Démarrer › ton profil › **Se déconnecter** (une déconnexion suffit ; pas besoin d'éteindre le PC) ; (3) reconnecte-toi, puis rouvre Spartiate ; (4) Plus › Journaux : cherche l'entrée « session-end-flushed » sous « window » (écritures en cours vidées avant la sortie ; écrite à la requête de fermeture, avant l'arrêt) ; « session-end-timeout » veut dire que l'interface n'a pas répondu en 3 s. Attendu : l'app se rouvre normalement, sans message de récupération, et l'une des deux entrées est présente. Si aucune des deux : note-le (« crochet non appelé »). Date : ____ Version : ____
- [ ] **C-145 (lecteur réseau)** — PC. Seulement si tu as un lecteur réseau relié à une lettre (par exemple Z:) : Plus › Export et import › Exporter, choisis ce lecteur dans « Enregistrer sous ». Attendu (D-872 : l'export vers un lecteur réseau relié à une lettre est désormais refusé) : l'export est refusé avec « L’archive n’a pas pu être enregistrée. Rien n’a été modifié. » et aucun fichier n'apparaît sur le lecteur ; sur un disque du PC il réussit. Sans lecteur réseau : marque « non rencontré ». Date : ____ Version : ____
- [ ] **C-145 (nom très long)** — PC. Plus › Export et import › Exporter ; dans « Enregistrer sous », efface le nom proposé et colle un nom d'environ 250 caractères (une suite de « a » suivie de « .zip ») dans un dossier de ton PC. Attendu : soit le fichier est enregistré, soit la boîte système refuse le nom elle-même ; l'app ne montre jamais de fichier caché « .ct-partial » restant dans le dossier. Date : ____ Version : ____

## 0.30.5 (essai de restauration H-18, PC)

À faire une fois, sur le PC, avec la version qui livre H18-0305 (D-832 à D-835). Le but : prouver que l'app lit sans erreur une base de test fabriquée par les tests (H-18). Le fichier de test ne contient **aucune donnée à toi** : une routine « Essai H-18 » et un poids de 77,7 kg inventés. Tes vraies données ne sont jamais effacées : l'app en garde une copie « Avant restauration » avant de restaurer, et tu les retrouves à la fin.

**Règles de sécurité, à lire d'abord.**
- Ne touche à rien d'autre dans l'app pendant l'essai : aucune saisie, aucune séance, aucun poids.
- Quand une fenêtre de synchronisation te demande quoi faire de la synchro, ne choisis **que** « Plus tard » pendant l'essai. Ne choisis jamais « Appliquer cette version sur tous mes appareils » : ce serait envoyer la base de test sur l'iPhone.
- Ne touche pas à « Sauvegarder maintenant » pendant l'essai (il remplacerait la sauvegarde du jour par la base de test).
- Tu peux continuer à utiliser l'iPhone : il ne recevra rien du PC pendant l'essai.
- Ne lance aucun installeur et ne supprime pas l'app.

**Pourquoi la synchro ne peut pas envoyer la base de test.** Dès que la restauration est faite, l'app pose un marqueur local « restauration » : tant qu'il existe, elle ne lit ni n'envoie rien dans iCloud Drive (état « choix de synchro à faire »). Le fichier de test n'a de plus aucune écriture en attente d'envoi. Le marqueur ne disparaît que quand tu choisis une option dans la fenêtre de synchro : tant que tu choisis « Plus tard », rien ne part.

- [ ] **H-18 (restauration de la sauvegarde de test)** — PC. Pas à pas :
  1. **Sauvegarde d'abord.** Réglages › Sauvegarde automatique › « Sauvegarder maintenant » : le message « Sauvegarde du jour mise à jour » s'affiche. Puis « Restaurer » › « Afficher dans le dossier » : le dossier des sauvegardes s'ouvre dans l'Explorateur. Copie le fichier le plus récent dont le nom commence par `spartiate-daily-` à un endroit de ton choix (par exemple Documents) : c'est ta copie de secours. Ferme la feuille de restauration.
  2. **Récupère le fichier de test.** Dans ton dossier du projet (`C:\Dev\spartiate`, après la mise à jour du dépôt), prends `tests\fixtures\backup\h18\spartiate-daily-20260101.db` (1,5 Mo). Si tu n'as pas le dépôt à jour, télécharge-le directement (valable une fois cette version publiée) : https://github.com/doncivo/spartiate/raw/main/tests/fixtures/backup/h18/spartiate-daily-20260101.db. Copie-le dans le dossier des sauvegardes ouvert à l'étape 1, sans rien remplacer (aucun de tes fichiers n'a ce nom).
  3. **Mets-le à la date du jour** (sinon l'app peut le trouver trop ancien) : dans PowerShell, `(Get-Item "$env:APPDATA\fr.spartiate.app\backups\spartiate-daily-20260101.db").LastWriteTime = Get-Date` (cette ligne ne change que ce fichier de test).
  4. **Restaure.** Réglages › Sauvegarde automatique › « Restaurer » : dans la liste, repère la version la plus récente, d'environ 1,5 Mo, avec « Appareil inconnu » ; touche-la, puis « Restaurer » dans la confirmation. L'app redémarre toute seule. Attention : l'app ne garde que les trois copies « Avant restauration » les plus récentes ; ne refais donc pas l'essai plusieurs fois de suite sans avoir fait l'étape 7.
  5. **Regarde.** Entraînement › Routines : une seule routine, « Essai H-18 ». Progrès › Corps : le poids le plus récent est **77,7 kg**. Si une fenêtre de synchronisation s'ouvre : « Plus tard ». Si tu vois « La restauration est faite, mais la synchronisation n'a pas pu être suspendue », ne regarde rien d'autre : passe tout de suite à l'étape 7.
  6. **Note le résultat** ci-dessous (OK si tu vois les deux valeurs et aucune erreur ; KO sinon, avec ce que tu vois). Ne touche à rien d'autre.
  7. **Reviens à tes vraies données.** Réglages › Sauvegarde automatique › « Restaurer » : choisis la version « Avant restauration » la plus récente (celle qui vient d'être créée, de la taille de ta base habituelle), « Restaurer » ; l'app redémarre. Tes routines et les pesées habituelles sont revenues ; « Essai H-18 » n'existe plus. Dans la fenêtre de synchronisation qui s'ouvre, choisis **« Garder les données synchronisées »** (la base qui revient est exactement celle d'avant l'essai) ; si « Garder les données synchronisées » n'est pas proposé, choisis « Plus tard », ne fais rien d'autre et préviens-moi ; au moindre doute, même chose.
  8. **Vérifie l'iPhone.** Sur l'iPhone, Entraînement › Routines : pas de « Essai H-18 » ; Progrès › Corps : pas de 77,7 kg. Lance une synchro sur le PC puis sur l'iPhone : toujours rien d'essai. Si tu vois la routine ou le poids d'essai quelque part, arrête, ne synchronise plus et écris KO.
  9. **Range.** Supprime `spartiate-daily-20260101.db` du dossier des sauvegardes (ou laisse-le : la rotation quotidienne le supprimera). Ta copie de secours de l'étape 1 peut être effacée quand tout est confirmé.
  Date : ____ Version : ____

## 0.30.3 (import PDF, gestes iPhone)

Après la mise à jour des deux appareils le même jour (version qui livre BL-126 et BL-169 ; D-786 à D-801).

### iPhone

- [ ] **BL-126, H-45 (import PDF)** — Entraînement › Routines › Importer un programme › « Lire un PDF » : un programme en PDF texte donne l'aperçu habituel ; un PDF scanné est refusé avec la consigne de faire une capture ; aucune demande réseau. Date : ____ Version : ____
- [ ] **BL-169 (gestes de la séance)** — pendant une séance : glisse une série à faire vers la gauche → elle disparaît et « Annuler » la remet à sa place ; un défilement vertical ne supprime rien ; appui long sur le titre d'un exercice → il se soulève (vibration), glisse-le plus haut puis relâche → l'ordre est gardé après la fin de la séance. Date : ____ Version : ____

### PC

- [ ] **BL-126, H-45 (import PDF)** — même essai sur le PC : un PDF texte donne l'aperçu ; l'écran ne se fige pas plus de quelques secondes. Date : ____ Version : ____
- [ ] **BL-169 (clavier)** — pendant une séance sur le PC : Tab jusqu'à un exercice, « Monter » ou « Descendre » apparaît au focus et déplace l'exercice (le groupe entier pour un circuit) ; au premier exercice, « Monter » est inactif. Date : ____ Version : ____

## 0.30.2 (défauts, liens directs des notifications, données et synchro)

Après la mise à jour des deux appareils le même jour (version qui livre BL-182 à BL-184 ; D-765 à D-773).

### iPhone

- [ ] **BL-184, H-44 (appui sur une notification)** — app fermée : le matin du rappel des mesures, touche la notification → Progrès › Corps › Mesures s'ouvre ; app en arrière-plan : touche la notification de fin de repos pendant une séance → l'écran de la séance s'ouvre ; touche un rappel de complément → Nutrition › Compléments. Date : ____ Version : ____
- [ ] **BL-110 (pause de séance)** — pendant une séance, touche Pause : « En pause » s'affiche, le repos en cours s'arrête, la saisie est suspendue ; après 2 minutes, Reprendre : le chrono reprend sans compter la pause ; à la fin, le résumé et l'Historique donnent la durée hors pause et « (… de pause retirée) » ; sur le PC, la séance reçue montre la même durée. Date : ____ Version : ____

- [ ] **BL-175 (poids du gilet)** — Entraînement › Matériel, ton profil : coche le gilet lesté, saisis son poids (par exemple 10) et enregistre ; une séance générée propose ce poids comme lest sur un exercice au poids du corps arrivé en haut de sa plage ; sur le PC, le profil reçu montre le même poids. Date : ____ Version : ____
- [ ] **BL-039 (lecture partielle)** — Plus › Appareils et synchro : si « lecture partielle » apparaît à côté de l'heure, Détails montre l'avertissement ; après le cycle suivant (ouvre l'app sur l'autre appareil), la mention disparaît. Si elle n'apparaît jamais : « non rencontré ». Date : ____ Version : ____

### PC

- [ ] **BL-183 (rythme des mesures)** — Progrès › Corps › Mesures : choisis « Toutes les 4 semaines », quitte l'app, rouvre-la et touche aussitôt la zone du rythme : le réglage reste « Toutes les 4 semaines ». Date : ____ Version : ____

## SideStore (renouvellement du 27/11)

### iPhone

- [ ] **BL-185 (date de la signature)** — Plus › À propos et diagnostic : relève la date et l'heure « Expire le … » de la signature SideStore renouvelée le 27/11. Date d'expiration lue : ____ Version : ____

## 0.31.1 (données)

Après la mise à jour de l'iPhone avec la version qui livre DATA-0311 (D-913, D-914). Aucune valeur réelle n'est à écrire ici ; l'essai se fait avec un suivi GPS de test de quelques minutes.

### iPhone

- [ ] **C-067 / H-38 (le brouillon GPS ne part pas dans la sauvegarde iCloud)** — Le brouillon du suivi GPS est gardé dans un dossier de l'app (Library/WebKit) que cette version exclut de la sauvegarde iCloud, comme la base. Essai le plus simple : (1) Réglages › [ton nom] › iCloud › Gérer le stockage › Sauvegardes › cet iPhone › Spartiate : note la taille affichée (ou « absent »). (2) Dans Spartiate, Entraînement › Cardio › « Démarrer le suivi GPS », marche cinq minutes puis ferme l'app de force (balayage vers le haut) ; rouvre-la : le suivi est retrouvé (cela prouve que le brouillon existe). (3) Termine par « Abandonner » et confirme. Le lendemain (la sauvegarde iCloud passe la nuit, iPhone branché et sur Wi-Fi), reprends l'étape 1 : la taille de Spartiate reste de quelques Ko, elle n'a pas grossi, et elle ne contient pas le brouillon. Si Spartiate occupe plus de quelques Mo, note la taille ici sans rien supprimer. Plus › À propos et diagnostic ne doit afficher aucune ligne rouge « sauvegarde iCloud ». Date : ____ Version : ____
- [ ] **H-46 (import d'une grosse archive)** — Essai sur une archive de TEST synthétique, jamais tes données réelles : l'agent de test te remet un fichier `spartiate-export-complet-….zip` de plus de 24 Mio (environ 30 Mio, valeurs inventées ; sans ce fichier, note « non rencontré »). Copie-le sur l'iPhone (app Fichiers), puis dans Spartiate : Plus › Export et import › Importer, choisis le fichier : l'aperçu doit s'afficher en moins d'une minute, sans fermeture de l'app ; « Fusionner » se termine ensuite et le nombre de lignes correspond à l'aperçu. Si l'app se ferme ou se fige, note à quel moment. Fais l'essai sur une installation de laboratoire ou une sauvegarde que tu peux perdre. Date : ____ Version : ____

## 0.31.2 (distance corrigée)

Après la mise à jour du PC et de l'iPhone avec la version qui livre MOTEUR-0311 (Q-56 A, D-989, D-996 à D-998). Ta base passe au schéma 27. Essai sur une séance close d'un exercice de port (marche du fermier) ; si tu n'en as pas, fais-en une courte de test (une série), puis corrige-la.

### iPhone

- [ ] **BL-112 (distance d'une séance close corrigée)** — Entraînement › Historique › ouvre la séance de port › sur la série « 24 kg · 20 m », touche « Corriger » : le champ s'appelle « Distance (m) » (pas « Répétitions ») et montre « 20 » ; écris « 1200 » puis « Enregistrer la correction » → la série montre « 24 kg · 1200 m » et « corrigée : 20 → 1200 m ». Rouvre « Corriger » : le champ relit « 1200 » (sans espace) ; écris « 22,5 » et enregistre → « 24 kg · 22,5 m ». Date : ____ Version : ____

### PC

- [ ] **BL-112 (distance corrigée reçue)** — après une synchro, Entraînement › Historique › la même séance : la série montre la distance corrigée sur l'iPhone (« 24 kg · 22,5 m », « corrigée : … ») ; corrige-la ici au clavier (Entrée enregistre), synchronise, et vérifie sur l'iPhone que la nouvelle valeur arrive. À la séance suivante de cet exercice, la proposition part de la distance corrigée. Date : ____ Version : ____

## 0.32.2 (refonte de quatre écrans et séance compacte, sans Plus)

Constats du PC faits le 10/12 (docs/CONSTATS-0322.md, D-1059 à D-1062) ; correctifs 1 à 6 livrés avec la 0.32.3.

### PC

- [x] **CHANGELOG 0.32.2 (Aujourd'hui)** — Aujourd'hui refait ; « Semaine, records et état » ouvre records, « Cette semaine » et État. OK 2026-12-10, 0.32.2.
- [x] **CHANGELOG 0.32.2 (Progrès)** — Progrès s'ouvre sur Séances ; Force, Corps et Récup accessibles. OK 2026-12-10, 0.32.2.
- [x] **CHANGELOG 0.32.2 (Nutrition)** — Journal, Bilan et Plan. OK 2026-12-10, 0.32.2 (six défauts d'affichage relevés : BL-231 à BL-236).
- [x] **CHANGELOG 0.32.2 (Entraînement)** — Programme, Journal, Cardio et Bibliothèque. OK 2026-12-10, 0.32.2.
- [ ] **BL-237 (charge « à saisir »)** — Entraînement › Bibliothèque › ouvre la fiche d'un exercice de la séance qui affiche « à saisir » → son historique est vide (effet voulu) ou montre des séances (défaut). Date : ____ Version : ____
- [ ] **BL-238 (dose d'un complément)** — Nutrition › Compléments › modifie le complément affiché sans dose sur Aujourd'hui → le champ Dose est vide (saisie manquante, rien à corriger) ou rempli (défaut). Date : ____ Version : ____

### iPhone (soir du 10/12)

- [ ] **CHANGELOG 0.32.2 (iPhone)** — Mêmes vérifications que sur le PC : Aujourd'hui, Progrès sur Séances et ses 4 onglets, Nutrition et ses 3 onglets, Entraînement et ses 4 onglets ; Plus inchangé, « Signature SideStore » affiche « Expire le … ». Date : ____ Version : ____

### Séance (lundi 14/12, première séance réelle)

- [ ] **CHANGELOG 0.32.2 (séance compacte)** — En séance, l'exercice terminé se replie et le suivant s'ouvre. Date : ____ Version : ____

## Table de contrôle (ID → section)

Chaque ligne « constat d'Ali » ouverte du registre (`docs/backlog.md`, `docs/capability-matrix.md`) et chaque consigne « Après la mise à jour » des sections 0.28.0, 0.28.1 et 0.29.0 du CHANGELOG figure ici.

| ID | Sections |
| --- | --- |
| C-103 | 0.29.2 |
| C-105 | 0.29.2 |
| BL-039 | 0.30.2 (défauts, liens directs des notifications, données et synchro) › iPhone |
| BL-110 | 0.30.2 (défauts, liens directs des notifications, données et synchro) › iPhone |
| BL-126 | 0.30.3 (import PDF, gestes iPhone) › iPhone ; PC |
| BL-169 | 0.30.3 (import PDF, gestes iPhone) › iPhone ; PC |
| BL-175 | 0.30.2 (défauts, liens directs des notifications, données et synchro) › iPhone |
| BL-183 | 0.30.2 (défauts, liens directs des notifications, données et synchro) › PC |
| BL-184 | 0.30.2 (défauts, liens directs des notifications, données et synchro) › iPhone |
| BL-185 | SideStore (renouvellement du 27/11) › iPhone |
| BL-009 | iPhone › Bibliothèque ; PC › Bibliothèque |
| BL-012 | iPhone › Bibliothèque ; PC › Bibliothèque |
| BL-013 | PC › Routines |
| BL-014 | PC › Séance |
| BL-015 | iPhone (« Pris » en erreur) ; PC › Largeur et écrans ; Les deux appareils › Synchro (bandeau) |
| BL-016 | iPhone › Aujourd'hui, Progrès, Nutrition ; PC › Aujourd'hui, Progrès |
| BL-017 | Les deux appareils › Synchro |
| BL-018 | iPhone › Récupération |
| BL-019 | iPhone › Matériel ; iPhone › Progrès (fibres) ; PC › Plus (export) |
| BL-020 | iPhone › Séance (journée rouge) ; Les deux appareils › Synchro (favoris) |
| BL-021 | iPhone › Cardio ; Les deux appareils › Synchro |
| BL-132 | iPhone › Bibliothèque ; PC › Bibliothèque |
| BL-157 | Les deux appareils › Synchro |
| H-4 | iPhone › Séance |
| H-8 | iPhone › Bibliothèque ; Les deux appareils › Documents |
| H-9 | Les deux appareils › Documents |
| H-11 | Les deux appareils › Documents |
| H-12 | iPhone › Nutrition |
| H-17 | iPhone › Plus |
| H-19a | iPhone › Réglages iOS ; PC › Largeur et écrans (contrôle du texte) |
| H-25 | iPhone › Récupération |
| H-27 | iPhone › Progrès |
| H-32 | iPhone › Progrès |
| H-34 | Les deux appareils › Synchro |
| H-35 | iPhone › Cardio |
| H-37 | Les deux appareils › Documents ; Progrès (Strength Score) |
| H-38 | iPhone › Plus |
| H-39 | PC › Plus |
| H-40 | iPhone › Routines ; PC › Routines |
| H-41 | iPhone › Plus |
| H-46 | 0.31.1 (données) › iPhone |
| C-078 | iPhone › Entraînement › Séance |
| C-083 | iPhone › Entraînement › Cardio |
| C-113 | iPhone › Réglages iOS |
| C-152 | iPhone › Plus |
| § 10.3 | iPhone › Entraînement › Séance |
| § 13.7 | iPhone › Séance |
| § 23.1 h | iPhone › Recette |
| § 23.3 | iPhone › Séance (verrouillage, visuel) |
| CHANGELOG 0.28.0 (thème clair, focus) | iPhone › Plus ; PC › Plus |
| CHANGELOG 0.28.1 (gêne fictive) | iPhone › Plus |
| CHANGELOG 0.28.1 (clic droit, barre latérale) | PC › Plus |
| CHANGELOG 0.29.0 (objectif de pas) | iPhone › Aujourd'hui |
| CHANGELOG 0.29.0 (bilan) | iPhone › Progrès ; PC › Progrès |
| CHANGELOG 0.29.0 (repas rapides) | iPhone › Nutrition |
| CHANGELOG 0.29.0 (verrou, essai Apple Intelligence, programme, photo, pictogrammes) | iPhone › Plus ; iPhone › Routines ; iPhone › Bibliothèque ; PC › Routines |
| 0.29.1 (Progrès, Adhérence, Recommandations) | 0.29.1 |
| § 13.3 b | 0.29.4 |
| BL-108 | 0.29.4 |
| C-156 | 0.29.4 |
| C-159 | 0.29.4 |
| C-119 | 0.29.4 |
| § 18.3 a | 0.29.4 |
| C-074 | 0.29.4 ; 0.30.7 (séance, nutrition, moteur) › iPhone ; PC |
| BL-002 | 0.29.4 ; CSP stricte (D-650) |
| BL-172 | Décisions du 26/11 (D-657 à D-678) ; 0.29.9 |
| BL-144 | 0.29.4 ; CSP stricte (D-650) |
| C-139 | 0.29.4 |
| H-43 | 0.29.5 |
| C-155 | 0.29.5 |
| C-153 | 0.29.5 |
| H-42 | 0.29.5 |
| C-154 | 0.29.5 |
| C-076 | 0.29.5 |
| C-085 | 0.29.6 ; 0.29.7 |
| BL-174 | 0.30.0 (Strength Score maison) |
| BL-177 | 0.30.1 (Progrès en onglets et Mensurations) › iPhone ; PC |
| BL-179 | 0.30.1 (Progrès en onglets et Mensurations) › iPhone ; PC |
| BL-180 | 0.30.1 (Progrès en onglets et Mensurations) › iPhone ; PC |
| D-703 | 0.30.1 (Progrès en onglets et Mensurations) › iPhone (« cm ») |
| C-145 | 0.30.6 (coquille, Windows) › PC |
| C-146 | 0.30.6 (coquille, Windows) › PC |
| H-18 | 0.30.5 (essai de restauration H-18, PC) |
| BL-112 | 0.30.7 (séance, nutrition, moteur) › iPhone ; 0.31.2 (distance corrigée) › iPhone ; PC |
| § 11 | 0.30.7 (séance, nutrition, moteur) › PC |
| C-067 | 0.30.7 (séance, nutrition, moteur) › iPhone ; 0.31.1 (données) › iPhone |
| C-105 | 0.30.7 (séance, nutrition, moteur) › iPhone |
| C-068 | 0.30.7 (séance, nutrition, moteur) › PC |
| C-120 | 0.30.6 |
| C-131 | 0.30.6 |
| C-084 | 0.30.6 |
| BL-238 | 0.32.2 (refonte de quatre écrans et séance compacte, sans Plus) › PC |

## Doutes à trancher

- Libellés et chemins marqués « (à vérifier) » : thème, Taille du texte iOS, Réglages › Spartiate › Localisation, Plus › Journaux, carte de récupération (écran).
- BL-015 onboarding : le constat « synchro reçue pendant la revue de l'onboarding » ne peut pas se faire sur des données réelles sans risque. Non listé ici comme geste ; à trancher par le product-owner (ou sur un environnement de laboratoire, D-38).
- BL-018 : les noms d'entrées du journal (« recovery-import-reread », « recovery-import-diag-sleep ») viennent du code ; le chemin à l'écran est à confirmer.
- C-152 : la liste de sauvegarde iCloud ne sépare pas toujours base et photos ; le constat se limite à ce que l'écran affiche.
- § 23.1 h : `docs/qa/iphone.md` décrit l'état du 4 novembre ; sa mise à jour est préalable.
- H-11 (Ciqual) et H-10 (Camera Control) : pas de constat d'Ali inscrit au registre, donc non listés.
- H-24 (libellés des stades) : non listé au registre comme constat ouvert.
- Les constats « non rencontré » (« Pris » en erreur, bandeau d'appareil plus ancien) ne se provoquent pas à la demande ; le marquer « non rencontré » laisse la ligne ouverte.
