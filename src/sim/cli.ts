/**
 * Banc d'équilibrage — The Cult of Arkham V1 (script Les Ombres d'Arkham).
 *
 *   npm run sim -- [--games 500] [--seed arkham-v1] [--out sim-output/xxx] [--arms a7,a8]
 *   npm run sim -- replay --arm a7 --index 12 [--seed arkham-v1]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { CATEGORY_LABEL, PLAYABLE_ROLES, PLAYER_COUNTS, PRESETS, getScript, type PlayerCount } from '@/domain/catalog'
import { DEFAULT_CONFIG, NAIVE_CULT, NOVICE, SHARP, runGame, type GameResult, type SimConfig } from './run'
import { fmtPct, logistic, mean, proportion } from './stats'

interface Arm {
  key: string
  label: string
  cfg: SimConfig
  /** Graine partagée avec d'autres bras : mêmes compositions tirées, comparaison appariée. */
  seedKey?: string
}

const at = (n: PlayerCount, extra: Partial<SimConfig> = {}): SimConfig => ({ ...DEFAULT_CONFIG, players: n, ...extra })

/** Configurations de base : compositions tirées dans le script Arkham, de 7 à 12 joueurs. */
export const ARMS: Arm[] = PLAYER_COUNTS.map((n) => ({ key: `a${n}`, label: `${n} joueurs · Arkham, compositions tirées`, cfg: at(n) }))

/** Bancs ciblés : Grands Prêtres, variantes de règles, profils de joueurs, table conseillée. */
export const VARIANT_ARMS: Arm[] = [
  ...(['castro', 'nyarla'] as const).flatMap((gp) => ([7, 10] as const).map((n) => ({ key: `${gp}${n}`, label: `${n} j. · ${gp === 'castro' ? 'Prêtre de Cthulhu' : 'Nyarlathotep'} imposé`, cfg: at(n, { forcePriest: gp }) }))),
  { key: 'a7alt', label: '7 j. · variante 4 / 1 / 1 / 1 (catalogue fondateur)', cfg: at(7, { distribution: 1 }) },
  { key: 'a10alt', label: '10 j. · variante 6 / 1 / 2 / 1 (catalogue fondateur)', cfg: at(10, { distribution: 1 }) },
  ...([7, 10] as const).map((n) => ({ key: `folie${n}`, label: `${n} j. · variante : la Folie bloque aussi les actions`, cfg: at(n, { variants: ['folie_bloque'] }) })),
  { key: 'novice7', label: '7 j. · Investigateurs débutants', cfg: at(7, { good: NOVICE }) },
  { key: 'sharp7', label: '7 j. · Investigateurs aguerris', cfg: at(7, { good: SHARP }) },
  { key: 'naive7', label: '7 j. · Culte débutant', cfg: at(7, { cult: NAIVE_CULT }) },
  ...(getScript('arkham')?.tables ?? []).map((t, i) => ({ key: `table${i + 1}`, label: `${t.players} j. · table « ${t.label} »`, cfg: at(t.players, { composition: t.roles }) })),
]

/** Variantes V1.1 (brief §4.3) : préréglages A/B/C/D, et duels ciblés où le rôle concerné est toujours en jeu. */
const SIZES = [7, 10] as const
export const V11_ARMS: Arm[] = [
  ...SIZES.flatMap((n) => PRESETS.map((p) => ({ key: `p${p.id}${n}`, label: `${n} j. · préréglage ${p.label}`, cfg: at(n, { variants: p.variants }), seedKey: `p${n}` }))),
  ...SIZES.flatMap((n) => [
    { key: `tA${n}`, label: `${n} j. · Témoin V1 toujours en jeu`, cfg: at(n, { forceRole: 'ammi' }), seedKey: `t${n}` },
    { key: `tB${n}`, label: `${n} j. · Témoin ancré toujours en jeu`, cfg: at(n, { forceRole: 'ammi_ancre', variants: ['temoin_ancre'] }), seedKey: `t${n}` },
    { key: `jA${n}`, label: `${n} j. · Aliéniste toujours en jeu`, cfg: at(n, { forceRole: 'willett' }), seedKey: `j${n}` },
    { key: `jC${n}`, label: `${n} j. · Justicier toujours en jeu`, cfg: at(n, { forceRole: 'justicier', variants: ['justicier'] }), seedKey: `j${n}` },
  ]),
]

