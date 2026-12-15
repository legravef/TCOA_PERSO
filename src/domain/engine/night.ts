import type { Game, KillResult, NightState, NightStep, Player, StepRecord } from '@/domain/types'
import { PLAYABLE_ROLES, applyVariants, getRole, getScript } from '@/domain/catalog'
import {
  addLog, apparentFaction, checkVictory, clone, fail, findByRole, getPlayer, hasUsesLeft, isMad, livingNeighbours,
  livingOf, madnessBlocks, nameOf, newId, priestOf, requirePhase, touch,
} from './helpers'

export const NO_DEATH_MESSAGE = 'Personne n’est mort cette nuit'

/*
 * Ordre de nuit (Arkham V1). Principes :
 * - le Policier en premier : son prisonnier ne doit pas agir ;
 * - les apparences (Sang-Maudit, Sorcière) et la Folie avant toute détection ;
 * - l'Aliéniste après le Corrupteur et avant les rôles d'information ;
 * - le Réanimateur après le Grand Prêtre ; le Guetteur en dernier (il voit toutes les cibles de la nuit).
 */
const PRIEST = '__priest__'
const ORDER_N1 = ['olmstead', 'curwen', 'keziah', 'asenath', 'suydam', 'derby', 'slater', PRIEST, 'willett', 'angell', 'armitage', 'ammi', 'ammi_ancre', 'dyer', 'peaslee', 'justicier']
const ORDER = ['legrasse', 'olmstead', 'curwen', 'keziah', 'asenath', 'suydam', 'derby', 'slater', 'zann', 'danforth', PRIEST, 'west', 'willett', 'armitage', 'ammi', 'ammi_ancre', 'dyer', 'wilmarth', 'munoz', 'peaslee', 'justicier']

/** Rôles dont le joueur reçoit une information (la Folie peut la fausser). */
const INFO_ROLES = ['armitage', 'ammi', 'ammi_ancre', 'peaslee', 'willett', 'wilmarth', 'angell', 'dyer', 'west', 'munoz', 'suydam']

/* ------------------------------------------------------------ qui se réveille */

export function inCustody(game: Game, playerId: string, night = game.nightNumber): boolean {
  return !!game.custody && game.custody.night === night && game.custody.playerId === playerId
}

/** Cibles interdites ce soir car choisies la nuit précédente par ce joueur. */
function bannedYesterday(game: Game, playerId: string): string[] {
  const last = game.lastTargets[playerId]
  return last && last.night === game.nightNumber - 1 ? last.ids : []
}

function vowCandidates(game: Game, p: Player): Player[] {
  return livingOf(game).filter((x) => x.id !== p.id && !game.vowChosen.includes(x.id))
}

/** Le joueur doit-il être réveillé pour son pouvoir cette nuit ? (hors garde à vue, vérifiée au moment du réveil) */
export function wakesTonight(game: Game, p: Player, night: number): boolean {
  if (!p.alive) return false
  const role = getRole(p.roleId)
  if (!role || (role.status !== 'reference' && role.status !== 'variant')) return false
  if (role.category === 'priest') return night >= 2 || role.id === 'nyarla'
  switch (role.id) {
    case 'olmstead': case 'curwen': case 'keziah': case 'suydam': case 'derby':
    case 'armitage': case 'ammi': case 'ammi_ancre': case 'peaslee': case 'willett':
      return true
    case 'asenath': case 'dyer': case 'justicier': return hasUsesLeft(p)
    case 'slater': return vowCandidates(game, p).length > 0
    case 'angell': return night === 1
    case 'legrasse': case 'danforth': case 'munoz': return night >= 2 && hasUsesLeft(p)
    case 'zann': case 'west': return night >= 2
    case 'wilmarth': return night >= 2 && hasUsesLeft(p) && game.players.some((x) => !x.alive)
    default: return false
  }
}

function buildSteps(game: Game, night: number): NightStep[] {
  const steps: NightStep[] = []
  if (night === 1) steps.push({ id: newId(), kind: 'cult_intro', playerId: null, roleId: null })
  for (const key of night === 1 ? ORDER_N1 : ORDER) {
    const p = key === PRIEST ? priestOf(game) : findByRole(game, key)
    if (!p || !wakesTonight(game, p, night)) continue
    steps.push({ id: newId(), kind: 'role', playerId: p.id, roleId: p.roleId })
    // Nyarlathotep : à partir de la nuit 2, son déguisement supplémentaire suit le meurtre.
    if (p.roleId === 'nyarla' && night >= 2 && hasUsesLeft(p)) steps.push({ id: newId(), kind: 'disguise', playerId: p.id, roleId: p.roleId })
  }
  return steps
}

