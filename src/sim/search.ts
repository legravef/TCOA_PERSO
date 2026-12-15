/**
 * Recherche de compositions équilibrées.
 *
 *   npx tsx --tsconfig tsconfig.app.json src/sim/search.ts [--players 7] [--samples 80] [--games 400] [--confirm 6] [--final 3000] [--seed s] [--out dossier]
 *
 * Étape 1 : tire des compositions valides au hasard (catalogue complet) et joue `games` parties de chacune.
 * Étape 2 : rejoue plus longuement les `confirm` compositions les plus proches de 50 %, pour confirmer le résultat.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { checkComposition } from '@/domain/engine'
import { getRole, type PlayerCount } from '@/domain/catalog'
import { DEFAULT_CONFIG, runGame, sampleComposition } from './run'
import { Rng } from './rng'
import { fmtPct, mean, proportion } from './stats'

const argv = process.argv.slice(2)
const arg = (k: string, d: string) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] ? argv[i + 1]! : d }
const players = Number(arg('players', '7')) as PlayerCount
const samples = Number(arg('samples', '80'))
const games = Number(arg('games', '400'))
const confirmN = Number(arg('confirm', '6'))
const finalGames = Number(arg('final', '3000'))
const seed = arg('seed', 'arkham-v1-search')
const script = arg('script', 'arkham') || undefined
const out = path.resolve(arg('out', path.join('sim-output', 'v1-compositions')))

interface Scored { roles: string[]; inv: number; n: number; nights: number; wins: number }

function play(roles: string[], n: number, tag: string): Scored {
  let wins = 0
  let ok = 0
  const nights: number[] = []
  for (let i = 0; i < n; i++) {
    const r = runGame({ ...DEFAULT_CONFIG, players, composition: roles, script }, `${seed}/${tag}#${i}`)
    if (r.winner !== 'investigator' && r.winner !== 'cultist') continue
    ok++
    nights.push(r.nights)
    if (r.winner === 'investigator') wins++
  }
  return { roles, inv: wins / Math.max(1, ok), n: ok, nights: mean(nights), wins }
}

const label = (roles: string[]) => {
  const order = ['investigator', 'marked', 'servant', 'priest']
  return [...roles].sort((a, b) => order.indexOf(getRole(a)!.category) - order.indexOf(getRole(b)!.category)).map((id) => getRole(id)!.name)
}

const rng = new Rng(`${seed}/${players}`)
const seen = new Set<string>()
const pool: string[][] = []
for (let guard = 0; pool.length < samples && guard < samples * 20; guard++) {
  const roles = sampleComposition(players, rng.fork(`s${guard}`), { script })
  const check = checkComposition(roles, players, script)
  if (check.errors.length || check.warnings.some((w) => !w.includes('réservé'))) continue
  const key = [...roles].sort().join()
  if (seen.has(key)) continue
  seen.add(key)
  pool.push(roles)
}
process.stdout.write(`${pool.length} compositions valides tirées (${players} joueurs)\n`)

const stage1: Scored[] = []
pool.forEach((roles, i) => {
  stage1.push(play(roles, games, `p${i}`))
  if (i % 10 === 9) process.stdout.write(`\r  étape 1 : ${i + 1}/${pool.length}`)
})
process.stdout.write('\n')
const ranked = [...stage1].sort((a, b) => Math.abs(a.inv - 0.5) - Math.abs(b.inv - 0.5))
const confirmed = ranked.slice(0, confirmN).map((c, i) => ({ ...play(c.roles, finalGames, `final${i}`), first: c.inv }))
confirmed.sort((a, b) => Math.abs(a.inv - 0.5) - Math.abs(b.inv - 0.5))

const row = (c: Scored, extra = '') => `| ${label(c.roles).join(', ')} | ${fmtPct(proportion(c.wins, c.n))} | ${c.nights.toFixed(1).replace('.', ',')} |${extra}`
const md = [
  `# Compositions à ${players} joueurs · recherche d'équilibre`,
  '',
  `${pool.length} compositions valides tirées au hasard (catalogue complet, sans avertissement), ${games} parties chacune ; les ${confirmN} plus proches de 50 % sont rejouées ${finalGames} fois.`,
  '',
  '## Les plus équilibrées (confirmées)',
  '',
  '| Composition (Investigateurs, Marqués, Servants, Grand Prêtre) | Victoire des Investigateurs | Nuits |',
  '|---|---|---|',
  ...confirmed.map((c) => row(c)),
  '',
  '## Les plus favorables aux Investigateurs (étape 1, non confirmées)',
  '',
  '| Composition | Victoire des Investigateurs | Nuits |',
  '|---|---|---|',
  ...[...stage1].sort((a, b) => b.inv - a.inv).slice(0, 5).map((c) => row(c)),
  '',
  '## Les plus favorables au Culte (étape 1, non confirmées)',
  '',
  '| Composition | Victoire des Investigateurs | Nuits |',
  '|---|---|---|',
  ...[...stage1].sort((a, b) => a.inv - b.inv).slice(0, 5).map((c) => row(c)),
  '',
  `Répartition des ${stage1.length} compositions : victoire des Investigateurs de ${(Math.min(...stage1.map((c) => c.inv)) * 100).toFixed(0)} % à ${(Math.max(...stage1.map((c) => c.inv)) * 100).toFixed(0)} %, moyenne ${(mean(stage1.map((c) => c.inv)) * 100).toFixed(0)} %.`,
  '',
].join('\n')
mkdirSync(out, { recursive: true })
writeFileSync(path.join(out, `compositions_${script ?? 'catalogue'}_${players}j.md`), md)
writeFileSync(path.join(out, `compositions_${script ?? 'catalogue'}_${players}j.json`), JSON.stringify({ stage1, confirmed }))
process.stdout.write(`${md}\n`)
