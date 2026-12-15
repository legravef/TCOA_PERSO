import { describe, expect, it } from 'vitest'
import type { Game } from '@/domain/types'
import { assignRoles, createGame, currentStep, endNight, openDiscussion, recordDayResult, setPlayers, setScript, startGame, startNextNight, stepSpec, submitStep } from './engine'
import { DEBRIEF_QUESTIONS, debriefMarkdown, playtestReport } from './playtest'

const NAMES = ['Alice', 'Bob', 'Claire', 'David', 'Emma', 'Félix', 'Gaëlle']
const ROLES = ['armitage', 'peaslee', 'zann', 'angell', 'ammi', 'curwen', 'castro']

function playNight(g: Game): Game {
  for (let step = currentStep(g); step; step = currentStep(g)) {
    const sp = stepSpec(g, step)
    g = submitStep(g, step.id, sp.count === 0 ? { targetIds: [] } : sp.optional ? { targetIds: [], passed: true } : { targetIds: sp.candidates.slice(0, sp.count).map((c) => c.id) })
  }
  return g
}

function finishedGame(): Game {
  let g = setPlayers(setScript(createGame(), 'arkham'), NAMES)
  g = assignRoles(g, Object.fromEntries(g.players.map((p, i) => [p.id, ROLES[i]!])))
  g = startGame(g, () => 0)
  g = recordDayResult(openDiscussion(endNight(playNight(g))), g.players[1]!.id) // Bob exécuté
  g = startNextNight(g)
  return recordDayResult(openDiscussion(endNight(playNight(g))), g.players[6]!.id) // Gaëlle (Grand Prêtre) exécutée
}

describe('export de playtest', () => {
  it('anonymise : aucun nom de joueur dans les données exportées', () => {
    const g = finishedGame()
    expect(g.win?.winner).toBe('investigator')
    const r = playtestReport(g, 'Alice a hésité longtemps avant de voter Bob.')
    const json = JSON.stringify(r)
    for (const name of NAMES) expect(json, name).not.toContain(name)
    expect(r.notes).toBe('S1 a hésité longtemps avant de voter S2.')
  })
  it('contient la composition, les nuits, les exécutions et le résultat', () => {
    const r = playtestReport(finishedGame())
    expect(r.players).toBe(7)
    expect(r.rules.preset).toMatch(/^A ·/)
    expect(r.priest).toBe('S7')
    expect(r.seats.map((s) => s.roleId)).toEqual(ROLES)
    expect(r.executions.map((e) => e.seat)).toEqual(['S2', 'S7'])
    expect(r.nights.length).toBeGreaterThanOrEqual(2)
    expect(r.result).toMatchObject({ winner: 'investigator', from: 'execution' })
  })
  it('fiche de débrief : résumé, tableau des sièges et questions', () => {
    const md = debriefMarkdown(playtestReport(finishedGame()))
    expect(md).toMatch(/Vainqueur : Investigateurs/)
    expect(md).toMatch(/\| S7 \| Prêtre de Cthulhu \| execution/)
    for (const q of DEBRIEF_QUESTIONS) expect(md).toContain(q)
    for (const name of NAMES) expect(md).not.toContain(name)
  })
})