/** Ouvre une nuit : les effets de la veille se dissipent, les réveils sont calculés. */
export function beginNight(g: Game): Game {
  g.nightNumber += 1
  g.phase = 'NIGHT'
  g.publicAnnouncement = null
  g.night = { night: g.nightNumber, steps: buildSteps(g, g.nightNumber), records: [], protectedId: null, danforthPair: null, kills: [], deaths: [] }
  addLog(g, `Nuit ${g.nightNumber} ouverte.`)
  return g
}

/* ------------------------------------------------------------ progression */

function requireNight(g: Game): NightState {
  requirePhase(g, 'NIGHT')
  if (!g.night) fail('Aucune nuit en cours.')
  return g.night
}

/** Une étape est sautée si son joueur est mort entre-temps ou placé en garde à vue cette nuit. */
export function stepActive(game: Game, step: NightStep): boolean {
  // Grand Prêtre mort en pleine nuit (meurtre redirigé par le Leurre) : la partie s'arrête, plus aucun réveil.
  const priest = priestOf(game)
  if (game.night && priest && !priest.alive) return false
  if (step.kind === 'cult_intro' || !step.playerId) return true
  const p = getPlayer(game, step.playerId)
  if (!p.alive) return false
  if (step.kind === 'vow_wake') return true
  return !inCustody(game, p.id)
}

export function currentStep(game: Game): NightStep | null {
  const n = game.night
  if (!n) return null
  return n.steps.find((s) => stepActive(game, s) && !n.records.some((r) => r.stepId === s.id)) ?? null
}

export function nightComplete(game: Game): boolean {
  return !!game.night && currentStep(game) === null
}

/* ------------------------------------------------------------ ce que demande un réveil */

export type PriestMode = 'kill' | 'disguise'

export interface StepSpec {
  /** Nombre de cibles à désigner (0 = aucune). */
  count: 0 | 1 | 2 | 3
  candidates: Player[]
  /** Le joueur peut ne rien faire. */
  optional: boolean
  /** Ce que le MJ dit en réveillant le joueur. */
  prompt: string
  /** Le joueur choisit lui-même sur un écran privé (Grand Prêtre). */
  privateChoice?: boolean
  /** Libellé du choix du Grand Prêtre (« Tuer », « Déguiser »). */
  action?: string
}

export function stepSpec(game: Game, step: NightStep): StepSpec {
  const spec = rawStepSpec(game, step)
  // Plus assez de cibles : le MJ passe le réveil.
  return spec.count > 0 && spec.candidates.length < spec.count ? { ...spec, optional: true } : spec
}

/** Victimes du meurtre cette nuit (pour le Réanimateur). */
function murderedTonight(game: Game): Player[] {
  const n = game.night
  if (!n) return []
  return game.players.filter((x) => n.deaths.includes(x.id) && x.deathCause === 'meurtre')
}

function firstKill(game: Game): KillResult | undefined {
  return game.night?.kills.find((k) => !k.retry)
}

