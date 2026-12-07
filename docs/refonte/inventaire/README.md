# Inventaires des écrans refondus (lot 0.32, D-1012)

Source : un fichier JSON par écran (relevé du code d'origin/main v0.31.6 le 07/12/2026, iPhone et PC). Chaque élément porte sa cible dans le nouvel écran ; les 185 éléments sans place évidente dans la spec portent `decision: D-1030`. Gardes : `scripts/release/inventory.test.ts` (statique) et un test DOM par écran refondu. Ce résumé est produit à partir des JSON ; le détail (clé, sélecteur, condition, fichier:ligne) est dans les JSON.

## Aujourd'hui (`aujourdhui.json`, 208 éléments)

| Bloc actuel | Éléments | Propres à l'iPhone | Propres au PC | Placés par D-1030 |
|---|---|---|---|---|
| Aujourd’hui | 11 | 2 | 3 | 0 |
| Bandeau d’état | 8 | 0 | 0 | 0 |
| Mise à jour de Spartiate | 1 | 0 | 1 | 0 |
| État de cet appareil | 1 | 0 | 1 | 0 |
| Synchro | 2 | 2 | 0 | 0 |
| Bienvenue | 4 | 4 | 0 | 4 |
| Trois réglages | 9 | 9 | 0 | 9 |
| Séance du jour | 29 | 3 | 4 | 1 |
| Constance | 5 | 0 | 0 | 0 |
| Nutrition | 13 | 0 | 0 | 4 |
| Macros du jour | 6 | 0 | 6 | 1 |
| Compléments | 12 | 4 | 0 | 1 |
| Où en est ta gêne ? | 5 | 0 | 0 | 5 |
| Poids | 12 | 1 | 4 | 2 |
| Valeurs inhabituelles : repos conseillé | 6 | 0 | 0 | 6 |
| Récupération | 38 | 8 | 3 | 3 |
| Hier : qu’est-ce qui a compté ? | 6 | 0 | 0 | 0 |
| Suivis du jour | 10 | 4 | 1 | 1 |
| Notes du matin | 10 | 0 | 0 | 0 |
| Colonne PC | 2 | 0 | 2 | 1 |
| Dépense | 4 | 0 | 4 | 4 |
| Cette semaine | 3 | 0 | 3 | 3 |
| Derniers records | 4 | 0 | 4 | 4 |
| État | 7 | 0 | 7 | 7 |

## Progrès (`progres.json`, 363 éléments)

| Bloc actuel | Éléments | Propres à l'iPhone | Propres au PC | Placés par D-1030 |
|---|---|---|---|---|
| (tous) › Écran | 1 | 0 | 0 | 0 |
| (tous) › Barre d’onglets | 9 | 1 | 1 | 0 |
| (tous) › Navigation | 5 | 1 | 1 | 2 |
| (tous) › Frontière d’erreur | 3 | 0 | 0 | 0 |
| Récup › Tendances sur 30 jours | 26 | 0 | 0 | 1 |
| Récup › Ce qui change ta Recovery | 13 | 0 | 0 | 2 |
| Activité › Cardio (4 semaines) | 12 | 0 | 0 | 1 |
| Activité › Suivis | 6 | 0 | 0 | 1 |
| Activité › Objectifs | 11 | 0 | 0 | 0 |
| Activité › Pas par semaine | 8 | 5 | 1 | 0 |
| Activité › Cardio en zone 2 | 14 | 0 | 0 | 4 |
| Activité › Notes du matin (30 jours) | 9 | 0 | 0 | 0 |
| Séances › Séances (hôte) | 3 | 0 | 0 | 0 |
| Séances › Constance | 10 | 0 | 0 | 0 |
| Séances › Adhérence et Prescriptions respectées | 14 | 0 | 0 | 1 |
| Séances › Volume par muscle | 11 | 0 | 0 | 2 |
| Bilan › Bilan de la semaine | 44 | 0 | 0 | 9 |
| Force › Strength Score | 34 | 0 | 0 | 1 |
| Corps › Sous-onglets de Corps | 5 | 0 | 0 | 0 |
| Corps › Corps | 4 | 0 | 0 | 1 |
| Corps › Zones (liste PC) | 7 | 0 | 7 | 0 |
| Corps › Mensurations | 18 | 2 | 0 | 0 |
| Corps › Saisie zone par zone | 8 | 0 | 1 | 0 |
| Corps › Saisie guidée | 16 | 0 | 0 | 0 |
| Corps › Rythme des mesures | 12 | 4 | 1 | 0 |
| Corps › Relevés | 5 | 0 | 0 | 0 |
| Corps › Ratios | 9 | 0 | 0 | 0 |
| Corps › Symétrie gauche / droite | 7 | 0 | 0 | 0 |
| Corps › Importé de Santé (Renpho) | 5 | 0 | 0 | 0 |
| Corps › Bilans VISBODY | 16 | 0 | 0 | 0 |
| Corps › Photos de progression | 18 | 1 | 0 | 0 |

## Nutrition (`nutrition.json`, 536 éléments)

| Bloc actuel | Éléments | Propres à l'iPhone | Propres au PC | Placés par D-1030 |
|---|---|---|---|---|
| (commun aux 6) › entete | 1 | 0 | 0 | 0 |
| (commun aux 6) › onglets | 7 | 0 | 0 | 0 |
| (commun aux 6) › etats | 6 | 0 | 0 | 0 |
| (commun aux 6) › navigation | 4 | 1 | 1 | 2 |
| (commun aux 6) › mise-en-page | 2 | 1 | 1 | 0 |
| (commun aux 6) › provenance | 1 | 0 | 0 | 0 |
| Journal › navjour | 5 | 0 | 0 | 0 |
| Journal › cible | 12 | 0 | 0 | 0 |
| Journal › jour | 1 | 0 | 0 | 0 |
| Journal › couverture | 12 | 0 | 0 | 0 |
| Journal › declaration | 6 | 0 | 0 | 0 |
| Journal › erreurs | 2 | 0 | 0 | 0 |
| Journal › ajout | 3 | 0 | 0 | 0 |
| Journal › repas | 1 | 0 | 0 | 0 |
| Journal › entrees | 11 | 0 | 2 | 0 |
| Journal › suppression | 4 | 0 | 0 | 0 |
| Journal › correction | 17 | 0 | 1 | 0 |
| Journal › ajout-rapide | 12 | 0 | 1 | 0 |
| Journal › repas-rapides | 22 | 0 | 0 | 0 |
| Journal › apercu | 19 | 0 | 0 | 0 |
| Journal › recherche | 12 | 0 | 2 | 0 |
| Journal › code-barres | 7 | 1 | 0 | 0 |
| Journal › scan | 9 | 9 | 0 | 0 |
| Journal › favoris | 2 | 0 | 0 | 0 |
| Journal › recettes-filtre | 1 | 0 | 0 | 0 |
| Journal › habituels | 4 | 0 | 0 | 0 |
| Journal › recents | 4 | 0 | 0 | 0 |
| Journal › resultats | 19 | 0 | 0 | 0 |
| Journal › en-ligne | 6 | 0 | 0 | 0 |
| Journal › quantite | 23 | 0 | 1 | 0 |
| Journal › assiette | 15 | 0 | 0 | 0 |
| Journal › fiche-perso | 14 | 0 | 1 | 0 |
| Tableau de bord › aujourdhui | 4 | 0 | 0 | 3 |
| Tableau de bord › balance | 11 | 0 | 0 | 0 |
| Tableau de bord › tendance | 12 | 0 | 0 | 0 |
| Tableau de bord › depense | 12 | 0 | 0 | 1 |
| Tableau de bord › couverture | 4 | 0 | 0 | 0 |
| Tableau de bord › mise-en-page | 1 | 0 | 1 | 0 |
| Stratégie › erreur | 1 | 0 | 0 | 0 |
| Stratégie › style | 5 | 0 | 0 | 0 |
| Stratégie › jour | 3 | 0 | 0 | 0 |
| Stratégie › objectif | 12 | 0 | 0 | 0 |
| Stratégie › cible | 8 | 0 | 0 | 0 |
| Stratégie › formulaire-cible | 10 | 0 | 0 | 0 |
| Stratégie › repos | 19 | 0 | 0 | 0 |
| Stratégie › historique | 6 | 0 | 0 | 0 |
| Check-in › premier | 5 | 0 | 0 | 0 |
| Check-in › entete | 2 | 0 | 0 | 0 |
| Check-in › manuel | 3 | 0 | 0 | 0 |
| Check-in › suspendu | 9 | 0 | 0 | 0 |
| Check-in › alerte | 2 | 0 | 0 | 0 |
| Check-in › heros | 3 | 0 | 0 | 0 |
| Check-in › stats | 4 | 0 | 0 | 0 |
| Check-in › decision | 9 | 0 | 0 | 0 |
| Check-in › proposition | 5 | 0 | 0 | 0 |
| Check-in › pourquoi | 6 | 0 | 0 | 0 |
| Check-in › personnaliser | 3 | 0 | 0 | 0 |
| Check-in › pied | 1 | 0 | 0 | 0 |
| Recettes › liste | 14 | 0 | 0 | 0 |
| Recettes › suppression | 4 | 0 | 0 | 0 |
| Recettes › editeur | 17 | 0 | 0 | 0 |
| Recettes › ingredient | 13 | 0 | 0 | 0 |
| Recettes › quantite | 13 | 0 | 1 | 1 |
| Compléments › etat | 4 | 0 | 0 | 0 |
| Compléments › prises-jour | 7 | 0 | 0 | 1 |
| Compléments › formulaire | 12 | 0 | 0 | 0 |
| Compléments › liste | 10 | 0 | 0 | 0 |
| Compléments › constance | 7 | 0 | 0 | 1 |
| Compléments › rappels | 7 | 5 | 1 | 0 |
| Compléments › suppression | 4 | 0 | 0 | 0 |

## Entraînement (`entrainement.json`, 543 éléments)

| Bloc actuel | Éléments | Propres à l'iPhone | Propres au PC | Placés par D-1030 |
|---|---|---|---|---|
| Accueil de l’Entraînement › entete | 1 | 0 | 0 | 0 |
| Accueil de l’Entraînement › sections | 7 | 0 | 0 | 0 |
| Accueil de l’Entraînement › etats | 3 | 0 | 0 | 0 |
| Accueil de l’Entraînement (carte au-dessus des sections) › erreur | 3 | 0 | 0 | 1 |
| Accueil de l’Entraînement (carte au-dessus des sections) › cycle | 2 | 0 | 0 | 0 |
| Accueil de l’Entraînement (carte au-dessus des sections) › repos | 4 | 0 | 0 | 0 |
| Accueil de l’Entraînement (carte au-dessus des sections) › jour | 14 | 3 | 7 | 0 |
| Accueil de l’Entraînement (carte au-dessus des sections) › ouverte | 4 | 0 | 0 | 0 |
| Accueil de l’Entraînement (carte au-dessus des sections) › vide | 1 | 0 | 0 | 0 |
| Routines › actions | 3 | 0 | 0 | 0 |
| Routines › messages | 2 | 0 | 0 | 0 |
| Routines › programmes | 6 | 0 | 0 | 0 |
| Routines › liste | 4 | 0 | 1 | 0 |
| Routines › editeur | 12 | 0 | 0 | 0 |
| Routines › jour | 10 | 0 | 1 | 0 |
| Routines › ligne | 12 | 0 | 1 | 0 |
| Routines › selecteur | 4 | 0 | 0 | 0 |
| Routines › entete | 4 | 0 | 0 | 0 |
| Routines › saisie | 10 | 0 | 0 | 0 |
| Routines › apercu | 10 | 0 | 0 | 0 |
| Cycle › entete | 2 | 0 | 0 | 0 |
| Cycle › etats | 3 | 0 | 0 | 0 |
| Cycle › aucun | 2 | 0 | 0 | 0 |
| Cycle › formulaire | 9 | 0 | 0 | 0 |
| Cycle › bilan | 9 | 0 | 0 | 0 |
| Cycle › pause | 6 | 0 | 0 | 0 |
| Cycle › avenir | 2 | 0 | 0 | 0 |
| Cycle › actif | 15 | 0 | 0 | 0 |
| Journal › liste | 8 | 0 | 1 | 0 |
| Journal › detail | 16 | 0 | 0 | 0 |
| Journal › serie | 4 | 0 | 0 | 0 |
| Journal › deroule | 1 | 0 | 0 | 0 |
| Cardio › entete | 1 | 0 | 0 | 0 |
| Cardio › gps | 16 | 16 | 0 | 0 |
| Cardio › formulaire | 14 | 0 | 0 | 0 |
| Cardio › liste | 7 | 0 | 0 | 0 |
| Bibliothèque › liste | 7 | 0 | 2 | 0 |
| Bibliothèque › filtres | 6 | 0 | 0 | 0 |
| Bibliothèque › fiche | 16 | 4 | 1 | 0 |
| Bibliothèque › chiffres | 5 | 0 | 0 | 0 |
| Bibliothèque › retour-arriere | 2 | 0 | 0 | 0 |
| Bibliothèque › moteur | 6 | 0 | 0 | 0 |
| Bibliothèque › formulaire | 5 | 0 | 0 | 0 |
| Matériel › profils | 3 | 0 | 0 | 0 |
| Matériel › profil | 8 | 0 | 0 | 0 |
| Matériel › inventaire | 7 | 0 | 0 | 0 |
| Matériel › formulaire | 5 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › coquille | 4 | 0 | 0 | 1 |
| Séance (écran plein, hors sections) › repos | 8 | 2 | 0 | 7 |
| Séance (écran plein, hors sections) › entete | 24 | 0 | 0 | 1 |
| Séance (écran plein, hors sections) › vide | 2 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › routine | 11 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › copie | 4 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › reglages | 11 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › apercu | 9 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › forme | 6 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › record | 1 | 0 | 0 | 1 |
| Séance (écran plein, hors sections) › erreurs | 2 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › jour-rouge | 7 | 0 | 0 | 2 |
| Séance (écran plein, hors sections) › recuperation | 5 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › ordre | 7 | 2 | 2 | 6 |
| Séance (écran plein, hors sections) › etats | 1 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › exercice | 3 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › media | 5 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › notes | 4 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › proposition | 29 | 0 | 0 | 5 |
| Séance (écran plein, hors sections) › ressenti | 6 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › serie | 33 | 1 | 1 | 3 |
| Séance (écran plein, hors sections) › exercice-actions | 9 | 0 | 0 | 3 |
| Séance (écran plein, hors sections) › disques | 1 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › dialogues | 2 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › circuit | 13 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › bas | 6 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › selecteur | 4 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › candidats | 6 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › exclus | 1 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › choix | 3 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › actions | 4 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › chiffres | 4 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › ecart | 2 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › suite | 1 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › records | 1 | 0 | 0 | 0 |
| Séance (écran plein, hors sections) › partage | 3 | 0 | 0 | 0 |

## Plus (`plus.json`, 719 éléments)

| Bloc actuel | Éléments | Propres à l'iPhone | Propres au PC | Placés par D-1030 |
|---|---|---|---|---|
| Plus (accueil iPhone) › Écran Plus (iPhone) | 4 | 4 | 0 | 0 |
| Plus (accueil iPhone) › Groupe MOI | 7 | 7 | 0 | 0 |
| Plus (accueil iPhone) › Groupe SOURCES | 10 | 10 | 0 | 0 |
| Plus (accueil iPhone) › Groupe APP | 12 | 11 | 1 | 1 |
| Plus (accueil iPhone) › Groupe DONNÉES | 4 | 4 | 0 | 0 |
| Plus (accueil PC : liste à gauche, panneau à droite) › Liste des réglages (colonne gauche) | 23 | 0 | 23 | 1 |
| Plus (accueil PC : liste à gauche, panneau à droite) › Panneau de droite | 19 | 0 | 19 | 4 |
| Plus › Raccourcis clavier (panneau PC) › Raccourcis clavier | 3 | 0 | 3 | 3 |
| Plus › Profil et poids (BodyScreen) › En-tête | 4 | 0 | 0 | 0 |
| Plus › Profil et poids (BodyScreen) › Section POIDS | 20 | 0 | 0 | 0 |
| Plus › Profil et poids (BodyScreen) › Section PROFIL | 14 | 0 | 0 | 0 |
| Plus › Profil et poids › Blessures (InjuriesSection) › Blessures (gênes) | 23 | 0 | 0 | 0 |
| Nutrition › Compléments du jour (hors Plus) › Blessures (gênes) | 1 | 0 | 0 | 0 |
| Entraînement › Matériel (hors Plus aujourd’hui) › Matériel | 1 | 0 | 0 | 0 |
| Plus › Apparence (AppearanceScreen) › En-tête | 4 | 0 | 0 | 0 |
| Plus › Apparence (AppearanceScreen) › Section THÈME | 8 | 0 | 0 | 0 |
| Plus › Apparence (AppearanceScreen) › Section SEMAINE | 4 | 0 | 0 | 0 |
| Plus › Apparence (AppearanceScreen) › Section LANGUE (lecture seule) | 4 | 0 | 0 | 4 |
| Plus › Apparence (AppearanceScreen) › Section HEURE | 4 | 0 | 0 | 0 |
| Plus › APP › Verrouillage Face ID (SecuritySection) › Verrouillage | 12 | 12 | 0 | 0 |
| Écran de verrouillage (coquille, hors Plus) › Écran de verrouillage | 4 | 4 | 0 | 0 |
| Plus › APP › ligne d’expiration (SigningAboutRow) › Expiration de la signature | 19 | 19 | 0 | 0 |
| Plus › Procédure SideStore (SideStoreScreen) › Actualiser avec SideStore | 9 | 9 | 0 | 0 |
| Plus › APP › À propos (AboutSection) › Version | 10 | 1 | 0 | 1 |
| Plus › APP › À propos (AboutSection) › Mise à jour (PC) | 8 | 0 | 8 | 0 |
| Bandeau de mise à jour (coquille PC, hors Plus) › Bandeau de mise à jour | 8 | 0 | 8 | 0 |
| Plus › Licences (LicensesScreen) › Licences | 5 | 0 | 0 | 0 |
| Plus › Journaux (LogsScreen) › En-tête | 8 | 0 | 0 | 0 |
| Plus › Journaux (LogsScreen) › Actions | 8 | 0 | 0 | 0 |
| Plus › Journaux (LogsScreen) › Filtres et liste | 9 | 0 | 0 | 0 |
| Plus › Journaux (LogsScreen) › Outils de test (diagnostic) | 1 | 0 | 0 | 0 |
| Plus › Journaux › Outils de test › Minuterie (TimerTestRow) › Minuterie de test | 19 | 10 | 2 | 0 |
| Plus › Journaux › Outils de test › Apple Intelligence (AppleIntelligenceTestRow) › Essai Apple Intelligence | 12 | 0 | 0 | 0 |
| Plus › Export et import (ExportImportScreen) › En-tête | 3 | 0 | 0 | 0 |
| Plus › Export et import (ExportImportScreen) › Section Export | 12 | 0 | 0 | 0 |
| Plus › Export et import (ExportImportScreen) › Section Import | 25 | 0 | 0 | 0 |
| Plus › DONNÉES › Sauvegarde automatique (BackupRow) › Ligne Sauvegarde automatique | 8 | 0 | 0 | 0 |
| Plus › Sauvegarde › feuille Restaurer (BackupSheet) › Feuille des sauvegardes | 36 | 1 | 1 | 0 |
| Choix après restauration (RestoreChoiceHost, coquille) › Choix de synchronisation après restauration | 4 | 0 | 0 | 0 |
| Plus › SOURCES › dossier (RestoreMarkerResume) › Marqueur de restauration en échec | 5 | 0 | 0 | 5 |
| Plus › Repartir de zéro (ResetDataScreen) › Repartir de zéro | 29 | 0 | 0 | 0 |
| Plus › SOURCES › Dossier de synchro (SyncSettingsSection) ; PC : haut du panneau Appareils et synchro › Dossier de synchro | 29 | 3 | 4 | 1 |
| Plus › SOURCES › Dossier de synchro (SyncSettingsSection) ; PC : haut du panneau Appareils et synchro › Nouvelle synchronisation (iPhone sans clé) | 7 | 7 | 0 | 7 |
| Plus › SOURCES › Dossier de synchro (SyncSettingsSection) ; PC : haut du panneau Appareils et synchro › Association de cet appareil | 7 | 2 | 5 | 0 |
| Plus › Appareils et synchro (SyncDetailsScreen) › En-tête | 4 | 0 | 0 | 0 |
| Plus › Appareils et synchro (SyncDetailsScreen) › Carte d’état | 9 | 0 | 0 | 0 |
| Plus › Appareils et synchro (SyncDetailsScreen) › Dossier (détails) | 1 | 0 | 0 | 0 |
| Plus › Appareils et synchro (SyncDetailsScreen) › Suppression de ses propres fichiers en échec | 6 | 0 | 0 | 0 |
| Plus › Appareils et synchro (SyncDetailsScreen) › Ajouter un appareil | 2 | 1 | 1 | 0 |
| Plus › Appareils et synchro (SyncDetailsScreen) › Versions des appareils | 5 | 0 | 0 | 0 |
| Plus › Appareils et synchro (SyncDetailsScreen) › APPAREILS | 25 | 1 | 1 | 0 |
| Plus › Appareils et synchro (SyncDetailsScreen) › Oubli d’appareil (SyncDetailsForget) | 9 | 0 | 0 | 0 |
| Plus › Appareils et synchro (SyncDetailsScreen) › Avertissements | 12 | 0 | 0 | 7 |
| Plus › Appareils et synchro (SyncDetailsScreen) › Compte rendu de report (changement d’époque) | 13 | 0 | 0 | 0 |
| Plus › Appareils et synchro (SyncDetailsScreen) › Fichiers en attente | 2 | 0 | 0 | 0 |
| Plus › Appareils et synchro (SyncDetailsScreen) › Conflits de cette semaine | 11 | 0 | 0 | 0 |
| Plus › Appareils et synchro › Réinitialiser la synchronisation (SyncDetailsReset) › Réinitialisation | 27 | 0 | 0 | 0 |
| Plus › Appareils et synchro › Ajouter un appareil (SyncDetailsPairing) › Associer | 11 | 3 | 1 | 0 |
| Plus › … › Associer au PC (IosPairingScreen, plein écran iPhone) › Associer au PC | 15 | 15 | 0 | 0 |
| Fenêtre d’association PC (PairingView / RecoveryKeyEntry) › Fenêtre d’association | 2 | 0 | 2 | 0 |
| Progression de la jonction (JoinProgress) › Jonction | 5 | 0 | 0 | 0 |
| Plus › Apple Santé (AppleHealthScreen) › En-tête et autorisation | 14 | 14 | 0 | 0 |
| Plus › Apple Santé (AppleHealthScreen) › Import du raccourci « Spartiate — poids » | 6 | 6 | 0 | 0 |
| Plus › Apple Santé (AppleHealthScreen) › Lectures du jour | 15 | 15 | 0 | 0 |
| Plus › Apple Santé › Récupération (RecoveryImportSection) › Import récupération (Raccourcis) | 18 | 17 | 1 | 1 |
| Plus › Apple Santé › Corps et nutrition (HealthBodyImportSection) › Import corps et nutrition (Raccourcis) | 12 | 11 | 1 | 1 |
| Plus › Apple Santé › Sommeil et rappels (RecoveryNotificationsSection) › Notifications de récupération | 16 | 15 | 1 | 16 |
| Progrès › Corps (MeasurementRhythmSettings, hors Plus) › Rythme des mensurations | 12 | 0 | 1 | 12 |
| aucun (élément nouveau de la spec) › Carte « État de l’app » (nouvelle) | 1 | 0 | 0 | 1 |

