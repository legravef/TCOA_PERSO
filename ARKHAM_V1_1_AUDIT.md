# The Cult of Arkham · audit et travaux V1.1

8 décembre 2026. Réponse au brief « Stabilisation et équilibrage V1.1 ». Ce document sépare l'**état réel** du code, les **choix effectués** (réversibles), les **mesures** et les **décisions qui restent au concepteur**.
Rien n'a été déployé ni publié. Aucune API payante n'a été appelée. La V1 reste la règle par défaut.

## 1. Résumé

| Priorité | Travail | État |
|---|---|---|
| P0 | Lecture du dépôt, vérification des règles de victoire et de vote | Fait, test dédié ajouté |
| P1 | Export de playtest et fiche de débrief | Fait (fin de partie, facultatif, anonymisé) |
| P1 | Variantes Témoin ancré et Justicier, préréglages A/B/C/D | Fait, V1 intacte par défaut |
| P1-P2 | Auditeur statique des compositions | Fait (`npm run audit`, 937 728 compositions en ~8 s) |
| P2 | Contrôles du simulateur, traces | Fait (4 contrôles, 10 traces) |
| P3 | Nombre de Marqués variable, espace des mondes possibles | Non commencé (étude seulement, sur validation) |

Tests : **73 passent** (51 avant). Typage, lint et build : propres.

## 2. État réel et écarts avec le brief

**Écarts entre le brief et le code (le code fait foi) :**
- **Répartitions** : le brief reprend les anciennes valeurs du catalogue (7 : 4/1/1/1, 9 : 5/1/2/1, 10 : 6/1/2/1) et l'ancien tableau de résultats (9 joueurs = 10 %). Depuis le 08/12, l'app applique la **répartition de BotC** : 5/0/1/1, 5/1/1/1, 5/2/1/1, 7/0/2/1, 7/1/2/1, 7/2/2/1. Les variantes du catalogue à 7 et 10 restent admises en composition manuelle. Les alternatives du brief à 2 méchants jusqu'à 11 joueurs n'ont pas été implémentées : à comparer seulement quand les bots seront corrigés (§5).
- **Justicier** : il existait déjà dans le catalogue comme candidat d'Innsmouth et de l'Abîme (« rôle **apparent** », personnage « À attribuer »). Il est fusionné en un seul rôle : version du brief (« rôle **exact** », déguisements ignorés), personnage **Elihu Whipple** (*La Maison maudite*, unique dans le catalogue), toujours listé dans Innsmouth et l'Abîme.
- **Témoin V1** : le code permet au Témoin de se choisir lui-même (« un joueur vivant »). La variante exige une ancre autre que soi, comme le propose le brief.

**Défaut corrigé au passage** : la clé d'illustration `art` du catalogue n'était jamais lue (`roleArt`). Les rôles qui partagent une illustration (Témoin ancré, et les candidats d'Innsmouth et de l'Abîme) affichaient un monogramme.

## 3. Règles verrouillées

| Règle | Statut | Où |
|---|---|---|
| Mort du Grand Prêtre = victoire des Investigateurs | **Validé**. Testée avant le compte des survivants : elle l'emporte même si une résolution simultanée (Lié) ramène la table à 2 vivants. Test : Grand Prêtre exécuté avec 2 Servants vivants | `evaluateVictory`, `arkham.test.ts` |
| Culte : plus d'Investigateur vivant, ou 2 vivants au plus | **Proposition**, non validée | idem |
| Parité | **Non implémentée**. À 10 joueurs avec 3 méchants, 4 morts d'innocents suffiraient : à comparer seulement comme variante | — |
| Exécution | Le plus de voix, au moins la moitié des vivants (arrondie au-dessus) ; égalité = personne ; une exécution par jour au plus ; droit de n'exécuter personne | `judgment.ts` |
| Votes des morts | Un vote fantôme par mort pour le reste de la partie, coché par le MJ | idem |
| Pas de suivi nominatif des votes | **Validé** : l'app enregistre seulement l'exécuté (ou personne). Les votes détaillés n'existent que dans le simulateur | `recordDayResult` |
| Folie | Fausse seulement l'information (référence V1). Variante `folie_bloque` au simulateur | `helpers.ts` |

