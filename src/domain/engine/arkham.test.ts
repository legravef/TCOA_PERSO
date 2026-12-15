import { describe, expect, it } from 'vitest'
import type { Game } from '@/domain/types'
import {
  apparentFaction, assignRoles, checkComposition, closeJudgment, createGame, currentStep, endNight,
  isMad, openDiscussion, openNominations, previewStep, randomComposition, recordDayResult, setBluffs, setPlayers,
  setScript, setVariants, startGame, startNextNight, stepSpec, submitStep, useExorcism, type StepInput,
} from './index'

/** Partie ; le joueur i reçoit roles[i]. Noms = rôles, pour lire les tests. */
function game(roles: string[], variants?: string[]): Game {
  let g = setPlayers(createGame(), roles.map((r) => r))
  if (variants) g = { ...g, variants }
  g = assignRoles(g, Object.fromEntries(g.players.map((p, i) => [p.id, roles[i]!])))
  return startGame(g, () => 0)
}
const id = (g: Game, name: string) => g.players.find((p) => p.name === name)!.id
const P = (g: Game, name: string) => g.players.find((p) => p.name === name)!

type Choices = Record<string, (g: Game) => StepInput>

/**
 * Joue tous les réveils de la nuit. Choix imposés par rôle (clé = id du rôle, ou `retry`, `disguise`, `vow`),
 * sinon on passe ou on prend les premières cibles.
 */
function playNight(g: Game, choices: Choices = {}): Game {
  for (let guard = 0; guard < 60; guard++) {
    const step = currentStep(g)
    if (!step) return g
    const key = step.kind === 'role' ? step.roleId! : step.kind === 'vow_wake' ? 'vow' : step.kind
    const choose = choices[key]
    let input: StepInput
    if (choose) input = choose(g)
    else {
      const spec = stepSpec(g, step)
      input = spec.count === 0 ? { targetIds: [] } : spec.optional ? { targetIds: [], passed: true } : { targetIds: spec.candidates.slice(0, spec.count).map((c) => c.id) }
    }
    g = submitStep(g, step.id, input)
  }
  throw new Error('nuit infinie')
}
const toDay = (g: Game) => openDiscussion(endNight(g))
const noExecution = (g: Game) => startNextNight(closeJudgment(openNominations(g)))
const T = (...names: string[]) => (g: Game): StepInput => ({ targetIds: names.map((n) => id(g, n)) })
const PASS = (): StepInput => ({ targetIds: [], passed: true })
/** Choix par défaut d'un réveil : rien, passer, ou les premières cibles. */
function auto(g: Game): StepInput {
  const sp = stepSpec(g, currentStep(g)!)
  return sp.count === 0 ? { targetIds: [] } : sp.optional ? PASS() : { targetIds: sp.candidates.slice(0, sp.count).map((c) => c.id) }
}
/** Réponse vraie donnée au réveil d'un rôle cette nuit. */
const answer = (g: Game, roleId: string) => (g.night ?? g.nightHistory.at(-1))!.records.find((r) => r.roleId === roleId && r.kind === 'role')?.truth
const night2 = (g: Game, n1: Choices = {}) => noExecution(toDay(playNight(g, n1)))

const BASE7 = ['armitage', 'peaslee', 'zann', 'angell', 'olmstead', 'curwen', 'castro']

