# Étude Apple Watch avec SideStore et compte Apple gratuit (D-1057, D-1063, BL-229, BL-243)

**Essai annulé par Ali le 11/12 (Q-66 : B, D-1066)** : aucune app de laboratoire construite ni installée, H-52 reste UNVERIFIED, la Watch
reste écartée avec le compte gratuit jusqu'à la question du lundi 4 janvier 2027 (option C, compte développeur). Le reste du document
est gardé pour mémoire.

Étude sans code, 10/12/2026. **Décision d'Ali du 10/12 : option B (D-1063)**, essai avec une app de laboratoire vide ; aucune
installation avant le lundi 21/12, faite avec guidage. Le développement réel de la Watch attend le résultat de l'essai.

## Conclusion de l'étude (5 lignes)

1. **Installation** : aucune source publique ne montre que SideStore installe et renouvelle l'app Watch d'une app iPhone ; un autre outil de sideload dit retirer les apps Watch de l'IPA. Non prouvé (H-52, UNVERIFIED) ; une app Watch ajoute aussi des identifiants d'app au plafond de 10 par 7 jours du compte gratuit.
2. **Fréquence cardiaque** : impossible avec le compte gratuit, car SideStore retire la capacité HealthKit (D-69, constaté le 06/11). Saisie des séries et minuteur n'en ont pas besoin.
3. **Compte développeur** (99 $ par an) : requis pour la fréquence cardiaque, il donne aussi une signature d'un an au lieu de 7 jours. Avec ou sans lui, Tauri n'a pas de cible watchOS : cible SwiftUI native ajoutée au projet Xcode par la CI (build-ios.yml), taille L ou plus.
4. **Risque pour l'app iPhone** : si SideStore échoue sur la partie Watch, le renouvellement de Spartiate peut échouer avant l'échéance de 7 jours. Tout essai se fait sur une app de laboratoire distincte, jamais sur Spartiate installée (données réelles).
5. **Recommandation de l'étude** : A rester sans Watch ; B essai d'une app de laboratoire vide (choisie par Ali) ; C compte développeur.

Sources consultées : dépôt SideStore (github.com/SideStore/SideStore, aucune mention de watchOS) ; README de HermesEnabler (apps Watch retirées par Sideloadly, compte payant exigé pour App Groups) ; aide développeur d'Apple sur les capacités watchOS (contradictoire sur App Groups) ; D-69 pour HealthKit.

## App de laboratoire « Spartiate Labo Watch » (BL-243, à construire avant le 21/12)

- **Séparée de Spartiate en tout** : nom « Spartiate Labo Watch » ; identifiants propres, sans préfixe `fr.spartiate` : app iPhone
  `fr.labowatch.essai`, app Watch `fr.labowatch.essai.watchkitapp` ; aucun App Group, aucun groupe de trousseau, aucune donnée, aucun
  code de synchro, aucun accès au dossier iCloud de Spartiate, aucune capacité (ni HealthKit, ni iCloud, ni notifications).
- **Contenu** : app iPhone vide (un écran « Labo Watch OK ») et cible watchOS SwiftUI à une seule cible (un écran « Labo Watch OK » et un
  minuteur de 60 s). Projet Xcode propre au labo, hors du projet Tauri de Spartiate.
- **Compilation** : workflow distinct, déclenché à la main, sur le même runner macOS que build-ios.yml ; il ne touche ni aux tags ni aux
  artefacts de Spartiate.
- **Source SideStore distincte** : dépôt public séparé (proposé : `spartiate-labo-releases`, création soumise à Ali), avec son propre
  `source.json` ; jamais dans spartiate-releases, pour que Spartiate ne puisse jamais être remplacée par erreur.

## Identifiants d'app et apps actives (à vérifier avant l'installation)

- **Identifiants d'app** : 2 nouveaux (app iPhone + app Watch à cible unique ; 3 si SideStore enregistre aussi une extension). Avec 6
  restants aujourd'hui sur 10 par 7 jours, il en resterait 3 ou 4. Le renouvellement de Spartiate, SideStore et CircleTasks réutilise
  leurs identifiants existants ; le compte exact se lit dans SideStore (Réglages › « View App IDs ») le jour de l'installation, et
  l'installation n'a lieu que s'il en reste au moins 4 (2 pour le labo, 2 de marge).
- **Point bloquant à trancher (Q-66)** : le compte Apple gratuit limite à **3 apps actives** par appareil, SideStore compris. SideStore,
  Spartiate et CircleTasks en occupent déjà 3 : l'app de labo n'a pas de place sans désactiver l'une d'elles. Spartiate et SideStore ne
  se désactivent jamais. Seule voie : désactiver CircleTasks dans SideStore pendant l'essai (risque sur ses données si la sauvegarde de
  SideStore échoue), ou renoncer à l'essai.

## Procédure d'installation pour Ali (à partir du lundi 21/12, avec guidage)

1. Avant tout : Spartiate et SideStore renouvelés le jour même (Mes apps › « Renouveler tout ») ; la montre est appairée et déverrouillée.
2. SideStore › Réglages › « View App IDs » : relever le nombre restant ; moins de 4 → arrêt, on reprend 7 jours plus tard.
3. Selon Q-66 : faire de la place comme décidé ; ne jamais toucher à Spartiate ni à SideStore.
4. SideStore › Sources › « + » : coller l'adresse de la source du labo (donnée le jour même) ; vérifier que la source s'appelle
   « Spartiate Labo Watch » et que l'app s'appelle « Spartiate Labo Watch » (et non « Spartiate »).
5. Installer « Spartiate Labo Watch », VPN de SideStore actif, en Wi-Fi.
6. Sur l'iPhone, app Watch › onglet « Ma montre » › « Spartiate Labo Watch » › « Installer » si l'app n'apparaît pas seule sur la montre.
7. Sur la montre : ouvrir l'app, lire « Labo Watch OK », lancer le minuteur de 60 s.

## Critère de réussite (constat d'Ali, H-52)

- L'app « Spartiate Labo Watch » est installée sur la montre (pas seulement sur l'iPhone) ;
- le minuteur de 60 s tourne jusqu'au bout sur la montre ;
- au bout de 7 jours, le renouvellement par SideStore se fait sans erreur, et l'app Watch s'ouvre encore après renouvellement ;
- Spartiate n'a rien perdu (renouvelée le même jour, sans erreur).

Un seul point manquant = échec de l'essai : H-52 passe BLOCKED et la Watch reste écartée avec le compte gratuit.

## Retrait en cas d'échec

1. Supprimer **uniquement** « Spartiate Labo Watch » : SideStore › Mes apps › « Spartiate Labo Watch » › supprimer, puis l'icône sur
   l'iPhone (l'app Watch part avec elle). Vérifier le nom deux fois : **jamais Spartiate**, jamais SideStore.
2. Réactiver ce qui a été désactivé à l'étape 3, si c'est le cas.
3. Supprimer la source du labo dans SideStore › Sources.
4. Les identifiants d'app consommés se libèrent d'eux-mêmes au bout de 7 jours.