Remarque sur les fins de partie : dans le simulateur, « plus d'Investigateur vivant » couvre surtout des cas où il ne reste que 2 Cultistes. Cette condition n'a d'effet propre qu'à partir de 10 joueurs (3 Cultistes vivants et aucun innocent).

## 4. Variantes V1.1

**Architecture** : une variante est un **échange de rôle** déclaré dans `VARIANTS` (`catalog.ts`) : `temoin_ancre` échange `ammi` contre `ammi_ancre`, et `justicier` échange `willett` contre `justicier`. Les fiches, le moteur, l'aide MJ, les sauvegardes et le simulateur lisent tous le même rôle : impossible d'avoir deux versions d'un pouvoir en même temps. Les préréglages A (V1), B (Témoin ancré), C (Justicier) et D (les deux) se choisissent à l'étape Composition. Le bandeau rappelle d'annoncer la variante et de montrer la liste exacte aux joueurs. Revenir à A rétablit les rôles V1.

### Témoin ancré (B)
- **N1** : choix obligatoire d'un autre joueur vivant, dont l'emplacement devient l'ancre.
- **Nuits suivantes** : « Ne fait rien » garde l'ancre et donne quand même la lecture. Désigner un autre joueur vivant change l'ancre, **une fois**, avant la lecture de la nuit. Une fois ce changement consommé, la nuit n'a plus de choix.
- **L'ancre est une place** : si le joueur observé meurt, ses voisins vivants sont recalculés sans lui. S'il reste moins de deux voisins distincts, seuls ceux qui existent sont évalués.
- Apparences, Folie, garde à vue et ordre de nuit : comme le Témoin V1. Le Guetteur voit l'ancre comme cible chaque nuit, ce qui reste cohérent avec la V1. Aucun faux suspect n'a été ajouté.
- **Tests** : N1, ancre gardée, changement unique, mort d'un voisin, mort de l'ancre, échange de rôle dans les deux sens. Le moteur gère aussi la résurrection et la reprise d'une sauvegarde : l'état tient dans `game.anchor`, sérialisé avec la partie.

### Justicier (C), à la place de l'Aliéniste
- **Pourquoi retirer l'Aliéniste** : le Corrupteur est la seule source de Folie d'Arkham. L'auditeur montre qu'à 7-9 joueurs, l'Aliéniste n'a **aucune cible possible dans 31 % des compositions où il figure**. Il reste disponible dans Innsmouth.
- **Choix retenu** (le brief laissait la question ouverte) : le Justicier désigne un autre joueur vivant **chaque nuit**, sans coût. L'usage n'est consommé que s'il est **réellement exécuté** le lendemain. Il n'y a donc pas d'activation perdue : c'est la cause de frustration identifiée par le brief.
- Exécution empêchée (Hypnotiseur), mort de nuit, mort du Lié : rien ne se déclenche. Une cible morte entre-temps reste lisible. Le rôle exact ignore les déguisements, mais la Folie permet au MJ de répondre faux. L'information est privée, et l'app l'affiche au MJ **avant** qu'il confirme l'exécution, comme pour l'Hypnotiseur et le Lié.
- **Tests** : déclenchement, sans désignation, désignation trop ancienne, exécution empêchée, Folie.

## 5. Simulateur : contrôles et variantes

500 parties par configuration, graine `arkham-v11`, rapport complet dans `sim-output/v11-variantes/report.md`, intervalle à 95 % d'environ ±4 points. Les variantes et les contrôles jouent **les mêmes compositions** que leur référence (même graine, rôle échangé près) : la comparaison est appariée.

### Contrôles (ce que mesurent vraiment les bots)

| Contrôle | 7 joueurs | 10 joueurs | Lecture |
|---|---|---|---|
| Référence (Culte « malin ») | 28 % | 23 % | — |
| Pouvoirs des Investigateurs désactivés | **8 %** | **1 %** | Les bots exploitent bien l'information : les pouvoirs du Bien valent environ 20 points |
| Pouvoirs des Servants désactivés | 37 % | 34 % | Les Servants valent environ 10 points |
| Culte discret (vote 40 % au lieu de 85 %) | 36 % | 33 % | Le vote en bloc pèse environ 10 points : c'est un biais du bot, pas une règle |
| Informations fiables (Cthulhu, ni Folie ni camp apparent, MJ honnête), contre Cthulhu imposé | 46 % contre 37 % | 37 % contre 26 % | La falsification vaut environ 10 points |