describe('composition et scripts', () => {
  it('accepte 7 à 12 joueurs avec la répartition du catalogue fondateur', () => {
    for (const n of [7, 8, 9, 10, 11, 12]) {
      const roles = randomComposition(n, () => 0.42, 'arkham')
      expect(roles).toHaveLength(n)
      expect(checkComposition(roles, n, 'arkham').errors).toEqual([])
    }
    expect(() => setPlayers(createGame(), Array.from({ length: 13 }, (_, i) => `J${i}`))).toThrow(/7 à 12/)
  })
  it('répartition de BotC, variante du catalogue admise à 7 ; à 8 un Marqué est obligatoire', () => {
    expect(checkComposition(['armitage', 'peaslee', 'zann', 'angell', 'ammi', 'curwen', 'castro'], 7, 'arkham').errors).toEqual([])
    expect(checkComposition(['armitage', 'peaslee', 'zann', 'angell', 'ammi', 'dyer', 'curwen', 'castro'], 8, 'arkham').errors.join()).toMatch(/Répartition/)
    // 9 joueurs : 5 / 2 / 1 / 1 comme BotC ; l'ancienne répartition à 3 méchants est refusée.
    expect(checkComposition(['armitage', 'peaslee', 'zann', 'angell', 'ammi', 'slater', 'derby', 'curwen', 'castro'], 9, 'arkham').errors).toEqual([])
    expect(checkComposition(['armitage', 'peaslee', 'zann', 'angell', 'ammi', 'slater', 'keziah', 'curwen', 'castro'], 9, 'arkham').errors.join()).toMatch(/Répartition/)
  })
  it('refuse les rôles candidats et les scripts non jouables', () => {
    expect(checkComposition(['armitage', 'peaslee', 'zann', 'angell', 'olmstead', 'curwen', 'hastur'], 7).errors.join()).toMatch(/pas encore jouable/)
    expect(() => setScript(createGame(), 'innsmouth')).toThrow(/pas encore jouable/)
  })
  it('signale les garde-fous du MJ sans bloquer', () => {
    const c = checkComposition(['willett', 'peaslee', 'zann', 'angell', 'derby', 'keziah', 'castro'], 7, 'arkham')
    expect(c.errors).toEqual([])
    expect(c.warnings.join()).toMatch(/Aliéniste sans Corrupteur/)
    expect(c.warnings.join()).toMatch(/Lié/)
  })
  it('donne 3 bluffs parmi les Investigateurs absents du script', () => {
    const g = game(BASE7)
    expect(g.bluffs).toHaveLength(3)
    for (const b of g.bluffs) expect(g.players.some((p) => p.roleId === b)).toBe(false)
    let s = setPlayers(createGame(), BASE7)
    s = assignRoles(s, Object.fromEntries(s.players.map((p, i) => [p.id, BASE7[i]!])))
    expect(() => setBluffs(s, ['armitage'])).toThrow(/absent/)
  })
})

describe('apparences de camp (§6.1)', () => {
  it('Sang-Maudit, puis Sorcière, puis Nyarlathotep : le dernier l’emporte', () => {
    let g = game(['armitage', 'peaslee', 'zann', 'angell', 'olmstead', 'keziah', 'nyarla'])
    g = playNight(g, { olmstead: T('zann'), keziah: T('zann'), nyarla: T('peaslee'), armitage: T('olmstead', 'angell') })
    expect(apparentFaction(g, id(g, 'olmstead'))).toBe('cultist')
    expect(apparentFaction(g, id(g, 'zann'))).toBe('investigator') // Sorcière après Sang-Maudit
    expect(apparentFaction(g, id(g, 'peaslee'))).toBe('cultist') // déguisé par Nyarlathotep
    expect(apparentFaction(g, id(g, 'nyarla'))).toBe('investigator')
    expect(apparentFaction(g, id(g, 'nyarla'), 'munoz')).toBe('investigator')
    expect(answer(g, 'armitage')).toBe('NON')
  })
  it('les apparences s’éteignent à l’ouverture de la nuit suivante', () => {
    let g = game(BASE7)
    g = playNight(g, { olmstead: T('zann') })
    expect(apparentFaction(g, id(g, 'zann'))).toBe('cultist')
    g = noExecution(toDay(g))
    expect(apparentFaction(g, id(g, 'zann'))).toBe('investigator')
  })
})