function rawStepSpec(game: Game, step: NightStep): StepSpec {
  const living = livingOf(game)
  const p = step.playerId ? getPlayer(game, step.playerId) : null
  const others = living.filter((x) => x.id !== p?.id)
  const none: StepSpec = { count: 0, candidates: [], optional: false, prompt: '' }
  if (step.kind === 'cult_intro') return { ...none, prompt: 'Réveillez le Grand Prêtre et ses Servants ensemble : ils se reconnaissent. Montrez au Grand Prêtre ses trois bluffs.' }
  if (!p) return none
  if (step.kind === 'vow_wake') return { ...none, prompt: 'Réveillez le Grand Prêtre : montrez-lui le joueur désigné par le Voué et son rôle exact.' }
  if (step.kind === 'retry') {
    const first = firstKill(game)
    return { count: 1, candidates: others.filter((x) => x.id !== first?.targetId), optional: true, privateChoice: true, action: 'Tuer', prompt: 'Ta cible a survécu. Choisis-tu une autre victime ? (une fois par partie)' }
  }
  if (step.kind === 'disguise') return { count: 1, candidates: others, optional: true, privateChoice: true, action: 'Déguiser', prompt: 'Utiliser ton second déguisement ? Ce joueur apparaîtra membre du Culte, et toi Investigateur, jusqu’à la nuit suivante.' }
  const role = getRole(p.roleId)!
  if (role.category === 'priest') {
    if (role.id === 'nyarla' && game.nightNumber === 1) {
      return { count: 1, candidates: others, optional: true, privateChoice: true, action: 'Déguiser', prompt: 'Qui Nyarlathotep déguise-t-il en membre du Culte jusqu’à la nuit suivante ?' }
    }
    return { count: 1, candidates: others, optional: true, privateChoice: true, action: 'Tuer', prompt: 'Qui le Grand Prêtre veut-il tuer ?' }
  }
  switch (role.id) {
    case 'armitage': {
      const banned = bannedYesterday(game, p.id)
      return { count: 2, candidates: others.filter((x) => !banned.includes(x.id)), optional: false, prompt: 'Choisis deux joueurs : sont-ils du même camp ?' }
    }
    case 'ammi': return { count: 1, candidates: living, optional: false, prompt: 'Choisis un joueur : un membre du Culte est-il l’un de ses deux voisins vivants ?' }
    case 'peaslee': return { count: 1, candidates: others, optional: false, prompt: 'Choisis un joueur : qui a-t-il ciblé cette nuit ?' }
    case 'willett': return { count: 1, candidates: others, optional: false, prompt: 'Choisis un joueur : est-il frappé de Folie ? S’il l’est, tu le guéris.' }
    case 'ammi_ancre': {
      const a = game.anchor
      if (!a) return { count: 1, candidates: others, optional: false, prompt: 'Choisis l’emplacement que tu observeras (un autre joueur vivant) : un membre du Culte est-il l’un de ses deux voisins vivants ?' }
      const at = nameOf(game, a.targetId)
      if (a.changed) return { ...none, prompt: `Lecture de l’ancre (place de ${at}) : un membre du Culte est-il l’un de ses deux voisins vivants ? Changement d’ancre déjà utilisé.` }
      return { count: 1, candidates: others.filter((x) => x.id !== a.targetId), optional: true, prompt: `Garder l’ancre (place de ${at}) — « Ne fait rien » — ou la changer, une fois par partie, pour un autre joueur vivant ?` }
    }
    case 'justicier': return { count: 1, candidates: others, optional: true, prompt: 'Désigner un joueur ? Si tu es exécuté demain, tu apprendras son rôle exact.' }
    case 'wilmarth': return { count: 1, candidates: game.players.filter((x) => !x.alive), optional: true, prompt: 'Consulter un mort ? Tu apprends son rôle exact (il te reste ' + (p.usesRemaining ?? 0) + ' usage(s)).' }
    case 'angell': {
      const innocents = others.filter((x) => apparentFaction(game, x.id, 'angell') === 'investigator')
      // Frappé de Folie : désignation libre. Sinon, seulement les noms valides, même s'il y en a moins de deux.
      if (isMad(game, p.id)) return { count: 2, candidates: others, optional: false, prompt: 'Désignez à l’Archiviste deux joueurs qui n’apparaissent pas membres du Culte.' }
      if (innocents.length === 0) return { ...none, prompt: 'Aucun autre joueur n’apparaît hors du Culte : montrez « personne » à l’Archiviste.' }
      if (innocents.length === 1) return { count: 1, candidates: innocents, optional: false, prompt: 'Un seul autre joueur n’apparaît pas membre du Culte : désignez-le à l’Archiviste.' }
      return { count: 2, candidates: innocents, optional: false, prompt: 'Désignez à l’Archiviste deux joueurs qui n’apparaissent pas membres du Culte.' }
    }
    case 'dyer': return { count: 3, candidates: others, optional: true, prompt: 'Utiliser ton pouvoir cette nuit ? Choisis trois joueurs : combien sont du Culte ?' }
    case 'zann': {
      const banned = bannedYesterday(game, p.id)
      return { count: 1, candidates: others.filter((x) => !banned.includes(x.id)), optional: true, prompt: 'Qui protéger du meurtre cette nuit ?' }
    }
    case 'west': {
      const victims = murderedTonight(game)
      if (hasUsesLeft(p) && victims.length) return { count: 1, candidates: victims, optional: true, prompt: 'Un joueur a été assassiné cette nuit. Le ramener à la vie ? (une fois par partie)' }
      return { ...none, prompt: 'Dites au Réanimateur si un joueur a été assassiné cette nuit.' }
    }
    case 'danforth': return { count: 2, candidates: living, optional: true, prompt: 'Utiliser ton pouvoir ? Choisis deux joueurs (toi compris) : un meurtre visant l’un frappera l’autre.' }
    case 'legrasse': return { count: 1, candidates: others, optional: true, prompt: 'Placer un joueur en garde à vue cette nuit ? Il ne pourra ni agir ni être assassiné.' }
    case 'munoz': return { count: 1, candidates: game.players.filter((x) => x.id !== p.id), optional: true, prompt: 'Le Fanatique veut-il apprendre le camp du joueur qu’il a nommé aujourd’hui ? Touchez ce joueur. (une fois par partie)' }
    case 'olmstead': {
      const banned = bannedYesterday(game, p.id)
      return { count: 1, candidates: others.filter((x) => !banned.includes(x.id)), optional: false, prompt: 'Choisis un joueur : jusqu’à la nuit suivante, vous apparaissez tous deux membres du Culte.' }
    }
    case 'curwen': return { count: 1, candidates: living, optional: false, prompt: 'Qui frapper de Folie ?' }
    case 'keziah': return { count: 1, candidates: living, optional: false, prompt: 'Qui faire apparaître Investigateur jusqu’à la nuit suivante ?' }
    case 'suydam': return { count: 1, candidates: others, optional: false, prompt: 'Choisis un joueur : tu apprends son rôle exact.' }
    case 'asenath': return { count: 1, candidates: living, optional: false, prompt: 'Qui hypnotiser ? S’il est exécuté demain, il survivra.' }
    case 'derby': return { count: 1, candidates: others, optional: false, prompt: 'À qui te lier ? S’il est exécuté demain, tu mourras aussi.' }
    case 'slater': return { count: 1, candidates: vowCandidates(game, p), optional: false, prompt: 'Choisis un joueur que tu n’as jamais choisi : le Grand Prêtre apprendra qui il est.' }
    default: return none
  }
}