/** Contrôles du simulateur (brief §7) : à comparer au bras de base de même taille (même graine). */
export const CONTROL_ARMS: Arm[] = SIZES.flatMap((n) => [
  { key: `cNoGood${n}`, label: `${n} j. · contrôle : pouvoirs des Investigateurs désactivés`, cfg: at(n, { controls: { noGoodPowers: true } }), seedKey: `a${n}` },
  { key: `cNoServ${n}`, label: `${n} j. · contrôle : pouvoirs des Servants désactivés`, cfg: at(n, { controls: { noServantPowers: true } }), seedKey: `a${n}` },
  { key: `cDiscret${n}`, label: `${n} j. · contrôle : Culte discret (vote un innocent 40 % du temps au lieu de 85 %)`, cfg: at(n, { cult: { ...DEFAULT_CONFIG.cult, voteRate: 0.4 } }), seedKey: `a${n}` },
  { key: `cFiable${n}`, label: `${n} j. · contrôle : informations fiables (MJ honnête, ni Corrupteur, ni Sorcière, ni Sang-Maudit, Cthulhu imposé)`, cfg: at(n, { mjLie: 0, exclude: ['curwen', 'keziah', 'olmstead'], forcePriest: 'castro' }) },
])

const ALL_ARMS = (): Arm[] => [...ARMS, ...VARIANT_ARMS, ...V11_ARMS, ...CONTROL_ARMS]

function args(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (a.startsWith('--')) {
      const next = argv[i + 1]
      if (next === undefined || next.startsWith('--')) out[a.slice(2)] = 'true'
      else { out[a.slice(2)] = next; i++ }
    }
  }
  return out
}

const pct = (k: number, n: number) => (n ? `${((100 * k) / n).toFixed(0)} %` : '—')

function armSection(arm: Arm, rows: GameResult[]): string {
  const ok = rows.filter((r) => r.winner === 'investigator' || r.winner === 'cultist')
  const inv = ok.filter((r) => r.winner === 'investigator').length
  const by = (reason: string) => rows.filter((r) => r.reason === reason).length
  const ex = rows.flatMap((r) => r.executions)
  const share = (pred: (r: GameResult) => boolean, role?: string) => {
    const pool = role ? rows.filter((r) => r.roles.includes(role)) : rows
    return pool.length ? `${pct(pool.filter(pred).length, pool.length)} (${pool.length} parties)` : '—'
  }
  const lines = [
    `### ${arm.label}`,
    '',
    `| Mesure | Valeur |`,
    `|---|---|`,
    `| Parties | ${rows.length} (${rows.length - ok.length} non conclues ou invalides) |`,
    `| **Victoire des Investigateurs** | **${fmtPct(proportion(inv, ok.length))}** |`,
    `| Durée moyenne | ${mean(ok.map((r) => r.nights)).toFixed(1).replace('.', ',')} nuits |`,
    `| Fin : Grand Prêtre exécuté / tué par le Leurre | ${pct(by('priest_executed'), rows.length)} / ${pct(by('priest_redirected'), rows.length)} |`,
    `| Fin : deux survivants / plus d'Investigateur | ${pct(by('two_left'), rows.length)} / ${pct(by('no_investigators'), rows.length)} |`,
    `| Exécutions par partie | ${mean(rows.map((r) => r.executions.length)).toFixed(1).replace('.', ',')} (jours sans exécution : ${mean(rows.map((r) => r.daysWithoutExecution)).toFixed(1).replace('.', ',')}) |`,
    `| Exécutés : Grand Prêtre / Servant / innocent | ${pct(ex.filter((e) => e === 'priest').length, ex.length)} / ${pct(ex.filter((e) => e === 'servant').length, ex.length)} / ${pct(ex.filter((e) => e === 'good').length, ex.length)} |`,
    `| Morts évitées de nuit (protection, garde à vue) par partie | ${mean(rows.map((r) => r.saves)).toFixed(2).replace('.', ',')} |`,
    `| Réponses fausses données (Folie) par partie | ${mean(rows.map((r) => r.madAnswers)).toFixed(1).replace('.', ',')} |`,
    `| Exorciste : Servant tué | ${share((r) => r.merian === 'hit', 'merian')} |`,
    `| Réanimateur : a ramené quelqu'un | ${share((r) => r.westRevived, 'west')} |`,
    `| Cthulhu : second choix utilisé | ${share((r) => r.castroRetry, 'castro')} |`,
    `| Hypnotiseur : exécution évitée | ${share((r) => r.hypnosisSaved, 'asenath')} |`,
    `| Lié : mort avec un exécuté | ${share((r) => r.bondDeath, 'derby')} |`,
  ]
  const errors = rows.filter((r) => r.winner === 'invalid')
  if (errors.length) lines.push(`| ⚠ Parties invalides | ${errors.length} — ex. ${errors[0]!.error?.split('\n')[0]} |`)
  return lines.join('\n')
}

