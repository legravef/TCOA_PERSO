/**
 * Export de playtest (brief V1.1, §8) : données locales et anonymisées d'une partie terminée, pour comparer
 * les vraies parties au simulateur. Aucune saisie supplémentaire n'est demandée au MJ : tout vient du journal.
 * Les joueurs sont désignés par leur siège (S1, S2…), jamais par leur nom.
 */
import type { Game } from '@/domain/types'
import { CATEGORIES, CATEGORY_PLURAL, getRole, getScript, getVariant, presetOf } from '@/domain/catalog'

export const PLAYTEST_FORMAT = 'arkham-playtest/1'

export interface PlaytestReport {
  format: typeof PLAYTEST_FORMAT
  exportedAt: string
  script: string | null
  rules: { preset: string | null; variants: string[] }
  players: number
  distribution: Record<string, number>
  seats: { seat: string; roleId: string | null; role: string; category: string | null }[]
  priest: string | null
  bluffs: string[]
  nights: {
    night: number
    wakes: { seat: string | null; role: string | null; kind: string; targets: string[]; passed: boolean; truth: string | null; given: string | null; mad: boolean; summary: string }[]
    kills: { outcome: string; target: string | null; victim: string | null }[]
    deaths: string[]
  }[]
  dayPowers: { day: number; seat: string; role: string; targets: string[]; given: string | null; truth: string | null; mad: boolean; bluff: boolean; summary: string }[]
  deaths: { seat: string; role: string; cause: string | null; night: number | null; day: number | null }[]
  executions: { day: number; seat: string; role: string }[]
  /** Décisions du MJ relevées dans le journal (fin manuelle, partie poursuivie, réponses fausses données). */
  mjDecisions: string[]
  result: { winner: string | null; reason: string | null; from: string | null; nightsPlayed: number; days: number }
  durationMinutes: number | null
  notes: string
}

