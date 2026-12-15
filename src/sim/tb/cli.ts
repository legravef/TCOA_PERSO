/**
 * Banc de l'étalon Trouble Brewing (usage interne) : mêmes bots, mêmes réglages qu'Arkham.
 *
 *   npm run sim:tb -- [--games 500] [--seed tb-v1] [--out sim-output/tb] [--arms tb7,tb10]
 *   npm run sim:tb -- replay --arm tb7 --index 3 [--seed tb-v1]
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { NAIVE_CULT, NOVICE, SHARP } from '../run'
import { fmtPct, logistic, mean, proportion } from '../stats'
import { TB_DEFAULT, runTbGame, type TbResult, type TbSimConfig } from './run'
import { TB_ROLE_IDS, roleKind, roleName } from './roles'

interface Arm { key: string; label: string; cfg: TbSimConfig; seedKey?: string }

const SIZES = [7, 8, 9, 10, 11, 12]
const at = (n: number, extra: Partial<TbSimConfig> = {}): TbSimConfig => ({ ...TB_DEFAULT, players: n, ...extra })

export const TB_ARMS: Arm[] = SIZES.map((n) => ({ key: `tb${n}`, label: `${n} joueurs · Trouble Brewing`, cfg: at(n) }))
export const TB_EXTRA_ARMS: Arm[] = [7, 10].flatMap((n) => [
  { key: `tbNoGood${n}`, label: `${n} j. · contrôle : pouvoirs du Bien désactivés`, cfg: at(n, { controls: { noGoodPowers: true } }), seedKey: `tb${n}` },
  { key: `tbDiscret${n}`, label: `${n} j. · contrôle : Mal discret (vote un innocent 40 % du temps)`, cfg: at(n, { cult: { ...TB_DEFAULT.cult, voteRate: 0.4 } }), seedKey: `tb${n}` },
  { key: `tbFiable${n}`, label: `${n} j. · contrôle : conteur honnête, Reclus et Espion sans effet`, cfg: at(n, { st: { mjLie: 0, recluseEvil: 0, spyGood: 0, mayorBounce: 0.5 } }), seedKey: `tb${n}` },
  { key: `tbNovice${n}`, label: `${n} j. · Bien débutant`, cfg: at(n, { good: NOVICE }), seedKey: `tb${n}` },
  { key: `tbSharp${n}`, label: `${n} j. · Bien aguerri`, cfg: at(n, { good: SHARP }), seedKey: `tb${n}` },
  { key: `tbNaive${n}`, label: `${n} j. · Mal débutant`, cfg: at(n, { cult: NAIVE_CULT }), seedKey: `tb${n}` },
])
const ALL = (): Arm[] => [...TB_ARMS, ...TB_EXTRA_ARMS]

function args(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (!a.startsWith('--')) continue
    const next = argv[i + 1]
    if (next === undefined || next.startsWith('--')) out[a.slice(2)] = 'true'
    else { out[a.slice(2)] = next; i++ }
  }
  return out
}

const pct = (k: number, n: number) => (n ? `${((100 * k) / n).toFixed(0)} %` : '—')
const dec = (x: number, d = 1) => x.toFixed(d).replace('.', ',')

function section(arm: Arm, rows: TbResult[]): string {
  const ok = rows.filter((r) => r.winner === 'good' || r.winner === 'evil')
  const by = (c: string) => rows.filter((r) => r.reason === c).length
  const ex = rows.flatMap((r) => r.executions)
  const share = (pred: (r: TbResult) => boolean, role: string) => {
    const pool = rows.filter((r) => r.roles.includes(role as never))
    return pool.length ? `${pct(pool.filter(pred).length, pool.length)} (${pool.length} parties)` : '—'
  }
  const lines = [
    `### ${arm.label}`, '', '| Mesure | Valeur |', '|---|---|',
    `| Parties | ${rows.length} (${rows.length - ok.length} non conclues ou invalides) |`,
    `| **Victoire du Bien** | **${fmtPct(proportion(ok.filter((r) => r.winner === 'good').length, ok.length))}** |`,
    `| Durée moyenne | ${dec(mean(ok.map((r) => r.nights)))} nuits |`,
    `| Fin : Démon exécuté / abattu (Pourfendeur) / Maire | ${pct(by('demon_executed'), rows.length)} / ${pct(by('demon_slain'), rows.length)} / ${pct(by('mayor'), rows.length)} |`,
    `| Fin : deux survivants / Saint exécuté | ${pct(by('two_left'), rows.length)} / ${pct(by('saint'), rows.length)} |`,
    `| Exécutions par partie | ${dec(mean(rows.map((r) => r.executions.length)))} (jours sans exécution : ${dec(mean(rows.map((r) => r.daysWithoutExecution)))}) |`,
    `| Exécutés : Démon / Sbire / innocent | ${pct(ex.filter((e) => e === 'demon').length, ex.length)} / ${pct(ex.filter((e) => e === 'minion').length, ex.length)} / ${pct(ex.filter((e) => e === 'good').length, ex.length)} |`,
    `| Réponses fausses (Ivrogne, poison) par partie | ${dec(mean(rows.map((r) => r.falseInfos)))} |`,
    `| Vierge : déclenchée | ${share((r) => r.virgin === 'triggered', 'virgin')} |`,
    `| Pourfendeur : Démon abattu | ${share((r) => r.slayer === 'hit', 'slayer')} |`,
    `| Passation de l'Imp / Femme écarlate devenue Imp | ${pct(rows.filter((r) => r.starpass).length, rows.length)} / ${share((r) => r.swTakeover, 'scarlet_woman')} |`,
  ]
  const errors = rows.filter((r) => r.winner === 'invalid')
  if (errors.length) lines.push(`| ⚠ Parties invalides | ${errors.length} — ex. ${errors[0]!.error?.split('\n')[0]} |`)
  return lines.join('\n')
}

/** Effet de chaque rôle (contre le rôle moyen de sa catégorie), même méthode que le banc d'Arkham. */
function roleImpact(rows: TbResult[]): string {
  const ok = rows.filter((r) => r.winner === 'good' || r.winner === 'evil')
  const roles = TB_ROLE_IDS.filter((role) => role !== 'imp' && ok.filter((r) => r.roles.includes(role)).length >= 50)
  const sizes = [...new Set(ok.map((r) => r.players))].sort((a, b) => a - b).slice(1)
  const X = ok.map((r) => [...roles.map((role) => (r.roles.includes(role) ? 1 : 0)), ...sizes.map((n) => (r.players === n ? 1 : 0))])
  const y = ok.map((r) => (r.winner === 'good' ? 1 : 0))
  const { beta, cov } = logistic(X, y)
  const pBar = y.reduce((a: number, b) => a + b, 0) / y.length
  const toPts = (b: number) => b * pBar * (1 - pBar) * 100
  const f = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(0)}`
  const lines = ['| Rôle | Catégorie | Parties avec | Effet sur la victoire du Bien |', '|---|---|---|---|']
  const entries = roles.map((role, i) => {
    const peers = roles.map((r, j) => ({ r, j })).filter((x) => roleKind(x.r) === roleKind(role))
    const c = new Map<number, number>(peers.map((x) => [x.j + 1, -1 / peers.length]))
    c.set(i + 1, (c.get(i + 1) ?? 0) + 1)
    let eff = 0
    let v = 0
    for (const [a, ca] of c) { eff += ca * beta[a]!; for (const [b, cb] of c) v += ca * cb * cov[a]![b]! }
    const half = 1.96 * Math.sqrt(Math.max(0, v))
    return { role, n: ok.filter((r) => r.roles.includes(role)).length, eff: toPts(eff), lo: toPts(eff - half), hi: toPts(eff + half) }
  })
  const order = ['townsfolk', 'outsider', 'minion']
  entries.sort((a, b) => order.indexOf(roleKind(a.role)) - order.indexOf(roleKind(b.role)) || b.eff - a.eff)
  const KIND = { townsfolk: 'Villageois', outsider: 'Étranger', minion: 'Sbire', demon: 'Démon' }
  for (const e of entries) lines.push(`| ${roleName(e.role)} | ${KIND[roleKind(e.role)]} | ${e.n} | ${f(e.eff)} pts [${f(e.lo)} ; ${f(e.hi)}]${e.lo > 0 || e.hi < 0 ? ' *' : ''} |`)
  if (sizes.length) lines.push('', `Effet de la taille de table (référence : la plus petite) : ${sizes.map((n, k) => `${n} j. ${f(toPts(beta[roles.length + 1 + k]!))} pts`).join(' · ')}.`)
  return lines.join('\n')
}

function main(): void {
  const [command, ...rest] = process.argv.slice(2)
  const a = args(command?.startsWith('--') ? [command, ...rest] : rest)
  const seed = a.seed ?? 'tb-v1'
  if (command === 'replay') {
    const arm = ALL().find((x) => x.key === (a.arm ?? 'tb7'))!
    const r = runTbGame({ ...arm.cfg, trace: true }, `${seed}/${arm.seedKey ?? arm.key}#${a.index ?? 0}`)
    process.stdout.write(`${(r.trace ?? []).join('\n')}\n\nRésultat : ${r.winner} (${r.reason}) ${r.error ?? ''}\n`)
    return
  }
  const games = Number(a.games ?? 500)
  const only = a.arms?.split(',')
  const outDir = path.resolve(a.out ?? path.join('sim-output', seed))
  mkdirSync(outDir, { recursive: true })
  const all: Record<string, TbResult[]> = {}
  for (const arm of (only ? ALL() : TB_ARMS).filter((x) => !only || only.includes(x.key))) {
    const t0 = Date.now()
    const rows: TbResult[] = []
    for (let i = 0; i < games; i++) {
      rows.push(runTbGame(arm.cfg, `${seed}/${arm.seedKey ?? arm.key}#${i}`))
      if (i % 50 === 49) process.stdout.write(`\r${arm.key} : ${i + 1}/${games}`)
    }
    all[arm.key] = rows
    const ok = rows.filter((r) => r.winner === 'good' || r.winner === 'evil')
    process.stdout.write(`\r${arm.key} : ${games} parties en ${((Date.now() - t0) / 1000).toFixed(0)} s · Bien ${pct(ok.filter((r) => r.winner === 'good').length, ok.length)}\n`)
  }
  writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, rows]) => [k, rows.map(({ trace: _t, ...r }) => r)]))))
  const pooled = TB_ARMS.flatMap((x) => all[x.key] ?? [])
  const report = [
    '# Étalon Trouble Brewing · mêmes bots qu’Arkham (usage interne)', '',
    `${games} parties par configuration · graine \`${seed}\``, '',
    'Intervalle entre crochets : 95 % de confiance. À lire **par comparaison** avec le banc d’Arkham, aux mêmes réglages de bots.', '',
    '## Résultats par configuration', '',
    ...ALL().filter((x) => all[x.key]).map((x) => section(x, all[x.key]!) + '\n'),
    ...(pooled.length >= 500 ? ['## Influence de chaque rôle', '', roleImpact(pooled), ''] : []),
  ].join('\n')
  writeFileSync(path.join(outDir, 'report.md'), report)
  process.stdout.write(`\nRapport : ${path.join(outDir, 'report.md')}\n`)
}

main()