function roleImpact(rows: GameResult[]): string {
  const ok = rows.filter((r) => r.winner === 'investigator' || r.winner === 'cultist')
  const roles = PLAYABLE_ROLES.filter((role) => ok.filter((r) => r.roles.includes(role.id)).length >= 50)
  const sizes = [...new Set(ok.map((r) => r.players))].sort((a, b) => a - b).slice(1)
  const X = ok.map((r) => [...roles.map((role) => (r.roles.includes(role.id) ? 1 : 0)), ...sizes.map((n) => (r.players === n ? 1 : 0))])
  const y: number[] = ok.map((r) => (r.winner === 'investigator' ? 1 : 0))
  const { beta, cov } = logistic(X, y)
  const pBar = y.reduce((a, b) => a + b, 0) / y.length
  const toPts = (b: number) => b * pBar * (1 - pBar) * 100
  const lines = [
    '| Rôle | Personnage | Catégorie | Parties avec | Effet sur la victoire des Investigateurs | |',
    '|---|---|---|---|---|---|',
  ]
  const entries = roles.map((role, i) => {
    const peers = roles.map((r, j) => ({ r, j })).filter((x) => x.r.category === role.category)
    // Contraste c·β = β_i − moyenne de la catégorie ; variance c·Σ·c.
    const c = new Map<number, number>(peers.map((x) => [x.j + 1, -1 / peers.length]))
    c.set(i + 1, (c.get(i + 1) ?? 0) + 1)
    let eff = 0
    let variance = 0
    for (const [a, ca] of c) {
      eff += ca * beta[a]!
      for (const [b, cb] of c) variance += ca * cb * cov[a]![b]!
    }
    const half = 1.96 * Math.sqrt(Math.max(0, variance))
    return { role, n: ok.filter((r) => r.roles.includes(role.id)).length, eff: toPts(eff), lo: toPts(eff - half), hi: toPts(eff + half) }
  })
  const order = ['investigator', 'marked', 'servant', 'priest']
  entries.sort((a, b) => order.indexOf(a.role.category) - order.indexOf(b.role.category) || b.eff - a.eff)
  const f = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(0)}`
  for (const e of entries) {
    const sig = e.lo > 0 || e.hi < 0
    const bar = sig ? (e.eff > 0 ? '🟦'.repeat(Math.min(5, Math.max(1, Math.round(e.eff / 4)))) : '🟥'.repeat(Math.min(5, Math.max(1, Math.round(-e.eff / 4))))) : ''
    lines.push(`| ${e.role.name} | ${e.role.character} | ${CATEGORY_LABEL[e.role.category]} | ${e.n} | ${f(e.eff)} pts [${f(e.lo)} ; ${f(e.hi)}]${sig ? ' *' : ''} | ${bar} |`)
  }
  if (sizes.length) lines.push('', `Effet de la taille de table (référence : la plus petite), à composition comparable : ${sizes.map((n, k) => `${n} j. ${f(toPts(beta[roles.length + 1 + k]!))} pts`).join(' · ')}.`)
  return lines.join('\n')
}

function main(): void {
  const [command, ...rest] = process.argv.slice(2)
  const a = args(command?.startsWith('--') ? [command, ...rest] : rest)
  const seed = a.seed ?? 'arkham-v1'
  if (command === 'replay') {
    const arm = ALL_ARMS().find((x) => x.key === (a.arm ?? 'a7'))!
    const r = runGame({ ...arm.cfg, trace: true }, `${seed}/${arm.seedKey ?? arm.key}#${a.index ?? 0}`)
    process.stdout.write(`${(r.trace ?? []).join('\n')}\n\nRésultat : ${r.winner} (${r.reason}) ${r.error ?? ''}\n`)
    return
  }
  if (command === 'report') {
    const dir = path.resolve(a.out ?? path.join('sim-output', seed))
    const all = JSON.parse(readFileSync(path.join(dir, 'results.json'), 'utf-8')) as Record<string, GameResult[]>
    writeReport(dir, all, Number(a.games ?? Object.values(all)[0]?.length ?? 0), seed, Date.now())
    return
  }
  const games = Number(a.games ?? 500)
  const only = a.arms?.split(',')
  const outDir = path.resolve(a.out ?? path.join('sim-output', seed))
  mkdirSync(outDir, { recursive: true })
  const started = Date.now()
  const all: Record<string, GameResult[]> = {}
  for (const arm of (only ? ALL_ARMS() : ARMS).filter((x) => !only || only.includes(x.key))) {
    const t0 = Date.now()
    const rows: GameResult[] = []
    for (let i = 0; i < games; i++) {
      rows.push(runGame(arm.cfg, `${seed}/${arm.seedKey ?? arm.key}#${i}`))
      if (i % 50 === 49) process.stdout.write(`\r${arm.key} : ${i + 1}/${games}`)
    }
    all[arm.key] = rows
    const ok = rows.filter((r) => r.winner === 'investigator' || r.winner === 'cultist')
    process.stdout.write(`\r${arm.key} : ${games} parties en ${((Date.now() - t0) / 1000).toFixed(0)} s · Investigateurs ${pct(ok.filter((r) => r.winner === 'investigator').length, ok.length)}\n`)
  }
  writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, rows]) => [k, rows.map(({ trace: _t, ...r }) => r)]))))
  writeReport(outDir, all, games, seed, started)
}