describe('Investigateurs', () => {
  it('Érudit : jamais le même joueur deux nuits de suite', () => {
    const g = night2(game(BASE7), { armitage: T('peaslee', 'zann') })
    const s = g.night!.steps.find((x) => x.roleId === 'armitage')!
    const names = stepSpec(g, s).candidates.map((c) => c.name)
    expect(names).not.toContain('peaslee')
    expect(names).not.toContain('zann')
    expect(names).toContain('angell')
  })
  it('Guetteur : si la cible a visé deux joueurs, chacune des deux réponses est vraie', () => {
    const g = playNight(game(BASE7), {
      armitage: T('zann', 'angell'),
      peaslee: (x) => ({ targetIds: [id(x, 'armitage')], answer: 'angell' }),
    })
    const rec = g.night!.records.find((r) => r.roleId === 'peaslee')!
    expect(rec.given).toBe('angell')
    expect(rec.truth).toBe('angell')
    expect(rec.summary).not.toMatch(/vrai :/)
  })
  it('Témoin : un Cultiste parmi les deux voisins vivants', () => {
    const g = playNight(game(['ammi', 'peaslee', 'zann', 'angell', 'armitage', 'curwen', 'castro']), { ammi: T('armitage') })
    expect(answer(g, 'ammi')).toBe('OUI')
  })
  it('Guetteur : une des cibles de la nuit, au choix du MJ, ou personne', () => {
    let g = game(['armitage', 'zann', 'angell', 'olmstead', 'curwen', 'castro', 'peaslee'])
    g = night2(g)
    g = playNight(g, { castro: T('zann'), peaslee: T('castro') })
    expect(answer(g, 'peaslee')).toBe('zann')
    let k = game(['armitage', 'zann', 'angell', 'olmstead', 'curwen', 'castro', 'peaslee'])
    for (let guard = 0; guard < 20; guard++) {
      const s = currentStep(k)!
      if (s.roleId === 'peaslee') break
      k = submitStep(k, s.id, s.roleId === 'armitage' ? T('zann', 'angell')(k) : auto(k))
    }
    const prevA = previewStep(k, currentStep(k)!.id, T('armitage')(k))
    expect(prevA.options).toEqual(['zann', 'angell'])
    const prevB = previewStep(k, currentStep(k)!.id, T('castro')(k))
    expect(prevB.truth).toBe('personne')
  })
  it('Aliéniste : détecte et guérit la Folie avant les rôles d’information', () => {
    let g = game(['willett', 'peaslee', 'zann', 'angell', 'armitage', 'curwen', 'castro'])
    g = playNight(g, { curwen: T('armitage'), willett: T('armitage') })
    expect(answer(g, 'willett')).toBe('OUI')
    expect(isMad(g, id(g, 'armitage'))).toBe(false)
    expect(g.night!.records.find((r) => r.roleId === 'armitage')!.mad).toBe(false)
  })
  it('Médium : à partir de la nuit 2, deux fois, rôle exact d’un mort', () => {
    let g = game(['wilmarth', 'peaslee', 'zann', 'angell', 'armitage', 'curwen', 'castro'])
    g = night2(g)
    g = playNight(g, { castro: T('peaslee'), wilmarth: PASS })
    g = noExecution(toDay(g))
    g = playNight(g, { castro: T('zann'), wilmarth: T('peaslee') })
    expect(answer(g, 'wilmarth')).toBe('Guetteur')
    expect(P(g, 'wilmarth').usesRemaining).toBe(1)
  })
  it('Explorateur : une fois, de nuit, combien de Cultistes parmi trois', () => {
    let g = game(['dyer', 'peaslee', 'zann', 'angell', 'olmstead', 'curwen', 'castro'])
    g = playNight(g, { olmstead: T('zann'), dyer: T('zann', 'curwen', 'angell') })
    expect(answer(g, 'dyer')).toBe('2')
    expect(P(g, 'dyer').usesRemaining).toBe(0)
    g = noExecution(toDay(g))
    expect(g.night!.steps.some((s) => s.roleId === 'dyer')).toBe(false)
  })
  it('Veilleur, puis Cthulhu choisit une autre cible (une fois)', () => {
    let g = game(BASE7)
    g = night2(g)
    g = playNight(g, { zann: T('peaslee'), castro: T('peaslee'), retry: T('angell') })
    expect(P(g, 'peaslee').alive).toBe(true)
    expect(P(g, 'angell').alive).toBe(false)
    expect(P(g, 'castro').usesRemaining).toBe(0)
    g = noExecution(toDay(g))
    g = playNight(g, { zann: T('armitage'), castro: T('armitage') })
    expect(g.night!.steps.some((s) => s.kind === 'retry')).toBe(false)
  })
  it('Cthulhu qui renonce garde son second choix', () => {
    let g = game(BASE7)
    g = night2(g)
    g = playNight(g, { zann: T('peaslee'), castro: T('peaslee'), retry: PASS })
    expect(P(g, 'castro').usesRemaining).toBe(1)
  })
  it('Réanimateur : apprend l’assassinat et ramène la victime avec son pouvoir', () => {
    let g = game(['west', 'peaslee', 'zann', 'angell', 'olmstead', 'curwen', 'castro'])
    g = night2(g)
    g = playNight(g, { castro: T('zann'), west: T('zann') })
    expect(answer(g, 'west')).toBe('OUI')
    expect(P(g, 'zann').alive).toBe(true)
    g = endNight(g)
    expect(g.publicAnnouncement).toMatch(/Personne/)
  })
  it('Réanimateur sans victime : il apprend seulement qu’il n’y a pas eu d’assassinat', () => {
    let g = game(['west', 'peaslee', 'zann', 'angell', 'olmstead', 'curwen', 'castro'])
    g = night2(g)
    g = playNight(g, { castro: PASS })
    expect(answer(g, 'west')).toBe('NON')
    expect(P(g, 'west').usesRemaining).toBe(1)
  })
  it('Leurre : le meurtre est redirigé, avant la protection de la cible finale', () => {
    let g = game(['danforth', 'peaslee', 'zann', 'angell', 'olmstead', 'curwen', 'castro'])
    g = night2(g)
    g = playNight(g, { danforth: T('peaslee', 'castro'), castro: T('peaslee') })
    expect(P(g, 'castro').alive).toBe(false)
    g = endNight(g)
    expect(g.win?.winner).toBe('investigator')
  })
  it('Leurre : le Grand Prêtre tué en pleine nuit arrête la partie, le Réanimateur ne se réveille pas', () => {
    let g = game(['danforth', 'west', 'zann', 'angell', 'olmstead', 'curwen', 'castro'])
    g = night2(g)
    g = playNight(g, { danforth: T('danforth', 'castro'), castro: T('danforth'), west: T('castro') })
    expect(P(g, 'castro').alive).toBe(false)
    expect(g.night!.records.some((r) => r.roleId === 'west')).toBe(false)
    expect(currentStep(g)).toBeNull()
    g = endNight(g)
    expect(g.win?.winner).toBe('investigator')
  })
  it('Archiviste : seulement les noms valides, un seul ou « personne » s’il en manque', () => {
    const setup = (deadNames: string[]) => {
      const g = game(['angell', 'peaslee', 'zann', 'armitage', 'olmstead', 'curwen', 'castro'])
      for (const n of deadNames) P(g, n).alive = false
      return g
    }
    let g = playNight(setup(['zann']), { olmstead: T('peaslee'), curwen: T('olmstead') })
    expect(answer(g, 'angell')).toBe('armitage')
    g = playNight(setup(['zann', 'armitage']), { olmstead: T('peaslee'), curwen: T('olmstead') })
    expect(answer(g, 'angell')).toBe('personne')
  })
  it('Policier : garde à vue de nuit, le Grand Prêtre ne tue pas, annonce à l’aube', () => {
    let g = game(['legrasse', 'peaslee', 'zann', 'angell', 'olmstead', 'curwen', 'castro'])
    g = night2(g)
    g = playNight(g, { legrasse: T('castro') })
    expect(g.night!.records.some((r) => r.roleId === 'castro')).toBe(false)
    g = endNight(g)
    expect(g.publicAnnouncement).toMatch(/castro a passé la nuit en garde à vue/)
  })
  it('Policier : la cible en garde à vue ne peut pas être assassinée', () => {
    let g = game(['legrasse', 'peaslee', 'zann', 'angell', 'olmstead', 'curwen', 'nyarla'])
    g = night2(g)
    g = playNight(g, { legrasse: T('peaslee'), nyarla: T('peaslee') })
    expect(P(g, 'peaslee').alive).toBe(true)
  })
  it('Exorciste : un Servant meurt ; un échec et un bluff ne font rien', () => {
    let g = toDay(playNight(game(['merian', 'peaslee', 'zann', 'angell', 'olmstead', 'curwen', 'castro']), { curwen: T('zann') }))
    const bluff = useExorcism(g, id(g, 'peaslee'), id(g, 'curwen'))
    expect(P(bluff, 'curwen').alive).toBe(true)
    expect(bluff.dayPowers[0]!.given).toBe('rien')
    const miss = useExorcism(g, id(g, 'merian'), id(g, 'zann'))
    expect(miss.dayPowers[0]!.given).toBe('rien')
    expect(isMad(miss, id(miss, 'merian'))).toBe(false)
    g = useExorcism(g, id(g, 'merian'), id(g, 'curwen'))
    expect(P(g, 'curwen').alive).toBe(false)
    expect(() => useExorcism(g, id(g, 'merian'), id(g, 'castro'))).not.toThrow()
    expect(useExorcism(g, id(g, 'merian'), id(g, 'olmstead')).dayPowers.at(-1)!.bluff).toBe(true)
  })
})

