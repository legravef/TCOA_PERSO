/**
 * Auditeur statique des compositions d'Arkham (brief V1.1, §6).
 *
 *   npm run audit -- [--out sim-output/audit] [--presets A,D]
 *
 * Écrit report.md (lisible) et report.json (complet). Ne prédit aucune chance de victoire.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { PLAYER_COUNTS, PRESETS, getRole } from '@/domain/catalog'
import { DEPENDENCIES, FAMILIES, HARD_BLUFFS, PUBLIC_EVENTS, SYNERGIES, auditAll, guaranteedDays, type ConfigReport } from './audit'

const argv = process.argv.slice(2)
const opt = (k: string) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined }
const out = opt('out') ?? 'sim-output/audit'
const presets = (opt('presets') ?? PRESETS.map((p) => p.id).join(',')).split(',')

const t0 = Date.now()
const reports = auditAll(presets)
const pct = (x: number) => `${Math.round(100 * x)} %`
const names = (ids: readonly string[]) => ids.map((id) => getRole(id)?.name ?? id).join(', ')

const md: string[] = [
  '# Auditeur statique des compositions · Les Ombres d’Arkham',
  '',
  `${new Date().toLocaleString('fr-FR')} · ${reports.reduce((a, r) => a + r.sets, 0).toLocaleString('fr-FR')} compositions énumérées en ${((Date.now() - t0) / 1000).toFixed(1)} s · préréglages ${presets.join(', ')}.`,
  '',
  'Énumération exhaustive des **ensembles de rôles** légaux (pas des placements ni des décisions). Chaque signal est un avertissement non bloquant, fondé sur les hypothèses listées en fin de rapport. **Aucune prédiction de victoire.** Reproduire : `npm run audit`.',
  '',
  '## Vue d’ensemble',
  '',
  '| Joueurs | Répartition | Règles | Compositions | Info récurrente (min/méd/max) | Sources de faux (min/méd/max) | Bluffs « à événement » | Signal le plus fréquent |',
  '|---|---|---|---|---|---|---|---|',
  ...reports.map((r) => `| ${r.players} | ${r.distribution} | ${r.preset.split(' · ')[0]} | ${r.sets.toLocaleString('fr-FR')} | ${r.recurring.min}/${r.recurring.median}/${r.recurring.max} | ${r.falsifiers.min}/${r.falsifiers.median}/${r.falsifiers.max} | ${pct(r.hardBluffShare)} | ${r.flags[0] ? `${r.flags[0].text.split(' :')[0]} (${pct(r.flags[0].share)})` : '—'} |`),
  '',
  '## Occasions garanties d’exécuter le Grand Prêtre',
  '',
  'Pire cas pour la ville : un innocent exécuté chaque jour, un meurtre réussi chaque nuit dès la nuit 2, aucune protection. Chaque mort évitée ajoute au plus une journée.',
  '',
  '| Joueurs | Journées garanties | Avec 1 mort évitée | Avec 2 |',
  '|---|---|---|---|',
  ...PLAYER_COUNTS.map((n) => `| ${n} | ${guaranteedDays(n)} | ${guaranteedDays(n, 1)} | ${guaranteedDays(n, 2)} |`),
  '',
  '## Détail par configuration',
  '',
]
for (const r of reports) {
  md.push(`### ${r.players} joueurs · ${r.distribution} · ${r.preset}`, '')
  md.push(`${r.sets.toLocaleString('fr-FR')} compositions.`, '')
  md.push('| Signal | Part des compositions |', '|---|---|', ...r.flags.map((f) => `| ${f.text} | ${pct(f.share)} |`), '')
  if (r.mjWarnings.length) md.push('Avertissements affichés au MJ par l’app :', '', ...r.mjWarnings.map((w) => `- ${pct(w.share)} · ${w.text}`), '')
  md.push('Exemples de compositions extrêmes :', '', ...r.examples.map((e) => `- *${e.why}* : ${names(e.roles)}`), '')
}
md.push(
  '## Hypothèses (modifiables dans `src/audit/audit.ts`)',
  '',
  `- Information récurrente : ${names(FAMILIES.recurring)} · de départ : ${names(FAMILIES.start)} · limitée : ${names(FAMILIES.limited)} · sur les actions : ${names(FAMILIES.indirect)}.`,
  `- Sources de faux : Folie (${names(FAMILIES.folie)}) ; camps apparents (${names(FAMILIES.appearance)}). Une source de Folie n'est pas un déguisement de camp ; les mensonges des joueurs restent toujours possibles.`,
  `- Protections : ${names(FAMILIES.protection)} · renseignements du Culte : ${names(FAMILIES.cultIntel)}.`,
  `- Bluffs « à événement » : ${names(HARD_BLUFFS)} (leur vrai porteur produit un événement public que le bluffeur ne peut pas imiter). La part indiquée concerne les Investigateurs absents ; la crédibilité dépend du joueur.`,
  '- Dépendances : ' + DEPENDENCIES.map((d) => d.risk).join(' '),
  '- Associations signalées : ' + SYNERGIES.map((s) => s.risk).join(' '),
  '- Événements publics à cause unique : ' + Object.values(PUBLIC_EVENTS).join(' '),
  '- Bornes N1/N2/N3 (JSON, `infoBound`) : nombre maximal de lectures, si tous les rôles d’information sont vivants et non entravés. Les lectures ne sont pas des informations indépendantes.',
  '',
)
mkdirSync(out, { recursive: true })
writeFileSync(path.join(out, 'report.md'), md.join('\n'))
writeFileSync(path.join(out, 'report.json'), JSON.stringify(reports satisfies ConfigReport[], null, 2))
console.log(`Audit : ${reports.length} configurations en ${((Date.now() - t0) / 1000).toFixed(1)} s → ${path.join(out, 'report.md')}`)