**Interprétation** : la ville dépend fortement de ses pouvoirs, ce qui est sain. Le vote en bloc du Culte explique une partie de l'écart (environ 10 points), mais pas tout : même avec un Culte discret, 10 joueurs restent à 33 %. Les bots innocents exécutent beaucoup d'innocents (environ 80 % des exécutions), ce qu'aucun réglage de rôle ne doit compenser. Conformément au brief, aucun personnage n'a été modifié pour corriger les bots.

> **Mise à jour du 8 décembre (étalon)** : simulé avec les mêmes bots, Trouble Brewing fait jeu égal avec Arkham de 7 à 9 joueurs (30-38 %) et sort plus bas de 10 à 12 joueurs (16-22 %, contre 23-28 % pour Arkham). Les scores bas à grande table viennent donc des bots, pas d'Arkham. Voir `ETALON_TROUBLE_BREWING.md`.

### Variantes

| Configuration (appariée) | 7 joueurs | 10 joueurs |
|---|---|---|
| Préréglages A / B / C / D | 32 / 27 / 31 / 31 % | 21 / 18 / 21 / 18 % |
| Témoin toujours en jeu : V1 / ancré | 41 / 37 % | 25 / 25 % |
| Aliéniste / Justicier toujours en jeu | 27 / 23 % | 22 / 23 % |

- **Témoin ancré** : nerf modéré, environ −4 points à 7 joueurs, rien de mesurable à 10. Le Témoin V1 reste le rôle le plus influent (+9 points quand il est présent à 7). La version ancrée réduit cet écart sans rendre le rôle inutile, ce qui va dans le sens visé.
- **Justicier** : presque neutre par rapport à l'Aliéniste (−4 à +1 point, dans le bruit). Il se déclenche dans **41 à 47 %** des parties où il figure, mais les bots ne cherchent jamais à se faire exécuter : son intérêt principal (bluffer, attirer l'exécution) n'est pas simulé. Ce chiffre est donc un plancher.
- Les 4 préréglages restent dans la marge d'incertitude les uns des autres : **aucune variante ne déséquilibre le jeu au banc**. Le choix doit se faire sur le plaisir de jeu, en vraie partie.