describe('Marqués', () => {
  it('Fanatique : une fois, le camp du joueur nommé ; le Grand Prêtre lui apparaît Investigateur', () => {
    let g = game(['munoz', 'peaslee', 'zann', 'angell', 'armitage', 'curwen', 'castro'])
    g = night2(g)
    g = playNight(g, { munoz: T('castro') })
    expect(answer(g, 'munoz')).toBe('Investigateur')
    expect(P(g, 'munoz').usesRemaining).toBe(0)
  })
  it('Voué : le Grand Prêtre apprend identité et rôle ; jamais deux fois le même joueur', () => {
    let g = game(['slater', 'peaslee', 'zann', 'angell', 'armitage', 'curwen', 'castro'])
    g = playNight(g, { slater: T('zann') })
    const vow = g.night!.records.find((r) => r.kind === 'vow_wake')!
    expect(vow.truth).toBe('zann : Veilleur')
    expect(vow.playerId).toBe(id(g, 'castro'))
    g = noExecution(toDay(g))
    const s = g.night!.steps.find((x) => x.roleId === 'slater')!
    expect(stepSpec(g, s).candidates.map((c) => c.name)).not.toContain('zann')
  })
  it('Lié : meurt avec le joueur exécuté, avant la vérification de victoire', () => {
    let g = game(['derby', 'peaslee', 'zann', 'angell', 'armitage', 'curwen', 'castro'])
    g = toDay(playNight(g, { derby: T('castro') }))
    g = recordDayResult(g, id(g, 'castro'))
    expect(P(g, 'derby').alive).toBe(false)
    expect(P(g, 'derby').deathCause).toBe('lien')
    expect(g.win?.winner).toBe('investigator')
  })
  it('Sang-Maudit : jamais la même cible deux nuits de suite', () => {
    let g = game(BASE7)
    g = night2(g, { olmstead: T('zann') })
    const s = g.night!.steps.find((x) => x.roleId === 'olmstead')!
    expect(stepSpec(g, s).candidates.map((c) => c.name)).not.toContain('zann')
  })
})

