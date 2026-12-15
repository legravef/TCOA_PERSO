# Innsmouth et l’Abîme — édition de travail

Ouvrir `index.html`. Chaque scénario dispose d’un catalogue HTML de 22 personnages, d’une fiche récapitulative A4 HTML/PDF et d’un sceau SVG. Les 24 rôles candidats distincts ont des emblèmes SVG dessinés en code. Les rôles partagés conservent leurs illustrations ; le Justicier conserve sa balance. Les icônes individuelles sont dans `emblems`, leur inventaire dans `emblems-manifest.json`.

Les textes et les listes de rôles viennent directement de `arkham_mj/src/domain/catalog.ts`. Les noms « À attribuer » et « À réattribuer » restent visibles : ils ne sont pas remplacés par des personnages inventés. Le statut WIP concerne le scénario entier, même lorsqu’il réutilise un rôle de référence d’Arkham. Aucune nouvelle mécanique n’est implémentée par ce travail visuel.

Les fichiers sont disponibles depuis les accueils Innsmouth et Abîme : bouton de découverte, fiche PDF et catalogue illustré. Les catalogues internes affichent aussi les nouveaux emblèmes. Les fiches sont publiques et n’affichent aucune composition de partie.

Depuis la racine du projet :

```powershell
node documentation_finale/build-wip.mts
$env:PLAYWRIGHT_MODULE='C:\Users\flegrave\AppData\Local\npm-cache\_npx\e41f203b7505f1fb\node_modules\playwright'
node documentation_finale/render-wip.cjs
```

Le rendu vérifie les 22 rôles, les images et la place disponible avant l’export PDF ; il copie ensuite les livrables dans `arkham_mj/public/scenarios-wip`. Le dossier `controle` contient les captures réelles et le rapport. Imprimer en A4 à 100 %.