function writeReport(outDir: string, all: Record<string, GameResult[]>, games: number, seed: string, started: number): void {
  const pooled = ARMS.flatMap((x) => all[x.key] ?? [])
  const report = [
    `# Simulation d'équilibrage — The Cult of Arkham V1 (Les Ombres d'Arkham)`,
    '',
    `${games} parties par configuration · graine \`${seed}\` · ${new Date(started).toLocaleString('fr-FR')}`,
    '',
    'Intervalle entre crochets : 95 % de confiance. Une partie équilibrée vise environ 50 % de victoires pour chaque camp. '
      + 'Ce sont des agents simulés : la mesure compare des règles entre elles, elle ne prouve ni le plaisir de jeu ni la qualité des bluffs humains.',
    '',
    '## Résultats par configuration',
    '',
    ...ALL_ARMS().filter((x) => all[x.key]).map((x) => armSection(x, all[x.key]!) + '\n'),
    '## Influence de chaque rôle',
    '',
    `Sur les compositions tirées (${pooled.length} parties). Chaque rôle est comparé **au rôle moyen de sa catégorie**, à composition égale `
      + '(régression logistique). 🟦 aide les Investigateurs, 🟥 aide le Culte ; * = écart significatif. '
      + 'Pour un Servant ou un Grand Prêtre, un effet négatif veut dire « fort pour le Culte ».',
    '',
    roleImpact(pooled),
    '',
  ].join('\n')
  writeFileSync(path.join(outDir, 'report.md'), report)
  process.stdout.write(`\nRapport : ${path.join(outDir, 'report.md')}\n`)
}

main()
