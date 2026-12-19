# RECUP-1812 — récupération selon les sources (D-1334 à D-1337)

Décisions d'Ali du 18/12/2026 (D- dans #371) : D-1334 (Q-156 B), D-1335 (Q-157 B), D-1336 (Q-158 B), D-1337 (Q-159 B). Chapitre : 16 (§ 16.1, § 16.3).
Branche RECUP-1812 depuis `origin/main` `b19da869`, PR #378. Relecture : relecteur-recuperation (D-1330).

## Codé (test rouge puis vert)

- D-1337 : « sommeil court » au niveau B sous 7 h, message sans effet sur le score.
- D-1336 : récupération par muscle 48 h hors échec, × volume (borné à [0,5 ; 1]) × (1 + 0,5 × part des séries « Dur »).
- D-1334 : HRV du score = moyenne sur 7 jours du logarithme, contre la baseline du logarithme ; ⓘ « Recovery » qui dit la méthode.

## Non codé

- D-1335 : migration nécessaire (aucune colonne de ressenti de séance sur `workout`) ; à ordonner après 0031/0032.

## Choix de l'agent en attente de Q-

- Moins de 7 nuits valides dans la fenêtre de 7 jours : moyenne des nuits disponibles.
- Contributeur HRV et valeurs inhabituelles jugés sur la nuit seule (`zHrvNight`), le score sur la moyenne sur 7 jours.
- Facteur « Dur » de 50 % (tout « Dur » → 72 h).
- Retiré (aucune décision) : écarter de la moyenne sur 7 jours une nuit à plus de 2,5 σ au-dessus de la baseline ; une aberrante de la fenêtre compte
  donc dans la moyenne (question posée à Ali).

## Relecture à froid (refusée, attente de Q-178 à Q-182)

- Tests ajoutés : HRV nulle ou négative (nuit du jour : `measure_missing_hrv` ; nuit de la fenêtre ou de la baseline : ignorée du logarithme).
- Corrigé (test rouge puis vert) : sans z de la nuit (σ linéaire nul ou indéfini), plus de contributeur HRV ; l'ancien `zHrvNight ?? zHrv`
  basculait sans le dire sur le z à 7 jours (`recoveryContributors`, daySummary.ts).