/* ------------------------------------------------------------ réponses */

export interface StepInput {
  targetIds: string[]
  mode?: PriestMode
  /** Réponse choisie par le MJ (joueur frappé de Folie, ou plusieurs réponses vraies possibles). */
  answer?: string
  passed?: boolean
}

export interface StepPreview {
  /** Réponse vraie (null si le réveil ne donne pas d'information). */
  truth: string | null
  /** Réponses possibles, si le MJ choisit (Folie, ou plusieurs vraies). */
  options: string[]
  /** Toutes les réponses vraies, quand il y en a plusieurs (sinon seulement `truth`). */
  truths?: string[]
  mad: boolean
  /** Remarques pour le MJ. */
  notes: string[]
}

const YES_NO = ['OUI', 'NON']

/** Cibles effectivement choisies cette nuit par un joueur (pour le Guetteur). */
function targetsOf(n: NightState, playerId: string): string[] {
  return [...new Set(n.records.filter((r) => r.playerId === playerId && !r.passed && r.roleId !== 'angell' && r.kind !== 'vow_wake').flatMap((r) => r.targetIds))]
}

function roleName(id: string | null | undefined): string {
  return getRole(id)?.name ?? '—'
}

/** Noms des rôles du script joué (réponses fausses plausibles). */
function scriptRoleNames(game: Game): string[] {
  const ids = applyVariants(getScript(game.scriptId)?.roles ?? PLAYABLE_ROLES.map((r) => r.id), game.variants)
  return ids.map(roleName)
}

