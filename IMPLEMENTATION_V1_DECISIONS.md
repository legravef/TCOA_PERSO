# Implémentation V1 : décisions, arbitrages et réserves

07/12/2026. Mise en œuvre du document `the-cult-of-arkham-catalogue-fondateur.md` dans l'app MJ.
Ce document sépare ce qui est **repris tel quel**, ce que j'ai **arbitré** (à valider ou contester) et ce qui reste **ouvert**.
L'ancienne version (V0.7) est archivée dans `../archive/arkham_mj_v07/`. Les sauvegardes V0.7 restent lisibles sous leurs anciennes clés (`arkham6:`).

## 1. Périmètre

| Élément | État |
|---|---|
| Catalogue : 3 scénarios × 22 rôles, 47 rôles distincts, réserve R&D | Repris tel quel (`catalog.ts`), contrôlé par les tests §9.2 |
| Répartitions 7 à 12 joueurs | **Celles de BotC** (décision du 08/12) : 5/0/1/1, 5/1/1/1, 5/2/1/1, 7/0/2/1, 7/1/2/1, 7/2/2/1. Les variantes du catalogue à 7 (4/1/1/1) et à 10 (6/1/2/1) restent admises en composition manuelle ; celle de 9 (5/1/2/1) est retirée |
| **Les Ombres d'Arkham** | **Jouable** : les 22 rôles fonctionnent dans le moteur, la nuit guidée, le jour et le simulateur |
| Le Secret d'Innsmouth, L'Abîme | **Consultables, non jouables** (« En conception ») |
| Tirage « au hasard (équilibré) » | **Retiré** : son modèle était calibré sur la V0.7 et serait trompeur |
| Table conseillée « Exploration à 10 » | Reprise, avec ses bluffs |

**Pourquoi Innsmouth et l'Abîme ne sont pas jouables.** Leurs mécaniques (votes nominatifs, messages anonymes, pactes, effets différés) supposent que l'app suive les votes et les échanges du jour. Or tu as choisi que l'app n'enregistre que le résultat (exécuté ou personne). Et la plupart des questions ouvertes du §6.2 portent sur ces deux scénarios. Les coder maintenant, ce serait trancher à ta place. Leurs fiches sont visibles pour la relecture (marquées « Candidat »).

## 2. Arbitrages retenus (questions §6.2) : à valider

| Sujet | Arbitrage | Raison |
|---|---|---|
| Folie | Fausse seulement les **informations** (comme écrit au §6). Variante `folie_bloque` disponible : elle bloque aussi les actions, comme le poison de BotC | Fidèle au document ; la variante permet de comparer |
| Ordre des apparences | Sang-Maudit, puis Sorcière, puis Nyarlathotep (§6.1). Le Grand Prêtre apparaît toujours Investigateur au Fanatique | Repris du document |
| Durée des effets | Jusqu'à la nuit suivante ; un effet cesse si sa source meurt | Règle simple, lisible par le MJ |
| Lié | Meurt seulement si son lien meurt **exécuté** (pas pour une mort de nuit, ni si l'exécution est annulée) | Recommandation du document |
| Hypnotiseur | Le joueur hypnotisé **survit** à son exécution, ce qui consomme l'usage. Il peut encore nommer et voter | Version du catalogue (l'ancienne interdiction de vote est supprimée) |
| Leurre | Usage consommé dès qu'il est activé ; redirection dans les deux sens ; il peut se choisir lui-même | Le cas le plus simple à arbitrer à table |
| Prêtre de Cthulhu | Second choix si la cible a été protégée (Veilleur) ou mise en garde à vue ; passer ne consomme pas l'usage | « Ta cible a survécu » doit rester vrai sans révéler la cause |
| Policier | Se réveille en premier ; le joueur en garde à vue n'agit pas et ne peut pas être tué ; un Grand Prêtre en garde à vue ne tue pas. Garde à vue annoncée à l'aube | Sinon l'ordre de nuit devient ambigu |
| Exorcisme | Protocole public ouvert à tous : seul le vrai Exorciste, avec son usage, tue un Servant ; sinon rien, et personne ne peut distinguer un échec d'un bluff | Rend le bluff d'Exorciste possible sans révéler d'information |
| Voué | Peut désigner un Cultiste ; cesse de se réveiller quand il ne reste plus personne à désigner | Évite un réveil sans choix possible |
| Victoire des Investigateurs | **Validée le 07/12** : mort du Grand Prêtre (tuer tous les Cultistes revient au même, puisque le Grand Prêtre en fait partie). Un Grand Prêtre qui survit à son exécution (Hypnotiseur) n'est pas mort | Décision de l'auteur |
| Victoire du Culte | **Inchangée, à valider** : plus d'Investigateur vivant, ou 2 vivants au plus | Le document demande de ne pas la changer sans décision explicite |

