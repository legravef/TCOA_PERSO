# Étalon Trouble Brewing · comparaison avec Arkham

8 décembre 2026. Document interne. Trouble Brewing appartient à The Pandemonium Institute : il sert ici seulement de référence de calibrage pour le simulateur, et ce document ne doit pas être publié.

## En bref

- **Avec les mêmes bots, Arkham et Trouble Brewing sortent au même niveau de 7 à 9 joueurs** (écart de 2 points au plus), et les contrôles réagissent presque à l'identique. Les 32 à 39 % de victoires des Investigateurs ne trahissent donc pas un Culte trop fort : c'est le score que nos bots donnent à un jeu reconnu comme jouable des deux côtés.
- **De 10 à 12 joueurs, Arkham est plus favorable à la ville que Trouble Brewing** (+5 à +7 points). La chute à 10 joueurs touche les deux jeux : elle vient surtout des bots, qui gèrent mal 3 méchants, pas d'Arkham.
- **Les bots retrouvent les effets les plus connus de Trouble Brewing** (Voyante et Empathe en tête, Ivrogne pénalisant), **mais pas tous**. Ils sous-estiment les confirmations (Vierge, Croque-mort), la recherche des Sbires (Enquêteur) et l'avantage d'information du Mal (Espion). Les rôles d'Arkham du même type sont sous-estimés de la même façon (Médium, Explorateur, Policier, Espion).
- **Rapport à ta cible** (un Culte légèrement avantagé, à cause de la charge mentale du bluff) : si Trouble Brewing est équilibré pour des humains, Arkham est dans la cible de 7 à 9 joueurs, et un peu plus favorable à la ville que la référence de 10 à 12. Aucune correction n'est nécessaire pour autant.

## Méthode

- **Moteur** : Trouble Brewing complet dans le simulateur (`src/sim/tb/`, 22 rôles, répartition officielle, 30 tests).
- **Bots identiques** à ceux d'Arkham : mêmes réglages (bruit, ouverture, attention, effet de groupe, vote du Culte à 85 %), même raisonnement sur les mondes possibles, même façon de mentir (un monde inventé raconté par tout le Mal), mêmes règles de nomination et de vote. J'ai ajouté seulement ce qu'exige Trouble Brewing :
  - le Bien teste la Vierge, ménage le Saint et protège un Maire de confiance ;
  - le Pourfendeur tire ;
  - l'Imp peut passer son rôle à un Sbire.
- **Conteur simulé** : il ment 3 fois sur 4 à l'Ivrogne et à l'empoisonné, comme le MJ d'Arkham face à la Folie. Le Reclus et l'Espion trompent 1 fois sur 2.
- **Banc** : 1 000 parties par configuration, graine `etalon`, intervalle à 95 % d'environ ±3 points. Données dans `sim-output/etalon-tb/` et `sim-output/etalon-arkham/`.
- **Corrections apportées aux bots avant le banc**, toutes trouvées en lisant des parties :
  - ils ignoraient un Ivrogne révélé par le Croque-mort ;
  - ils exploitaient mal la Lavandière et la Bibliothécaire ;
  - ils exécutaient des Saints par effet de groupe ;
  - le Pourfendeur tirait trop tard ;
  - ils se nommaient eux-mêmes ;
  - ils sacrifiaient un Villageois précieux pour tester la Vierge.

  Je n'ai pas réglé les bots pour retrouver les effets connus : le test n'aurait plus de sens.

## Résultats

### Victoire de la ville, par taille

| Joueurs | Trouble Brewing | Arkham | Écart |
|---|---|---|---|
| 7 | 30,5 % | 32,2 % | +2 |
| 8 | 34,1 % | 34,5 % | 0 |
| 9 | 38,5 % | 38,7 % | 0 |
| 10 | 15,7 % | 23,0 % | **+7** |
| 11 | 19,9 % | 25,0 % | **+5** |
| 12 | 22,1 % | 27,7 % | **+6** |

Les durées sont comparables : 3,6 à 6,7 nuits pour Trouble Brewing, 3,8 à 6,4 pour Arkham. Dans les deux jeux, 75 à 88 % des exécutés sont innocents.

### Contrôles

| Contrôle | Trouble Brewing 7 j. | Arkham 7 j. | Trouble Brewing 10 j. | Arkham 10 j. |
|---|---|---|---|---|
| Référence | 30,5 % | 32,2 % | 15,7 % | 23,0 % |
| Pouvoirs de la ville désactivés | 9,0 % | 10,0 % | 3,5 % | 1,9 % |
| Mal discret au vote (40 % au lieu de 85 %) | 37,6 % (+7) | 39,6 % (+7) | 26,8 % (+11) | 36,2 % (+13) |
| Information fiable (conteur honnête)¹ | 34,5 % (+4) | 40,8 % | 21,0 % (+5) | 32,9 % |
| Ville débutante | 22,5 % | 22,4 % | 10,7 % | — |
| Ville aguerrie | 48,1 % | 47,4 % | 32,1 % | — |
| Mal débutant | 53,9 % | 59,9 % | 41,6 % | — |

¹ Le contrôle d'Arkham impose aussi le Prêtre de Cthulhu. Comparé au banc où Cthulhu est imposé (37 % à 7 joueurs, 26 % à 10), il rapporte environ +4 et +7 points, comme dans Trouble Brewing.

**Lecture** : les deux jeux réagissent de la même façon aux mêmes leviers. Sans pouvoirs, la ville s'effondre. Le vote en bloc du Mal coûte 7 à 13 points. La désinformation en coûte 4 à 7. Les profils de joueurs déplacent les résultats de la même quantité dans les deux jeux. Le simulateur mesure donc la même chose dans Arkham et dans Trouble Brewing, ce qui rend la comparaison légitime.