/** Calcule ce que le MJ doit répondre, sans rien modifier. */
export function previewStep(game: Game, stepId: string, input: StepInput): StepPreview {
  const n = requireNight(game)
  const step = n.steps.find((s) => s.id === stepId)
  if (!step) fail('Étape inconnue.')
  const out: StepPreview = { truth: null, options: [], mad: false, notes: [] }
  if (!step.playerId || step.kind === 'cult_intro') return out
  const p = getPlayer(game, step.playerId)
  const t = input.targetIds
  let madOptions: string[] = []

  if (step.kind === 'vow_wake') {
    const vow = [...n.records].reverse().find((r) => r.roleId === 'slater' && r.kind === 'role')
    const target = vow?.targetIds[0]
    if (target) {
      out.truth = `${nameOf(game, target)} : ${roleName(getPlayer(game, target).roleId)}`
      madOptions = game.players.filter((x) => x.id === target).flatMap((x) => scriptRoleNames(game).map((r) => `${x.name} : ${r}`))
    }
  } else if (step.kind === 'retry') {
    out.notes.push('Dites-lui seulement que sa cible a survécu. S’il renonce, il garde ce pouvoir.')
  } else if (step.kind === 'disguise') {
    out.notes.push('Le déguisement prend effet tout de suite et dure jusqu’à l’ouverture de la nuit suivante.')
  } else switch (p.roleId) {
    case 'armitage':
      if (t.length === 2) {
        out.truth = apparentFaction(game, t[0]!) === apparentFaction(game, t[1]!) ? 'OUI' : 'NON'
        madOptions = YES_NO
      }
      break
    case 'ammi_ancre': {
      const anchorId = (!input.passed && t[0]) || game.anchor?.targetId
      if (anchorId) {
        const around = livingNeighbours(game, anchorId).filter((x) => x.id !== anchorId)
        out.truth = around.some((x) => apparentFaction(game, x.id) === 'cultist') ? 'OUI' : 'NON'
        madOptions = YES_NO
        out.notes.push(`Ancre : place de ${nameOf(game, anchorId)}${getPlayer(game, anchorId).alive ? '' : ' (mort)'}. Voisins vivants : ${around.map((x) => x.name).join(' et ') || 'aucun'}.`)
      }
      break
    }
    case 'ammi':
      if (t.length === 1) {
        const around = livingNeighbours(game, t[0]!)
        out.truth = around.some((x) => apparentFaction(game, x.id) === 'cultist') ? 'OUI' : 'NON'
        madOptions = YES_NO
        out.notes.push(`Voisins vivants : ${around.map((x) => x.name).join(' et ')}.`)
      }
      break
    case 'peaslee':
      if (t.length === 1) {
        const seen = targetsOf(n, t[0]!)
        const names = seen.map((id) => nameOf(game, id))
        out.truth = names[0] ?? 'personne'
        if (names.length > 1) {
          out.options = names
          out.truths = names
          out.notes.push(`Cibles de la nuit : ${names.join(', ')}. Choisissez celle que vous donnez.`)
        }
        madOptions = ['personne', ...game.players.map((x) => x.name)]
        if (n.steps.some((s) => s.playerId === t[0] && stepActive(game, s) && !n.records.some((r) => r.stepId === s.id))) {
          out.notes.push('Ce joueur ne s’est pas encore réveillé : ses cibles de cette nuit ne sont pas encore connues.')
        }
        if (inCustody(game, t[0]!)) out.notes.push('Ce joueur est en garde à vue : il n’a ciblé personne.')
      }
      break
    case 'willett':
      if (t.length === 1) {
        out.truth = isMad(game, t[0]!) ? 'OUI' : 'NON'
        madOptions = YES_NO
        if (out.truth === 'OUI') out.notes.push(`${nameOf(game, t[0]!)} est bien frappé de Folie : il est guéri.`)
      }
      break
    case 'wilmarth':
      if (t.length === 1) {
        out.truth = roleName(getPlayer(game, t[0]!).roleId)
        madOptions = scriptRoleNames(game)
      }
      break
    case 'angell':
      out.truth = t.length ? t.map((id) => nameOf(game, id)).join(' et ') : 'personne'
      if (t.length === 2) out.notes.push('Désignez deux joueurs qui n’apparaissent pas membres du Culte (le Sang-Maudit et sa cible sont exclus).')
      break
    case 'dyer':
      if (t.length === 3) {
        out.truth = String(t.filter((id) => apparentFaction(game, id) === 'cultist').length)
        madOptions = ['0', '1', '2', '3']
      }
      break
    case 'west': {
      const victims = murderedTonight(game)
      out.truth = victims.length ? 'OUI' : 'NON'
      madOptions = YES_NO
      if (victims.length) out.notes.push(`Assassiné cette nuit : ${victims.map((v) => v.name).join(', ')}.`)
      if (t.length === 1) out.notes.push(`${nameOf(game, t[0]!)} reviendra à la vie, avec son pouvoir.`)
      break
    }
    case 'munoz':
      if (t.length === 1) {
        out.truth = apparentFaction(game, t[0]!, 'munoz') === 'cultist' ? 'Cultiste' : 'Investigateur'
        madOptions = ['Investigateur', 'Cultiste']
        out.notes.push('Vérifiez que ce joueur est bien celui que le Fanatique a nommé aujourd’hui.')
      }
      break
    case 'suydam':
      if (t.length === 1) {
        out.truth = roleName(getPlayer(game, t[0]!).roleId)
        madOptions = scriptRoleNames(game)
      }
      break
    case 'legrasse':
      if (t.length === 1) out.notes.push(`${nameOf(game, t[0]!)} ne sera pas réveillé cette nuit et ne peut pas être assassiné. Son nom sera annoncé à l’aube.`)
      break
    case 'slater':
      if (t.length === 1) out.notes.push('Le Grand Prêtre sera réveillé juste après pour apprendre ce joueur et son rôle.')
      break
    case 'derby':
      if (t.length === 1) out.notes.push(`Si ${nameOf(game, t[0]!)} est exécuté demain, le Lié meurt aussi.`)
      break
    case 'asenath':
      if (t.length === 1) out.notes.push(`Si ${nameOf(game, t[0]!)} est exécuté demain, il survit (et l’Hypnotiseur perd son pouvoir).`)
      break
  }

  const recipient = p
  out.mad = (INFO_ROLES.includes(p.roleId ?? '') || step.kind === 'vow_wake') && isMad(game, recipient.id)
  if (getRole(p.roleId)?.category === 'priest' && step.kind !== 'vow_wake' && madnessBlocks(game, p.id)) {
    out.notes.push('Variante « la Folie bloque les actions » : le Grand Prêtre est frappé de Folie, son pouvoir échoue en silence.')
  }
  if (out.mad && out.truth !== null && p.roleId !== 'angell') {
    out.notes.unshift('Frappé de Folie : vous pouvez lui donner une réponse fausse, plausible.')
    out.options = madOptions
  }
  return out
}

