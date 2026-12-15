Application du meneur de jeu de **The Cult of Arkham V1** (Vite + React 19 + TypeScript strict + Tailwind 4 + Zustand + Vitest), sans backend : l'état vit dans localStorage.

Règles : `../the-cult-of-arkham-catalogue-fondateur.md` (catalogue fondateur : 3 scénarios de 22 personnages, 47 rôles distincts, 7 à 12 joueurs).
Seul le scénario **Les Ombres d'Arkham** est jouable. *Le Secret d'Innsmouth* et *L'Abîme* sont consultables mais marqués « En conception ».
Décisions et réserves : `IMPLEMENTATION_V1_DECISIONS.md` (V1) et `ARKHAM_V1_1_AUDIT.md` (V1.1 : état réel, variantes, contrôles, décisions ouvertes).
Calibrage du simulateur : `ETALON_TROUBLE_BREWING.md` (mêmes bots sur Trouble Brewing ; document interne, à ne pas publier).
La version précédente (V0.7, 7-8 joueurs) est archivée dans `../archive/arkham_mj_v07/`.

```
src/domain/catalog.ts   47 rôles (reference / candidate) + versions de variante, réserve R&D, scripts,
                        variantes et préréglages A/B/C/D, répartitions 7-12 (celles de BotC), 8 tables toutes faites déclinées de 7 à 12 joueurs
src/domain/engine/      moteur pur : setup (composition, variantes, alertes), night (nuit guidée, Folie, protection,
                        garde à vue, Cthulhu, Voué, déguisement, Témoin ancré, Justicier), day (exorcisme),
                        judgment (exécution, Hypnotiseur, Lié, Justicier), helpers (apparences, victoire)
src/domain/playtest.ts  export de playtest anonymisé (JSON) et fiche de débrief (Markdown)
src/state/              store Zustand + persistance (clés arkham1:, reprise, annulation, import/export)
src/ui/                 écrans (screens/) et composants (components/) : table circulaire, jetons, fiches de rôle
src/sim/                simulateur (bras dans src/sim/cli.ts : tailles, variantes V1.1 appariées, contrôles)
src/sim/tb/             étalon interne : moteur Trouble Brewing (22 rôles), pour calibrer les bots (ne pas publier)
src/audit/              auditeur statique des compositions (énumération exhaustive, avertissements non bloquants)
src/dev/preview.ts      ?preview=setup|setupv11|night1|vow|night2|anchor2|retry|day|victory|end|summary
```

## Lancer / tester
```
npm install
npm run dev        # http://localhost:5173
npx vitest run     # tests (moteur, variantes, catalogue, export, auditeur, UI, simulateur)
npm run build      # typecheck + build
npm run lint
npm run audit      # rapport : sim-output/audit/report.md (+ report.json), ~10 s
npm run sim -- --games 500 --arms a7,a10 --out sim-output/x
npm run sim -- --games 500 --seed arkham-v11 --arms pA7,pB7,pC7,pD7 --out sim-output/v11   # préréglages appariés
npm run sim -- --games 500 --arms a7,cNoGood7,cNoServ7,cDiscret7 --out sim-output/ctl      # contrôles
npm run sim -- replay --arm a7 --index 12 --seed arkham-v11                                 # trace d'une partie
npm run sim:tb -- --games 500 --out sim-output/tb                                           # étalon Trouble Brewing, 7-12 j.
npm run sim:tb -- replay --arm tb10 --index 3                                               # trace d'une partie TB
```