describe('Servants et Grands Prêtres', () => {
  it('Corrupteur : la Folie fausse les informations mais pas les actions', () => {
    let g = game(BASE7)
    g = night2(g)
    g = playNight(g, { curwen: T('zann'), zann: T('peaslee'), castro: T('peaslee'), retry: PASS })
    expect(P(g, 'peaslee').alive).toBe(true)
  })
  it('variante « la Folie bloque les actions » : le Veilleur fou ne protège pas', () => {
    let g = game(BASE7, ['folie_bloque'])
    g = night2(g)
    g = playNight(g, { curwen: T('zann'), zann: T('peaslee'), castro: T('peaslee') })
    expect(P(g, 'peaslee').alive).toBe(false)
  })
  it('Corrupteur : un joueur fou peut recevoir une réponse fausse choisie par le MJ', () => {
    let g = game(BASE7)
    for (let guard = 0; guard < 20; guard++) {
      const s = currentStep(g)!
      if (s.roleId === 'armitage') break
      g = submitStep(g, s.id, s.roleId === 'curwen' ? T('armitage')(g) : auto(g))
    }
    const s = currentStep(g)!
    const prev = previewStep(g, s.id, T('peaslee', 'zann')(g))
    expect(prev.mad).toBe(true)
    g = submitStep(g, s.id, { ...T('peaslee', 'zann')(g), answer: 'NON' })
    const rec = g.night!.records.at(-1)!
    expect(rec.truth).toBe('OUI')
    expect(rec.given).toBe('NON')
  })
  it('Espion : apprend le rôle exact, sans Folie', () => {
    const g = playNight(game(['armitage', 'peaslee', 'zann', 'angell', 'olmstead', 'suydam', 'castro']), { suydam: T('peaslee') })
    expect(answer(g, 'suydam')).toBe('Guetteur')
    expect(isMad(g, id(g, 'peaslee'))).toBe(false)
  })
  it('Hypnotiseur : l’exécuté survit une fois, puis le pouvoir est perdu', () => {
    let g = game(['armitage', 'peaslee', 'zann', 'angell', 'olmstead', 'asenath', 'castro'])
    g = toDay(playNight(g, { asenath: T('castro') }))
    g = recordDayResult(g, id(g, 'castro'))
    expect(P(g, 'castro').alive).toBe(true)
    expect(g.judgment!.outcome).toBe('cancelled_by_hypnosis')
    expect(P(g, 'asenath').usesRemaining).toBe(0)
    g = startNextNight(g)
    expect(g.night!.steps.some((s) => s.roleId === 'asenath')).toBe(false)
  })
  it('Hypnotiseur : ne sauve pas un autre joueur que sa cible', () => {
    let g = game(['armitage', 'peaslee', 'zann', 'angell', 'olmstead', 'asenath', 'castro'])
    g = toDay(playNight(g, { asenath: T('asenath') }))
    g = recordDayResult(g, id(g, 'peaslee'))
    expect(P(g, 'peaslee').alive).toBe(false)
    expect(P(g, 'asenath').usesRemaining).toBe(1)
  })
  it('Nyarlathotep : déguisement N1, puis meurtre et second déguisement', () => {
    let g = game(['armitage', 'peaslee', 'zann', 'angell', 'olmstead', 'curwen', 'nyarla'])
    g = playNight(g, { nyarla: T('zann') })
    expect(g.night!.kills).toHaveLength(0)
    g = noExecution(toDay(g))
    g = playNight(g, { nyarla: T('peaslee'), disguise: T('armitage') })
    expect(P(g, 'peaslee').alive).toBe(false)
    expect(apparentFaction(g, id(g, 'armitage'))).toBe('cultist')
    expect(P(g, 'nyarla').usesRemaining).toBe(0)
    g = noExecution(toDay(g))
    expect(g.night!.steps.some((s) => s.kind === 'disguise')).toBe(false)
  })
  it('victoire du Culte quand il ne reste que deux vivants', () => {
    let g = night2(game(BASE7))
    g = toDay(playNight(g, { zann: T('peaslee'), castro: T('armitage') }))
    g = startNextNight(recordDayResult(g, id(g, 'peaslee')))
    g = toDay(playNight(g, { zann: T('angell'), castro: T('zann') }))
    g = startNextNight(recordDayResult(g, id(g, 'angell')))
    expect(g.win).toBeNull()
    g = endNight(playNight(g, { castro: T('olmstead') }))
    expect(g.win?.winner).toBe('cultist')
  })
  it('un jour sans exécution ne termine pas la partie', () => {
    const g = recordDayResult(toDay(playNight(game(BASE7))), null)
    expect(g.win).toBeNull()
    expect(g.judgment!.outcome).toBe('none')
  })
})