/* ------------------------------------------------------------ effets */

/** Frappe une cible (meurtre) : garde à vue, Leurre, protection. */
function strike(g: Game, n: NightState, priest: Player, targetId: string, retry: boolean): KillResult {
  const result: KillResult = { priestId: priest.id, targetId, victimId: null, redirectedFrom: null, outcome: 'none', retry: retry || undefined }
  let victim = targetId
  if (n.danforthPair?.includes(victim)) {
    result.redirectedFrom = victim
    victim = n.danforthPair.find((x) => x !== victim)!
  }
  const v = getPlayer(g, victim)
  if (!v.alive) result.outcome = 'none'
  else if (inCustody(g, victim)) result.outcome = 'custody'
  else if (n.protectedId === victim) result.outcome = 'protected'
  else {
    v.alive = false
    v.deathCause = 'meurtre'
    v.deathNight = n.night
    n.deaths.push(v.id)
    result.outcome = 'killed'
  }
  result.victimId = victim
  return result
}

function describeKill(g: Game, res: KillResult): string {
  const redirect = res.redirectedFrom ? ` (détourné par le Leurre depuis ${nameOf(g, res.redirectedFrom)})` : ''
  const v = nameOf(g, res.victimId ?? res.targetId)
  switch (res.outcome) {
    case 'killed': return `tue ${v}${redirect}`
    case 'protected': return `vise ${v}${redirect} : protégé par le Veilleur`
    case 'custody': return `vise ${v}${redirect} : en garde à vue`
    case 'failed': return `vise ${nameOf(g, res.targetId)} : échoue (frappé de Folie)`
    default: return `vise ${v}${redirect} : sans effet`
  }
}