### Vérification : les bots retrouvent-ils les effets connus de Trouble Brewing ?

Effet de chaque rôle comparé au rôle moyen de sa catégorie, à composition égale, sur 6 000 parties (* = écart significatif) :

| Rôle | Effet mesuré | Réputation à la table | Verdict |
|---|---|---|---|
| Voyante | +10 * | parmi les meilleurs Villageois | ✓ |
| Empathe | +10 * | parmi les meilleurs Villageois | ✓ |
| Lavandière, Bibliothécaire, Moine | +1 à +2 | utiles, modestes | ✓ |
| Ivrogne | −4 * | l'Étranger le plus pénalisant | ✓ |
| Majordome, Reclus | −2 à −3 | pénalisants, modérément | ✓ |
| Femme écarlate | −4 (non significatif) | forte pour le Mal | ✓ (tendance) |
| Saint | +9 * | un risque pour la ville | ✗ (les bots ne l'exécutent presque jamais) |
| Vierge | −5 * | plutôt une aide (confirmations) | ✗ |
| Enquêteur | −7 * | une aide (trouve un Sbire) | ✗ |
| Croque-mort | −4 * | une aide | ✗ |
| Espion | +8 * | un des Sbires les plus forts | ✗ |
| Baron | non mesurable | pénalisant pour la ville | — (lié au nombre d'Étrangers) |

**Ce qui marche** : les bots exploitent bien l'information qui répond directement à « qui est le Démon ? » (Empathe, Voyante), et ils souffrent des faux renseignements (Ivrogne).

**Leurs angles morts** :
- **les confirmations** (« ce joueur est Bon » : Vierge, Croque-mort) ;
- **la recherche des Sbires** (Enquêteur) : le soupçon des bots vise le Démon ;
- **l'avantage d'information du Mal** : l'Espion ne sert aux bots qu'à choisir leurs victimes, alors qu'un humain construit tout son bluff avec le grimoire.

**Les mêmes angles morts se voient dans Arkham** :

| Rôle d'Arkham | Effet mesuré | Équivalent dans Trouble Brewing |
|---|---|---|
| Témoin | +13 | Empathe (+10) |
| Médium | −5 | Croque-mort (−4) |
| Explorateur | −4 | rôle à usage unique, sous-estimé |
| Policier | −7 | protection, comme le Soldat (−5) |
| Espion (Suydam) | +6 | Espion (+8) |

Ces rôles ne sont donc pas forcément faibles : les bots les sous-estiment, dans les deux jeux.

## Ce que ça change pour Arkham

1. **L'équilibre général est validé par l'étalon.** De 7 à 9 joueurs, Arkham est équilibré comme Trouble Brewing. À 10-12 joueurs, il est un peu plus favorable à la ville que la référence. Les chiffres bruts du banc (23 à 28 % à 10-12 joueurs) ne signifient pas que le Culte domine.
2. **Ta cible est atteinte, au moins de 7 à 9 joueurs.** Si tu veux qu'Arkham reste aussi exigeant pour la ville que Trouble Brewing à 10-12 joueurs, il y a environ 5 points de marge en faveur du Culte. Ce n'est pas nécessaire : l'écart vient en partie des bots, qui ratent des outils de Trouble Brewing plus présents à grande table (Vierge, Enquêteur, Croque-mort).
3. **Les effets rôle par rôle sont à prendre avec recul.** À l'aune de l'Empathe, le Témoin (+13) est fort sans sortir des normes de Trouble Brewing : la variante ancrée reste une option, pas une nécessité. Les rôles d'Arkham que les bots jugent faibles (Policier, Médium, Explorateur, Aliéniste) appartiennent aux familles qu'ils sous-estiment : il ne faut pas les renforcer sur la seule foi du simulateur. Les parties réelles trancheront.
4. **Nouvelle façon de lire le banc** : citer l'écart à l'étalon à taille égale, plutôt que l'écart à 50 %.

## Limites

- Ce sont des bots : le banc compare des règles entre elles, il ne mesure ni le plaisir de jeu ni la qualité des bluffs humains.
- La réputation de Trouble Brewing est qualitative : le jeu se joue bien des deux côtés, avec un avantage au Bien chez les débutants. Aucun taux officiel n'est publié à ma connaissance.
- Conventions communes aux deux simulations : les morts ne parlent plus (sauf le Gardien des corbeaux, dont le pouvoir n'existe qu'à sa mort). Le conteur ne fait aucun choix tactique fin, et il n'y a pas de voyageurs.
- Les réglages du conteur de Trouble Brewing (Reclus, Espion, Maire) sont des choix raisonnables, pas des données. Le contrôle « conteur honnête » borne leur effet à environ 5 points.

## Pistes

- **Corriger les angles morts dans les deux jeux à la fois** : valoriser les joueurs confirmés Bons, chercher aussi les Sbires, et faire construire au Mal ses bluffs à partir de l'Espion. L'étalon dira si les effets de Trouble Brewing se remettent dans le bon sens. Si c'est le cas, on pourra faire davantage confiance aux mesures rôle par rôle d'Arkham.
- Refaire le comparatif après chaque changement important des bots, avec la même graine.

## Commandes et fichiers

```
npm run sim:tb -- --games 1000 --seed etalon --out sim-output/etalon-tb
npm run sim -- --games 1000 --seed etalon --arms a7,a8,a9,a10,a11,a12 --out sim-output/etalon-arkham
npm run sim:tb -- replay --arm tb10 --index 3 --seed etalon
```

`src/sim/tb/roles.ts` (rôles, ordre de nuit, répartition), `engine.ts` (règles et conteur), `model.ts` (déduction), `run.ts` (bots), `cli.ts` (banc), `tb.test.ts` (30 tests).
