# Étude Apple Watch avec SideStore et compte Apple gratuit (D-1057, BL-229, à trancher par Ali)

Étude sans code, 10/12/2026. Conclusion en 5 lignes :

1. **Installation** : aucune source publique ne montre que SideStore installe et renouvelle l'app Watch d'une app iPhone ; un autre outil de sideload dit retirer les apps Watch de l'IPA. Non prouvé (H-52 proposée, UNVERIFIED) ; une app Watch ajoute aussi des identifiants d'app au plafond de 10 par 7 jours du compte gratuit.
2. **Fréquence cardiaque** : impossible avec le compte gratuit, car SideStore retire la capacité HealthKit (D-69, constaté le 06/11). Saisie des séries et minuteur n'en ont pas besoin.
3. **Compte développeur** (99 $ par an) : requis pour la fréquence cardiaque, il donne aussi une signature d'un an au lieu de 7 jours. Avec ou sans lui, Tauri n'a pas de cible watchOS : cible SwiftUI native ajoutée au projet Xcode par la CI (build-ios.yml), taille L ou plus.
4. **Risque pour l'app iPhone** : si SideStore échoue sur la partie Watch, le renouvellement de Spartiate peut échouer avant l'échéance de 7 jours. Tout essai se fait sur une app de laboratoire distincte, jamais sur Spartiate installée (données réelles).
5. **Recommandation** : pas d'app Watch avec le compte gratuit. Question fermée du 04/01/2027 : A rester sans Watch ; B essai d'une app de laboratoire vide avec app Watch par SideStore (constat d'Ali, H-52) ; C compte développeur, puis ticket Watch.

Sources consultées : dépôt SideStore (github.com/SideStore/SideStore, aucune mention de watchOS) ; README de HermesEnabler (apps Watch retirées par Sideloadly, compte payant exigé pour App Groups) ; aide développeur d'Apple sur les capacités watchOS (contradictoire sur App Groups) ; D-69 pour HealthKit.