**Traces** : 10 parties détaillées (5 gagnées par chaque camp, V1 à 7 joueurs) dans `sim-output/v11-variantes/traces/`. Exemple typique de défaite des Investigateurs : deux innocents exécutés sur des indices faibles, puis égalité à 3 vivants (personne n'est exécuté), et le Culte gagne la nuit suivante.

## 6. Auditeur statique

`npm run audit` énumère toutes les compositions légales, de 7 à 12 joueurs, pour chaque répartition et chaque préréglage. Il écrit `sim-output/audit/report.md` et `report.json`. Les heuristiques sont documentées dans le rapport et modifiables dans `src/audit/audit.ts`. Aucun avertissement n'est bloquant, et rien n'apparaît sur les fiches des joueurs.

**Constats principaux :**

| Constat | 7-9 joueurs (V1) | 10-12 joueurs (V1) |
|---|---|---|
| Moins de 2 rôles d'information récurrente | **42 %** des compositions (64 % avec le Justicier) | 15 à 27 % (36 à 50 % avec le Justicier) |
| Aucune source mécanique de faux | 13 à 25 % | 4 à 8 % |
| 3 protections ou plus (Veilleur, Réanimateur, Leurre, Policier, Hypnotiseur) | 15 à 26 % | **50 à 64 %** |
| Espion + Cthulhu sans falsification | 6 à 13 % | 4 à 8 % |
| Bluffs « à événement » (Exorciste, Policier, Réanimateur) parmi les Investigateurs absents | 25 % | 25 % |

- **L'information est rare à petite table.** Arkham n'a que 4 rôles d'information récurrente sur 12 Investigateurs, dont l'Aliéniste, qui n'en est presque pas un. Le Justicier remplace un rôle d'information nominale par un rôle de sacrifice, ce qui accentue cette rareté. Le tirage « Au hasard » de l'app évite déjà les compositions signalées quand il le peut ; la composition manuelle les affiche en avertissement. **À observer en playtest** : la ville joue-t-elle à l'aveugle à 7 joueurs ?
- **Les protections s'accumulent à grande table** : risque de parties longues. À observer aussi.
- **Occasions garanties d'exécuter le Grand Prêtre** (pire cas : un innocent exécuté chaque jour, un meurtre par nuit) : 3 journées à 7-8 joueurs, 4 à 9-10, 5 à 11-12, plus une par mort évitée.

## 7. Export de playtest

En fin de partie, un bloc facultatif propose **Données de playtest** (JSON) et **Fiche de débrief** (Markdown, avec les 6 questions du brief). Une zone de notes repliée est disponible. Les données sont anonymisées : les noms sont remplacés par des sièges (S1, S2…) jusque dans les réponses et les résumés, et un test le vérifie. Elles contiennent la version des règles, la composition, les bluffs, chaque réveil avec la vérité et la réponse donnée, les morts et leur cause, les exécutions, les décisions du MJ, le résultat et la durée. Rien n'est envoyé : le fichier est téléchargé sur l'appareil. **Aucune saisie supplémentaire n'est obligatoire.**

Protocole conseillé : une partie V1 de référence, puis D (ou B et C séparément), même groupe, même MJ. Chercher les rôles sans intérêt, les certitudes trop précoces et les incidents, pas un taux de victoire.

## 8. Recommandations

1. **Jouer.** Deux ou trois parties réelles, exportées, apporteront plus que de nouvelles simulations.
2. **Préréglage pour le premier playtest** : la V1 (A), puis **D**. Les deux changements sont neutres au banc, et leur intérêt est qualitatif : un Témoin moins balayeur, un innocent qui a une raison de bluffer.
3. **Simulateur** : faire voter le Culte moins parfaitement, et rendre les Investigateurs sensibles aux votes groupés, avant toute comparaison de répartitions à 3 méchants. Les alternatives du brief à 10-12 joueurs attendront.
4. **Information à petite table** : si le playtest confirme une ville aveugle à 7 joueurs, l'étudier au niveau du catalogue (un rôle d'information récurrente de plus parmi les 12 ?), pas par une règle de composition cachée.
5. **P3 (Marqués variables, mondes possibles)** : à garder en étude.

## 9. Décisions demandées au concepteur

1. **Condition de victoire du Culte** : garder « 2 vivants au plus » (BotC), ou étudier la parité en variante ?
2. **Justicier** : la version retenue (désignation libre chaque nuit, usage consommé seulement à l'exécution) te convient-elle ?
3. **Témoin V1** : interdire aussi de se choisir soi-même, comme dans la variante ?
4. **Premier playtest** : A puis D, comme recommandé ?

## 10. Fichiers modifiés ou ajoutés

- **Moteur et catalogue** : `src/domain/types.ts`, `src/domain/catalog.ts` (variantes, préréglages, Témoin ancré, Justicier fusionné), `src/domain/engine/setup.ts` (`setVariants`, scripts et compositions selon les variantes), `src/domain/engine/night.ts`, `src/domain/engine/judgment.ts` (`justiceReading`).
- **Nouveaux modules** : `src/domain/playtest.ts`, `src/audit/audit.ts`, `src/audit/cli.ts` (script `npm run audit`).
- **Interface** : `SetupScreen` (ligne « Règles »), `NightScreen` (lecture du Témoin qui garde son ancre), `DayScreen` (lecture du Justicier avant confirmation), `PlayerView`, `EndScreen` (bloc playtest), `art.ts` (clé d'illustration), `dev/preview.ts` (états `setupv11`, `anchor2`).
- **Simulateur** : `src/sim/run.ts` (variantes, contrôles, compositions appariées), `src/sim/cli.ts` (bras `p*`, `t*`, `j*`, `c*`).
- **Tests** : `arkham.test.ts`, `catalog.test.ts`, `playtest.test.ts`, `audit.test.ts`, `sim.test.ts`.
- **Documentation** : `README.md`, ce document.