describe('victoire des Investigateurs (décision validée)', () => {
  it('Grand Prêtre exécuté : les Investigateurs gagnent même si des Servants sont vivants', () => {
    const roles = ['armitage', 'peaslee', 'zann', 'angell', 'ammi', 'dyer', 'west', 'curwen', 'keziah', 'castro']
    const g = recordDayResult(toDay(playNight(game(roles))), null)
    const end = recordDayResult(toDay(playNight(startNextNight(g))), id(g, 'castro'))
    expect(P(end, 'curwen').alive && P(end, 'keziah').alive).toBe(true)
    expect(end.win?.winner).toBe('investigator')
    expect(end.phase).toBe('GAME_OVER')
  })
})

describe('variante B : Témoin ancré', () => {
  // Sièges : Témoin 0, Érudit 1, Veilleur 2, Archiviste 3, Guetteur 4, Corrupteur 5, Cthulhu 6.
  const ROLES_B = ['ammi_ancre', 'armitage', 'zann', 'angell', 'peaslee', 'curwen', 'castro']
  const V = ['temoin_ancre']
  const rec = (g: Game) => (g.night ?? g.nightHistory.at(-1))!.records.find((r) => r.roleId === 'ammi_ancre')!
  it('n’est jouable qu’avec sa variante, qui retire le Témoin V1 du script', () => {
    expect(checkComposition(ROLES_B, 7, 'arkham').errors.join()).toMatch(/pas jouable/)
    expect(checkComposition(ROLES_B, 7, 'arkham', V).errors).toEqual([])
    expect(checkComposition(['ammi', ...ROLES_B.slice(1)], 7, 'arkham', V).errors.join()).toMatch(/Témoin/)
  })
  it('nuit 1 : choix obligatoire d’une ancre autre que soi', () => {
    const g = game(ROLES_B, V)
    let step = currentStep(g)
    let x = g
    while (step && step.roleId !== 'ammi_ancre') { x = submitStep(x, step.id, auto(x)); step = currentStep(x) }
    const sp = stepSpec(x, step!)
    expect(sp.optional).toBe(false)
    expect(sp.candidates.map((c) => c.name)).not.toContain('ammi_ancre')
  })
  it('garde son ancre sans rien choisir, et lit la même place chaque nuit', () => {
    let g = playNight(game(ROLES_B, V), { ammi_ancre: T('angell') })
    expect(answer(g, 'ammi_ancre')).toBe('NON') // voisins : Veilleur, Guetteur
    g = playNight(night2(g, { ammi_ancre: T('angell') }), { ammi_ancre: PASS })
    expect(g.anchor).toEqual({ targetId: id(g, 'angell'), changed: false })
    expect(rec(g).targetIds).toEqual([id(g, 'angell')]) // le Guetteur voit l'ancre
    expect(rec(g).summary).toMatch(/garde son ancre/)
  })
  it('change d’ancre une seule fois', () => {
    let g = playNight(game(ROLES_B, V), { ammi_ancre: T('angell') })
    g = playNight(noExecution(toDay(g)), { ammi_ancre: T('peaslee') })
    expect(answer(g, 'ammi_ancre')).toBe('OUI') // voisins : Archiviste, Corrupteur
    expect(g.anchor?.changed).toBe(true)
    g = noExecution(toDay(g))
    let step = currentStep(g)
    while (step && step.roleId !== 'ammi_ancre') { g = submitStep(g, step.id, auto(g)); step = currentStep(g) }
    expect(stepSpec(g, step!).count).toBe(0)
  })
  it('décès d’un voisin : les voisins vivants sont recalculés', () => {
    let g = playNight(game(ROLES_B, V), { ammi_ancre: T('angell') })
    g = playNight(noExecution(toDay(g)), { castro: T('peaslee'), ammi_ancre: PASS })
    g = playNight(noExecution(toDay(g)), { ammi_ancre: PASS })
    expect(P(g, 'peaslee').alive).toBe(false)
    expect(answer(g, 'ammi_ancre')).toBe('OUI') // Veilleur et Corrupteur
  })
  it('décès de l’ancre : la place reste observée, sans le mort', () => {
    let g = playNight(game(ROLES_B, V), { ammi_ancre: T('peaslee') })
    g = playNight(noExecution(toDay(g)), { castro: T('peaslee'), ammi_ancre: PASS })
    g = playNight(noExecution(toDay(g)), { ammi_ancre: PASS })
    expect(answer(g, 'ammi_ancre')).toBe('OUI') // Archiviste et Corrupteur
    expect(rec(g).targetIds).toEqual([id(g, 'peaslee')])
  })
  it('setVariants échange le Témoin dans la composition, dans les deux sens', () => {
    let g = setPlayers(createGame(), ['A', 'B', 'C', 'D', 'E', 'F', 'G'])
    g = assignRoles(g, { [g.players[0]!.id]: 'ammi' })
    g = setVariants(g, V)
    expect(g.players[0]!.roleId).toBe('ammi_ancre')
    g = setVariants(g, [])
    expect(g.players[0]!.roleId).toBe('ammi')
  })
})