## Versions des règles
- **V1 (A, par défaut)** : les 22 personnages de référence. Aucune variante n'est active sans choix explicite du MJ.
- **Variantes V1.1** (choisies à l'étape Composition, ligne « Règles ») :
  - **B · Témoin ancré** : le Témoin observe chaque nuit le même emplacement, qu'il peut changer une fois.
  - **C · Justicier** : remplace l'Aliéniste. Il désigne un joueur chaque nuit ; s'il est exécuté le lendemain, il apprend son rôle exact. L'usage n'est consommé qu'à ce moment.
  - **D · V1.1 candidate** : B + C.
  - `folie_bloque` (simulateur seulement) : la Folie bloque aussi les actions.
- Une variante est un **échange de rôle** (`VARIANTS` dans `catalog.ts`) : fiches, moteur, aide MJ, sauvegardes et simulateur utilisent la même version du pouvoir. Les joueurs doivent voir la liste exacte (« Liste à montrer aux joueurs »).
- **Revenir à la V1** : choisir « A · V1 de référence » à la composition (les rôles échangés reviennent d'eux-mêmes). Une partie en cours garde ses règles. Pour retirer une variante du code : supprimer son entrée dans `VARIANTS` et son rôle de variante ; la V1 n'en dépend pas.

## Déroulé d'une partie
1. Accueil → « Nouvelle partie » (ou « Mode test MJ » : composition tirée au hasard sur Arkham).
2. Joueurs (7 à 12 ; on glisse un joueur vers une autre place du cercle, ou on touche deux joueurs pour les échanger, pour reproduire la vraie table) → scénario → règles (A par défaut) → composition (une des 8 tables toutes faites, avec le nombre de joueurs conseillé, « au hasard » ou à la main, avec les alertes) → attribution → révélation → bluffs → départ.
3. **Nuit guidée** : l'app appelle chaque personnage dans l'ordre de nuit, dit au MJ quoi demander, fait toucher la cible sur la table et affiche la réponse à donner. Elle passe d'elle-même au réveil suivant dès que l'écran montré au joueur est masqué. Si plusieurs réponses sont vraies, ou si le joueur est frappé de Folie, le MJ choisit parmi les réponses possibles.
4. Aube : morts de la nuit, garde à vue éventuelle. Jour : exorcisme (protocole public), rappel du Fanatique, puis résultat du jour : qui a été exécuté (l'app ne suit pas les votes). Avant de confirmer, l'app signale l'Hypnotiseur, le Lié et la lecture du Justicier.
5. Fin : grimoire dévoilé, bilan nuit par nuit, export facultatif **Données de playtest** (JSON anonymisé : sièges S1, S2…) et **Fiche de débrief** (Markdown, 6 questions). Rien n'est envoyé nulle part.

## Règles de jour (vérifiées dans le code)
- Exécution : le joueur qui a le plus de voix, s'il atteint au moins la moitié des vivants (arrondie au-dessus). Égalité : personne. Une exécution par jour au plus ; le village peut choisir de n'exécuter personne.
- Un mort garde **un** vote fantôme pour le reste de la partie (le MJ le coche quand il est utilisé).
- Morts simultanées : le Lié meurt avec l'exécuté, puis la victoire est vérifiée une seule fois. La mort du Grand Prêtre l'emporte toujours (elle est testée avant le compte des survivants).

## Règles d'arbitrage retenues (propositions, voir les documents de décisions)
- **Folie** : fausse seulement les **informations** reçues.
- **Apparences** : Sang-Maudit, puis Sorcière, puis Nyarlathotep. Le Grand Prêtre apparaît toujours Investigateur au Fanatique.
- **Effets de nuit** : ils durent jusqu'à la nuit suivante et cessent si leur source meurt.
- **Cthulhu** : second choix si sa cible est protégée ou en garde à vue ; passer ne consomme pas l'usage.
- **Policier** : se réveille en premier ; un joueur en garde à vue n'agit pas et ne peut pas être tué.
- **Lié** : il meurt seulement si son lien meurt **exécuté** (pas pour une mort de nuit).
- **Hypnotiseur** : le joueur hypnotisé survit à son exécution, ce qui consomme l'usage.
- **Victoire** : Investigateurs dès que le Grand Prêtre meurt (validé) ; Culte s'il n'y a plus d'Investigateur vivant ou s'il reste 2 vivants au plus (à valider).

## Limites
- Le simulateur décrit des bots, pas des humains : ses taux de victoire servent à comparer des règles entre elles, à stratégie égale.
- L'auditeur ne prédit aucune victoire : il signale des risques structurels selon des heuristiques modifiables (`src/audit/audit.ts`).
- Quelques parties réelles ne mesurent pas un équilibre : elles servent à trouver des rôles sans intérêt, des certitudes trop précoces et des incidents.