/** Remplace les noms des joueurs par leur siège dans un texte. */
function anonymiser(game: Game): (text: string) => string {
  const pairs = [...game.players]
    .sort((a, b) => b.name.length - a.name.length)
    .map((p) => [new RegExp(`(?<![\\p{L}\\p{N}])${p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu'), `S${p.seat + 1}`] as const)
  return (text) => pairs.reduce((t, [re, seat]) => t.replace(re, seat), text)
}

export function playtestReport(game: Game, notes = ''): PlaytestReport {
  const seatOf = (id: string | null | undefined) => {
    const p = id ? game.players.find((x) => x.id === id) : undefined
    return p ? `S${p.seat + 1}` : null
  }
  const roleName = (id: string | null | undefined) => getRole(id)?.name ?? '—'
  const anon = anonymiser(game)
  const anonOrNull = (t: string | null) => (t === null ? null : anon(t))
  const nights = [...game.nightHistory, ...(game.night && !game.nightHistory.some((n) => n.night === game.night!.night) ? [game.night] : [])]
  const distribution = Object.fromEntries(CATEGORIES.map((c) => [CATEGORY_PLURAL[c], game.players.filter((p) => getRole(p.roleId)?.category === c).length]))
  const priest = game.players.find((p) => getRole(p.roleId)?.category === 'priest')
  const start = Date.parse(game.createdAt)
  const end = Date.parse(game.win?.at ?? game.updatedAt)
  return {
    format: PLAYTEST_FORMAT,
    exportedAt: new Date().toISOString(),
    script: getScript(game.scriptId)?.label ?? null,
    rules: { preset: presetOf(game.variants)?.label ?? null, variants: [...(game.variants ?? [])] },
    players: game.players.length,
    distribution,
    seats: [...game.players].sort((a, b) => a.seat - b.seat).map((p) => ({ seat: `S${p.seat + 1}`, roleId: p.roleId, role: roleName(p.roleId), category: getRole(p.roleId)?.category ?? null })),
    priest: seatOf(priest?.id),
    bluffs: game.bluffs.map(roleName),
    nights: nights.map((n) => ({
      night: n.night,
      wakes: n.records.map((r) => ({
        seat: seatOf(r.playerId), role: r.roleId ? roleName(r.roleId) : null, kind: r.kind ?? 'role',
        targets: r.targetIds.map((t) => seatOf(t) ?? '?'), passed: r.passed, truth: anonOrNull(r.truth), given: anonOrNull(r.given), mad: r.mad, summary: anon(r.summary),
      })),
      kills: n.kills.map((k) => ({ outcome: k.outcome, target: seatOf(k.targetId), victim: seatOf(k.victimId) })),
      deaths: n.deaths.map((d) => seatOf(d) ?? '?'),
    })),
    dayPowers: game.dayPowers.map((d) => ({
      day: d.day, seat: seatOf(d.playerId) ?? '?', role: roleName(d.roleId), targets: d.targetIds.map((t) => seatOf(t) ?? '?'),
      given: anonOrNull(d.given), truth: anonOrNull(d.truth), mad: d.mad, bluff: !!d.bluff, summary: anon(d.summary),
    })),
    deaths: game.players.filter((p) => !p.alive).map((p) => ({ seat: `S${p.seat + 1}`, role: roleName(p.roleId), cause: p.deathCause, night: p.deathNight, day: p.deathDay })),
    executions: game.players.filter((p) => p.deathCause === 'execution').sort((a, b) => (a.deathDay ?? 0) - (b.deathDay ?? 0))
      .map((p) => ({ day: p.deathDay ?? 0, seat: `S${p.seat + 1}`, role: roleName(p.roleId) })),
    mjDecisions: game.log.filter((l) => /\bMJ\b|Fin de partie|poursui/.test(l.text)).map((l) => anon(l.text)),
    result: { winner: game.win?.winner ?? null, reason: game.win ? anon(game.win.reason) : null, from: game.win?.from ?? null, nightsPlayed: nights.length, days: game.dayNumber },
    durationMinutes: Number.isFinite(start) && Number.isFinite(end) && end >= start ? Math.round((end - start) / 60000) : null,
    notes: anon(notes.trim()),
  }
}

export const DEBRIEF_QUESTIONS = [
  'À quel moment pensais-tu connaître le Grand Prêtre ? Sur quels indices ?',
  'Ton rôle était-il intéressant, même en cas d’échec ?',
  'As-tu pu agir ou influencer les autres ?',
  'Pour le Culte : ton bluff était-il crédible ? À quel moment a-t-il cédé ?',
  'Y avait-il plusieurs explications plausibles en fin de partie ?',
  'Quel pouvoir ou événement t’a paru trop fort, trop faible ou frustrant ?',
]

/** Fiche de débrief imprimable (Markdown) : résumé de la partie et questions, à remplir à la main. */
export function debriefMarkdown(r: PlaytestReport): string {
  const winner = r.result.winner === 'investigator' ? 'Investigateurs' : r.result.winner === 'cultist' ? 'Culte' : '—'
  const lines = [
    `# Débrief de playtest · ${r.script ?? 'sans scénario'}`,
    '',
    `- Règles : ${r.rules.preset ?? (r.rules.variants.map((v) => getVariant(v)?.label ?? v).join(', ') || 'V1')}`,
    `- ${r.players} joueurs · ${Object.entries(r.distribution).map(([k, v]) => `${v} ${k}`).join(', ')}`,
    `- Vainqueur : ${winner} (${r.result.reason ?? '—'}) · ${r.result.nightsPlayed} nuit(s) · ${r.result.days} jour(s)${r.durationMinutes !== null ? ` · ${r.durationMinutes} min` : ''}`,
    `- Grand Prêtre : ${r.priest ?? '—'} · bluffs : ${r.bluffs.join(', ') || '—'}`,
    '',
    '| Siège | Rôle | Mort |',
    '|---|---|---|',
    ...r.seats.map((s) => {
      const d = r.deaths.find((x) => x.seat === s.seat)
      return `| ${s.seat} | ${s.role} | ${d ? `${d.cause ?? '?'}${d.night ? ` (N${d.night})` : d.day ? ` (J${d.day})` : ''}` : '—'} |`
    }),
    '',
    '## Questions (5 minutes, à main levée ou tour de table)',
    '',
    ...DEBRIEF_QUESTIONS.flatMap((q, i) => [`${i + 1}. ${q}`, '   - ', '']),
    '## Incidents et notes du MJ',
    '',
    r.notes || '- ',
    '',
  ]
  return lines.join('\n')
}