## 3. Réserves

1. **Répartition : réglée le 08/12 en adoptant celle de BotC.** Avec 3 Cultistes sur 9 (5/1/2/1, catalogue fondateur), le banc donnait **10 %** de victoire aux Investigateurs ; en 5/2/1/1 (BotC), 38 %. De 10 à 12 joueurs, le banc reste bas (16 à 26 %) quelle que soit la répartition, y compris celle de BotC : c'est le signe d'un simulateur trop pessimiste à 3 Cultistes (voir réserve 2).
2. **Le banc penche vers le Culte à toutes les tailles** (25 à 34 % à 7-8 joueurs, contre 36-51 % pour la V0.7). Mais ce résultat dépend beaucoup des agents. Avec un Culte « naïf », les Investigateurs gagnent 54 % à 8 j. et 45 % à 9 j. Dans le simulateur, le Culte vote en bloc sur chaque Investigateur nommé, ce qui pèse lourd à 3 Cultistes. Ces chiffres signalent une tendance ; ils ne sont pas un verdict.
3. **7 joueurs** : la variante du catalogue (4/1/1/1) coûte des points aux Investigateurs (25 % contre 30 % en 5/0/1/1, la répartition de BotC désormais par défaut).
4. **Folie limitée à l'information** : le Corrupteur s'affaiblit (effet non significatif au banc). La variante `folie_bloque` ne change presque rien (26 % contre 25 % à 7 j.).
5. **Aucune table V1 n'est validée.** L'app le signale à la composition.
6. **Simulation lente à 12 joueurs** (~0,4 s par partie). Un banc complet prend un quart d'heure.
7. **Noms des personnages d'Innsmouth et de l'Abîme** : doublons et noms à attribuer, à régler avant de les rendre jouables.

## 4. Résultats du banc (500 parties par configuration)

Rapports : `sim-output/v1/report.md` (répartitions du catalogue) et `sim-output/v1-botc/report.md` (répartitions de BotC, 7, 9 et 10 j.). Intervalles à 95 % : environ ±4 points.

| Configuration | Victoire des Investigateurs |
|---|---|
| 7 j. (5/0/1/1, BotC, par défaut) | 30 % |
| 7 j. (4/1/1/1, variante) | 25 % |
| 8 j. | 34 % |
| 9 j. (5/2/1/1, BotC) | 38 % |
| 9 j. (5/1/2/1, ancienne) | 10 % |
| 10 j. (7/0/2/1, BotC, par défaut) | 21 % |
| 10 j. (6/1/2/1, variante) | 16 % |
| 11 j. | 24 % |
| 12 j. | 26 % |
| 10 j., table « Exploration à 10 » | 32 % |
| Cthulhu imposé (7 j. / 10 j.) | 32 % / 17 % |
| Nyarlathotep imposé (7 j. / 10 j.) | 23 % / 13 % |
| Folie bloquante (7 j. / 10 j.) | 26 % / 15 % |

Rôles qui s'écartent le plus de la moyenne de leur catégorie :
- **Témoin** : +12 points. Trop fort, comme dans les versions précédentes.
- **Espion** : +5 points pour les Investigateurs. Faible côté Culte.
- **Médium, Aliéniste, Policier** : −5 points chacun. Faibles.
- **Sorcière** : −4 points. Fort côté Culte.
- **Nyarlathotep** : environ 8 points plus fort que Cthulhu.

## 5. Suites proposées, par ordre

1. ~~Décider la répartition à 9-12 joueurs~~ : fait, répartition de BotC (08/12).
2. **Valider ou corriger les arbitrages du §2**, en priorité la condition de victoire du Culte (celle des Investigateurs est validée), qui conditionne tout l'équilibrage.
3. **Améliorer le simulateur** avant de toucher aux rôles : vote du Culte moins parfait, rôles de Servant pris en compte dans le raisonnement des Investigateurs.
4. Retoucher ensuite les rôles extrêmes (Témoin, Espion, Médium, Aliéniste, Policier).
5. Recalibrer un tirage équilibré, puis confirmer des tables conseillées par taille.
6. Ouvrir Innsmouth une fois ses questions §6.2 tranchées. Il faudra décider si l'app suit les votes.