/** Valide le réveil en cours : applique l'effet, enregistre la réponse donnée. */
export function submitStep(game: Game, stepId: string, input: StepInput): Game {
  const g = clone(game)
  const n = requireNight(g)
  const step = currentStep(g)
  if (!step || step.id !== stepId) fail('Ce réveil n’est pas le réveil en cours.')
  const p = step.playerId ? getPlayer(g, step.playerId) : null
  const rec: StepRecord = {
    stepId, kind: step.kind, playerId: step.playerId, roleId: step.roleId, passed: !!input.passed, targetIds: [],
    truth: null, given: null, mad: false, summary: '',
  }

  if (step.kind === 'cult_intro') {
    rec.summary = `Le Culte se reconnaît. Bluffs : ${g.bluffs.map(roleName).join(', ')}.`
    n.records.push(rec)
    addLog(g, rec.summary)
    return touch(g)
  }
  if (!p) fail('Réveil sans joueur.')

  const role = getRole(p.roleId)!
  const spec = stepSpec(g, step)
  if (!input.passed) {
    if (input.targetIds.length !== spec.count) fail(`Il faut désigner ${spec.count} joueur${spec.count > 1 ? 's' : ''}.`)
    if (new Set(input.targetIds).size !== input.targetIds.length) fail('Deux fois le même joueur.')
    const ok = new Set(spec.candidates.map((c) => c.id))
    if (input.targetIds.some((id) => !ok.has(id))) fail('Cible non autorisée pour ce pouvoir.')
  }
  const prev = previewStep(g, stepId, input)
  rec.targetIds = input.passed ? [] : [...input.targetIds]
  rec.mad = prev.mad
  // Le Réanimateur qui ne ranime personne reçoit quand même son information.
  const keepInfo = role.id === 'west' || role.id === 'ammi_ancre' || step.kind === 'vow_wake'
  if (!input.passed || keepInfo) {
    rec.truth = prev.truth
    rec.given = prev.truth
    if (prev.options.length && input.answer !== undefined) {
      if (!prev.options.includes(input.answer)) fail('Réponse impossible.')
      rec.given = input.answer
      // Plusieurs réponses vraies : celle qui a été donnée devient la vérité enregistrée.
      if (prev.truths?.includes(input.answer)) rec.truth = input.answer
    }
  }
  const blocked = madnessBlocks(g, p.id)
  const who = `${p.name} (${role.name})`
  const tn = rec.targetIds.map((id) => nameOf(g, id)).join(', ')
  const lie = rec.given !== rec.truth ? ` (vrai : ${rec.truth})` : ''
  const noEffect = blocked ? ' (sans effet : variante Folie)' : ''

  if (role.id === 'ammi_ancre' && step.kind === 'role') {
    // Témoin ancré : la cible enregistrée est l'ancre lue cette nuit (le Guetteur la voit chaque nuit).
    const changing = !input.passed && input.targetIds.length === 1
    if (changing) g.anchor = { targetId: input.targetIds[0]!, changed: !!g.anchor }
    const anchorId = g.anchor?.targetId
    rec.targetIds = anchorId ? [anchorId] : []
    rec.passed = false
    const how = !changing ? 'garde son ancre' : game.anchor ? 'change d’ancre' : 'choisit son ancre'
    rec.summary = `${who} ${how} (place de ${anchorId ? nameOf(g, anchorId) : '—'}) : ${rec.given ?? '—'}${lie}.`
  } else if (step.kind === 'vow_wake') {
    rec.summary = `${who} apprend, grâce au Voué : ${rec.given ?? '—'}${lie}.`
  } else if (input.passed) {
    if (role.id === 'west') rec.summary = `${who} ne ranime personne. Assassinat cette nuit : ${rec.given}${lie}.`
    else rec.summary = spec.optional ? `${who} ne fait rien.` : `${who} : étape passée par le MJ.`
  } else if (step.kind === 'retry') {
    p.usesRemaining = 0
    const res: KillResult = blocked
      ? { priestId: p.id, targetId: rec.targetIds[0]!, victimId: null, redirectedFrom: null, outcome: 'failed', retry: true }
      : strike(g, n, p, rec.targetIds[0]!, true)
    n.kills.push(res)
    rec.summary = `${who}, second choix : ${describeKill(g, res)}.`
  } else if (step.kind === 'disguise') {
    p.usesRemaining = 0
    if (!blocked) g.disguise = { playerId: rec.targetIds[0]!, night: n.night }
    rec.summary = `${who} déguise ${tn} en membre du Culte jusqu’à la nuit suivante (second déguisement)${noEffect}.`
  } else if (role.category === 'priest') {
    const targetId = rec.targetIds[0]!
    if (role.id === 'nyarla' && n.night === 1) {
      if (!blocked) g.disguise = { playerId: targetId, night: n.night }
      rec.summary = `${who} déguise ${tn} en membre du Culte jusqu’à la nuit suivante${noEffect}.`
    } else {
      const res: KillResult = blocked
        ? { priestId: p.id, targetId, victimId: null, redirectedFrom: null, outcome: 'failed' }
        : strike(g, n, p, targetId, false)
      n.kills.push(res)
      rec.summary = `${who} ${describeKill(g, res)}.`
      // Cthulhu : sa cible était protégée, il peut choisir une autre cible, tout de suite.
      if (role.id === 'castro' && hasUsesLeft(p) && (res.outcome === 'protected' || res.outcome === 'custody')) {
        n.steps.splice(n.steps.findIndex((s) => s.id === stepId) + 1, 0, { id: newId(), kind: 'retry', playerId: p.id, roleId: p.roleId })
      }
    }
  } else {
    const t0 = rec.targetIds[0]!
    switch (role.id) {
      case 'legrasse':
        p.usesRemaining = 0
        if (!blocked) g.custody = { playerId: t0, night: n.night }
        rec.summary = `${who} place ${tn} en garde à vue${noEffect}.`
        break
      case 'olmstead':
        if (!blocked) g.curse = { playerId: t0, night: n.night }
        rec.summary = `${who} transmet sa malédiction à ${tn} : tous deux apparaissent Culte jusqu’à la nuit suivante${noEffect}.`
        break
      case 'curwen':
        if (!blocked) g.folie = { playerId: t0, byRoleId: role.id, night: n.night }
        rec.summary = `${who} frappe ${tn} de Folie${noEffect}.`
        break
      case 'keziah':
        if (!blocked) g.cover = { playerId: t0, night: n.night }
        rec.summary = `${who} fait apparaître ${tn} Investigateur jusqu’à la nuit suivante${noEffect}.`
        break
      case 'asenath':
        if (!blocked) g.hypnosis = { playerId: t0, night: n.night }
        rec.summary = `${who} hypnotise ${tn} : s’il est exécuté demain, il survit${noEffect}.`
        break
      case 'derby':
        if (!blocked) g.bond = { playerId: t0, night: n.night }
        rec.summary = `${who} se lie à ${tn}${noEffect}.`
        break
      case 'slater':
        g.vowChosen.push(t0)
        rec.summary = `${who} désigne ${tn} au Grand Prêtre.`
        {
          const priest = priestOf(g)
          if (priest?.alive) n.steps.splice(n.steps.findIndex((s) => s.id === stepId) + 1, 0, { id: newId(), kind: 'vow_wake', playerId: priest.id, roleId: priest.roleId })
        }
        break
      case 'zann':
        if (!blocked) n.protectedId = t0
        rec.summary = `${who} protège ${tn}${noEffect}.`
        break
      case 'danforth':
        p.usesRemaining = 0
        if (!blocked) n.danforthPair = [rec.targetIds[0]!, rec.targetIds[1]!]
        rec.summary = `${who} lie ${tn} : un meurtre visant l’un frappera l’autre${noEffect}.`
        break
      case 'west': {
        if (!t0) {
          rec.summary = `${who} : assassinat cette nuit ${rec.given ?? '—'}${lie}.`
          break
        }
        p.usesRemaining = 0
        if (!blocked) {
          const v = getPlayer(g, t0)
          v.alive = true
          v.deathCause = null
          v.deathNight = null
          n.deaths = n.deaths.filter((id) => id !== t0)
        }
        rec.summary = `${who} ramène ${tn} à la vie${noEffect}.`
        break
      }
      case 'justicier':
        g.justice = { playerId: t0, night: n.night }
        rec.summary = `${who} désigne ${tn} : s’il est exécuté demain, il apprendra son rôle exact.`
        break
      case 'willett': {
        let cured = ''
        if (!blocked && g.folie?.playerId === t0) { g.folie = null; cured = ' et le guérit' }
        rec.summary = `${who} sonde ${tn} : ${rec.given ?? '—'}${lie}${cured}.`
        break
      }
      case 'wilmarth':
        p.usesRemaining = Math.max(0, (p.usesRemaining ?? 1) - 1)
        rec.summary = `${who} consulte ${tn} : ${rec.given ?? '—'}${lie}.`
        break
      case 'munoz':
        p.usesRemaining = 0
        rec.summary = `${who} apprend le camp de ${tn} : ${rec.given ?? '—'}${lie}.`
        break
      case 'dyer':
        p.usesRemaining = 0
        rec.summary = `${who} explore ${tn} : ${rec.given ?? '—'} membre(s) du Culte${lie}.`
        break
      case 'angell':
        rec.summary = tn
          ? `${who} : ${tn} ${rec.targetIds.length > 1 ? 'n’appartiennent' : 'n’appartient'} pas au Culte${prev.mad ? ' (frappé de Folie : désignation libre)' : ''}.`
          : `${who} : aucun autre joueur n’apparaît hors du Culte.`
        break
      case 'suydam':
        rec.summary = `${who} espionne ${tn} : ${rec.given ?? '—'}${lie}.`
        break
      default:
        rec.summary = `${who} → ${tn || '—'} : ${rec.given ?? '—'}${lie}.`
    }
  }
  // « Jamais le même joueur deux nuits de suite » : on retient les cibles de la nuit.
  if (!input.passed && step.kind === 'role' && ['armitage', 'olmstead', 'zann'].includes(role.id)) {
    g.lastTargets[p.id] = { night: n.night, ids: [...rec.targetIds] }
  }
  n.records.push(rec)
  addLog(g, rec.summary)
  return touch(g)
}

/** Fin de la nuit : annonce du matin et vérification de victoire. */
export function endNight(game: Game): Game {
  const g = clone(game)
  const n = requireNight(g)
  if (currentStep(g)) fail('Il reste des réveils à faire cette nuit.')
  g.dayNumber = n.night
  g.phase = 'DAWN'
  g.lastExecutedId = null
  const deaths = n.deaths.length
    ? `${n.deaths.map((id) => nameOf(g, id)).join(' et ')} ${n.deaths.length > 1 ? 'sont morts' : 'est mort'} cette nuit`
    : NO_DEATH_MESSAGE
  const custody = g.custody && g.custody.night === n.night ? `. ${nameOf(g, g.custody.playerId)} a passé la nuit en garde à vue` : ''
  g.publicAnnouncement = deaths + custody
  g.nightHistory.push(n)
  g.night = null
  addLog(g, `Aube du jour ${g.dayNumber} : ${g.publicAnnouncement}.`)
  checkVictory(g, 'dawn')
  return touch(g)
}