describe('variante C : Justicier', () => {
  const ROLES_C = ['justicier', 'armitage', 'zann', 'angell', 'peaslee', 'curwen', 'castro']
  const V = ['justicier']
  const executeJ = (g: Game) => recordDayResult(toDay(g), id(g, 'justicier'))
  it('exécuté le lendemain de sa désignation : apprend le rôle exact, usage consommé', () => {
    const g = executeJ(playNight(game(ROLES_C, V), { curwen: T('zann'), justicier: T('curwen') }))
    const rec = g.dayPowers.find((d) => d.roleId === 'justicier')!
    expect(rec.truth).toBe('Corrupteur')
    expect(rec.mad).toBe(false)
    expect(P(g, 'justicier').usesRemaining).toBe(0)
    expect(g.win).toBeNull()
  })
  it('sans désignation, ou désignation de la veille d’avant : rien, usage conservé', () => {
    const g1 = executeJ(playNight(game(ROLES_C, V)))
    expect(g1.dayPowers.some((d) => d.roleId === 'justicier')).toBe(false)
    let g = playNight(game(ROLES_C, V), { justicier: T('curwen') })
    g = executeJ(playNight(noExecution(toDay(g)), { justicier: PASS }))
    expect(g.dayPowers.some((d) => d.roleId === 'justicier')).toBe(false)
    expect(P(g, 'justicier').usesRemaining).toBe(1)
  })
  it('exécution empêchée par l’Hypnotiseur : rien ne se déclenche', () => {
    const roles = ['justicier', 'armitage', 'zann', 'angell', 'peaslee', 'asenath', 'castro']
    const g = executeJ(playNight(game(roles, V), { asenath: T('justicier'), justicier: T('castro') }))
    expect(P(g, 'justicier').alive).toBe(true)
    expect(g.dayPowers.some((d) => d.roleId === 'justicier')).toBe(false)
    expect(P(g, 'justicier').usesRemaining).toBe(1)
  })
  it('frappé de Folie : la lecture est signalée comme falsifiable', () => {
    const g = executeJ(playNight(game(ROLES_C, V), { curwen: T('justicier'), justicier: T('castro') }))
    const rec = g.dayPowers.find((d) => d.roleId === 'justicier')!
    expect(rec.truth).toBe('Prêtre de Cthulhu')
    expect(rec.mad).toBe(true)
  })
})
