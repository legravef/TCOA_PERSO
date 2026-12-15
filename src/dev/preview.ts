/**
 * Outil de développement : `?preview=<état>` charge une partie dans un état précis
 * (utile pour vérifier visuellement chaque écran). Jamais inclus dans le build de production.
 * États : setup, setupv11, night1, night2, anchor2, retry, vow, summary, day, day12, victory, end
 * `&demoReminders` : deux jetons de rappel sur chaque joueur (pour régler leur placement).
 */
import {
  assignRoles, closeJudgment, confirmVictory, createGame, currentStep, endNight, openDiscussion, openNominations,
  recordDayResult, setPlayers, setScript, setVariants, startGame, startNextNight, stepSpec, submitStep, type StepInput,
} from '@/domain/engine'
import type { Game } from '@/domain/types'
import { useGameStore } from '@/state/store'

const NAMES = ['Alice', 'Bob', 'Claire', 'David', 'Emma', 'Félix', 'Gaëlle', 'Hugo', 'Inès', 'Jules', 'Karim', 'Léa']
const ROLES = ['armitage', 'curwen', 'peaslee', 'zann', 'castro', 'west', 'ammi', 'slater', 'suydam', 'dyer']

function base(roles = ROLES): Game {
  const g = setPlayers(setScript(createGame(), 'arkham'), NAMES.slice(0, roles.length))
  return assignRoles(g, Object.fromEntries(g.players.map((p, i) => [p.id, roles[i]!])))
}
const id = (g: Game, name: string) => g.players.find((p) => p.name === name)!.id

/** Joue la nuit jusqu'au bout (ou jusqu'au réveil `stopAt` : rôle ou type d'étape), choix imposés par rôle. */
function play(g: Game, choices: Record<string, string[]> = {}, stopAt?: string): Game {
  for (let guard = 0; guard < 60; guard++) {
    const step = currentStep(g)
    if (!step || (stopAt && (step.roleId === stopAt || step.kind === stopAt))) return g
    const spec = stepSpec(g, step)
    const forced = step.kind === 'role' && step.roleId ? choices[step.roleId] : undefined
    const input: StepInput = forced
      ? { targetIds: forced.map((n) => id(g, n)) }
      : spec.count === 0 ? { targetIds: [] } : spec.optional ? { targetIds: [], passed: true } : { targetIds: spec.candidates.slice(0, spec.count).map((c) => c.id) }
    g = submitStep(g, step.id, input)
  }
  return g
}
const toNight2 = () => startNextNight(closeJudgment(openNominations(openDiscussion(endNight(play(startGame(base(), () => 0)))))))
const toDawn2 = () => endNight(play(toNight2(), { curwen: ['Claire'], zann: ['Alice'], castro: ['David'] }))

const V11 = ['temoin_ancre', 'justicier']
const baseV11 = () => setVariants(base(), V11)
const toNight2V11 = () => startNextNight(closeJudgment(openNominations(openDiscussion(endNight(play(startGame(baseV11(), () => 0), { ammi_ancre: ['Félix'] }))))))

const STATES: Record<string, () => Game> = {
  setup: base,
  setupv11: baseV11,
  anchor2: () => play(toNight2V11(), {}, 'ammi_ancre'),
  night1: () => startGame(base(), () => 0),
  vow: () => play(startGame(base(), () => 0), { slater: ['Bob'] }, 'vow_wake'),
  night2: () => play(toNight2(), { curwen: ['Alice'], zann: ['Claire'] }, 'castro'),
  retry: () => play(toNight2(), { zann: ['Claire'], castro: ['Claire'] }, 'retry'),
  day: () => openDiscussion(toDawn2()),
  day12: () => openDiscussion(endNight(play(startGame(base(['armitage', 'curwen', 'peaslee', 'zann', 'castro', 'west', 'ammi', 'slater', 'suydam', 'dyer', 'olmstead', 'wilmarth']), () => 0)))),
  dusk: () => recordDayResult(openDiscussion(toDawn2()), null),
  victory: () => { const g = openDiscussion(toDawn2()); return recordDayResult(g, id(g, 'Emma')) },
  end: () => { const g = openDiscussion(toDawn2()); return confirmVictory(recordDayResult(g, id(g, 'Emma'))) },
  summary: () => play(toNight2(), { curwen: ['Alice'], zann: ['Claire'], castro: ['David'] }),
}

export function loadPreviewFromUrl(): void {
  const name = new URLSearchParams(window.location.search).get('preview')
  const make = name ? STATES[name] : undefined
  if (make) useGameStore.setState({ game: make(), undoStack: [], error: null })
}
