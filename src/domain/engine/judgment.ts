import type { Faction, Game, Nomination } from '@/domain/types'
import { getRole } from '@/domain/catalog'
import { addLog, checkVictory, clone, fail, findByRole, getPlayer, hasUsesLeft, isMad, livingOf, nameOf, newId, requirePhase, touch } from './helpers'
import { beginNight } from './night'

/** Seuil BotC : au moins la moitié des vivants (arrondie au-dessus). */
export function executionThreshold(living: number): number {
  return Math.ceil(living / 2)
}

export function openNominations(game: Game): Game {
  requirePhase(game, 'DISCUSSION')
  const g = clone(game)
  const living = livingOf(g).length
  g.phase = 'NOMINATIONS'
  g.judgment = {
    day: g.dayNumber, livingAtStart: living, threshold: executionThreshold(living), nominations: [],
    closed: false, leaderId: null, noExecutionReason: null, outcome: 'pending',
  }
  addLog(g, `Jugement du jour ${g.dayNumber} : ${living} vivants, seuil ${g.judgment.threshold}.`)
  return touch(g)
}

function requireJudgment(g: Game) {
  requirePhase(g, 'NOMINATIONS')
  if (!g.judgment) fail('Aucun jugement en cours.')
  return g.judgment
}

export function openNomination(j: { nominations: Nomination[] }): Nomination | undefined {
  return j.nominations.find((n) => !n.closed)
}

export function scoreOf(n: Nomination): number {
  return n.voterIds.length + n.ghostVoterIds.length
}

/** Meilleur score clos et candidat « sur le billot » (seul en tête au-dessus du seuil). */
export function standing(game: Game): { top: number; leaderId: string | null } {
  const j = game.judgment
  if (!j) return { top: 0, leaderId: null }
  const closed = j.nominations.filter((n) => n.closed)
  if (!closed.length) return { top: 0, leaderId: null }
  const top = Math.max(...closed.map(scoreOf))
  const leaders = closed.filter((n) => scoreOf(n) === top)
  return { top, leaderId: top >= j.threshold && leaders.length === 1 ? leaders[0]!.candidateId : null }
}

export function nominate(game: Game, nominatorId: string, candidateId: string, accusation = '', defense = ''): Game {
  const g = clone(game)
  const j = requireJudgment(g)
  if (openNomination(j)) fail('Clore le vote en cours avant une nouvelle nomination.')
  const nominator = getPlayer(g, nominatorId)
  const candidate = getPlayer(g, candidateId)
  if (!nominator.alive) fail('Un mort ne peut pas nommer.')
  if (!candidate.alive) fail('Le candidat doit être vivant.')
  if (j.nominations.some((n) => n.nominatorId === nominatorId)) fail(`${nominator.name} a déjà nommé aujourd’hui.`)
  if (j.nominations.some((n) => n.candidateId === candidateId)) fail(`${candidate.name} a déjà été candidat aujourd’hui.`)
  j.nominations.push({ id: newId(), nominatorId, candidateId, accusation, defense, voterIds: [], ghostVoterIds: [], closed: false })
  addLog(g, `${nominator.name} nomme ${candidate.name}.`)
  return touch(g)
}

/** Ajoute ou retire une main levée (vivant, ou mort avec son vote fantôme). */
export function setBallot(game: Game, voterId: string, voting: boolean): Game {
  const g = clone(game)
  const j = requireJudgment(g)
  const nom = openNomination(j)
  if (!nom) fail('Aucun scrutin ouvert.')
  const voter = getPlayer(g, voterId)
  const list = voter.alive ? nom.voterIds : nom.ghostVoterIds
  if (voting) {
    if (!voter.alive && !voter.ghostVote) fail(`${voter.name} a déjà utilisé son vote fantôme.`)
    if (!list.includes(voterId)) list.push(voterId)
  } else {
    const i = list.indexOf(voterId)
    if (i >= 0) list.splice(i, 1)
  }
  return touch(g)
}

/** Clôt le scrutin ouvert ; les votes fantômes utilisés sont consommés. */
export function closeNomination(game: Game): Game {
  const g = clone(game)
  const j = requireJudgment(g)
  const nom = openNomination(j)
  if (!nom) fail('Aucun scrutin ouvert.')
  nom.closed = true
  for (const id of nom.ghostVoterIds) getPlayer(g, id).ghostVote = false
  addLog(g, `Vote sur ${nameOf(g, nom.candidateId)} clos : ${scoreOf(nom)} voix (${nom.ghostVoterIds.length} fantôme(s)).`)
  return touch(g)
}

export function cancelOpenNomination(game: Game): Game {
  const g = clone(game)
  const j = requireJudgment(g)
  const nom = openNomination(j)
  if (!nom) fail('Aucun scrutin ouvert.')
  j.nominations = j.nominations.filter((n) => n.id !== nom.id)
  return touch(g)
}

/** Fin des nominations : le candidat seul en tête avec au moins le seuil est désigné. */
export function closeJudgment(game: Game): Game {
  const g = clone(game)
  const j = requireJudgment(g)
  if (openNomination(j)) fail('Clore le vote en cours avant de terminer le jugement.')
  j.closed = true
  if (j.nominations.length === 0) j.noExecutionReason = 'no_nomination'
  else {
    const top = Math.max(...j.nominations.map(scoreOf))
    const leaders = j.nominations.filter((n) => scoreOf(n) === top)
    if (top < j.threshold) j.noExecutionReason = 'threshold_not_reached'
    else if (leaders.length > 1) j.noExecutionReason = 'tie'
    else j.leaderId = leaders[0]!.candidateId
  }
  j.outcome = j.leaderId ? 'pending' : 'none'
  g.phase = 'EXECUTION_RESOLUTION'
  addLog(g, j.leaderId ? `Jugement clos : ${nameOf(g, j.leaderId)} sera exécuté.` : `Jugement clos : aucune exécution (${j.noExecutionReason}).`)
  return touch(g)
}

/**
 * Le joueur survivrait-il à son exécution aujourd'hui ? (Hypnotiseur vivant, usage disponible,
 * joueur choisi la nuit précédente.)
 */
export function isHypnotised(game: Game, playerId: string): boolean {
  const h = game.hypnosis
  if (!h || h.playerId !== playerId || h.night !== game.dayNumber) return false
  const hyp = findByRole(game, 'asenath')
  return !!hyp && hyp.alive && hasUsesLeft(hyp)
}

/** Le Lié qui mourrait avec ce joueur s'il était exécuté aujourd'hui. */
export function boundTo(game: Game, playerId: string): string | null {
  const b = game.bond
  if (!b || b.playerId !== playerId || b.night !== game.dayNumber) return null
  const lie = findByRole(game, 'derby')
  return lie && lie.alive && lie.id !== playerId ? lie.id : null
}

export function applyExecution(game: Game): Game {
  requirePhase(game, 'EXECUTION_RESOLUTION')
  const g = clone(game)
  const j = g.judgment!
  if (!j.leaderId || j.outcome !== 'pending') fail('Aucune exécution à appliquer.')
  const p = getPlayer(g, j.leaderId)
  if (isHypnotised(g, p.id)) {
    const hyp = findByRole(g, 'asenath')!
    hyp.usesRemaining = 0
    j.outcome = 'cancelled_by_hypnosis'
    addLog(g, `${p.name} devait être exécuté, mais survit : il était hypnotisé. L’Hypnotiseur perd son pouvoir. Les nominations du jour sont closes.`)
    return touch(g)
  }
  const lie = boundTo(g, p.id)
  p.alive = false
  p.deathCause = 'execution'
  p.deathDay = g.dayNumber
  j.outcome = 'executed'
  g.lastExecutedId = p.id
  addLog(g, `${p.name} est exécuté.`)
  // Le Lié meurt avec lui ; les deux morts sont réglées avant la vérification de victoire.
  if (lie) {
    const l = getPlayer(g, lie)
    l.alive = false
    l.deathCause = 'lien'
    l.deathDay = g.dayNumber
    addLog(g, `${l.name} (Lié) meurt avec ${p.name}.`)
  }
  revealJustice(g, p.id)
  checkVictory(g, 'execution')
  return touch(g)
}

/**
 * Justicier (variante) : exécuté le jour qui suit sa désignation, il apprend le rôle exact de sa cible
 * (déguisements ignorés ; la Folie permet au MJ de répondre faux). Seul ce déclenchement consomme l'usage.
 */
/** Ce que le Justicier apprendrait s'il était exécuté aujourd'hui (aperçu pour le MJ), ou `null`. */
export function justiceReading(game: Game, executedId: string): { targetName: string; role: string; mad: boolean } | null {
  const p = getPlayer(game, executedId)
  const mark = game.justice
  if (p.roleId !== 'justicier' || !p.alive || !hasUsesLeft(p) || !mark || mark.night !== game.dayNumber) return null
  if (isHypnotised(game, p.id)) return null
  const target = getPlayer(game, mark.playerId)
  return { targetName: target.name, role: getRole(target.roleId)?.name ?? '—', mad: isMad(game, p.id) }
}

function revealJustice(g: Game, executedId: string): void {
  const p = getPlayer(g, executedId)
  const mark = g.justice
  if (p.roleId !== 'justicier' || !hasUsesLeft(p) || !mark || mark.night !== g.dayNumber) return
  const target = getPlayer(g, mark.playerId)
  const truth = getRole(target.roleId)?.name ?? '—'
  const mad = isMad(g, p.id)
  p.usesRemaining = 0
  g.justice = null
  const summary = `${p.name} (Justicier) est exécuté : il apprend en privé le rôle de ${target.name} : ${truth}${mad ? ' (frappé de Folie : le MJ peut annoncer un autre rôle)' : ''}.`
  g.dayPowers.push({ day: g.dayNumber, playerId: p.id, roleId: 'justicier', targetIds: [target.id], truth, given: truth, mad, summary })
  addLog(g, summary)
}

/** Ferme la journée et ouvre la nuit suivante. */
export function startNextNight(game: Game): Game {
  requirePhase(game, 'EXECUTION_RESOLUTION')
  const g = clone(game)
  if (g.judgment?.outcome === 'pending') fail('Appliquez l’exécution avant de passer à la nuit.')
  return touch(beginNight(g))
}

/* ------------------------------------------------------------ jour façon BotC : l'app n'enregistre que le résultat */

/**
 * Résultat du jour, décidé à table (nominations et votes à main levée) : le joueur exécuté, ou personne.
 * Si l'Hypnotiseur protégeait le joueur exécuté, il survit ; si le Lié lui était lié, il meurt aussi.
 */
export function recordDayResult(game: Game, executedId: string | null): Game {
  let g = openNominations(game)
  const j = g.judgment!
  if (executedId && !getPlayer(g, executedId).alive) fail('Le joueur exécuté doit être vivant.')
  j.closed = true
  j.leaderId = executedId
  j.noExecutionReason = executedId ? null : 'no_nomination'
  j.outcome = executedId ? 'pending' : 'none'
  g.phase = 'EXECUTION_RESOLUTION'
  addLog(g, executedId ? `Le village exécute ${nameOf(g, executedId)}.` : 'Aucune exécution aujourd’hui.')
  if (g.judgment!.outcome === 'pending') g = applyExecution(g)
  return touch(g)
}

/** Le MJ coche ou décoche le vote fantôme d'un mort. */
export function setGhostVote(game: Game, playerId: string, available: boolean): Game {
  const g = clone(game)
  const p = getPlayer(g, playerId)
  if (p.alive) fail('Seul un mort a un vote fantôme.')
  p.ghostVote = available
  addLog(g, `${p.name} : vote fantôme ${available ? 'disponible' : 'utilisé'}.`)
  return touch(g)
}

/** Le MJ confirme la victoire détectée : la partie est terminée. */
export function confirmVictory(game: Game): Game {
  requirePhase(game, 'GAME_OVER')
  const g = clone(game)
  if (!g.win) fail('Aucune victoire à confirmer.')
  g.win.confirmed = true
  addLog(g, 'Fin de partie confirmée par le MJ.')
  return touch(g)
}

/** Le MJ ignore la victoire détectée et poursuit la partie (comme dans BotC, le MJ a le dernier mot). */
export function dismissVictory(game: Game): Game {
  requirePhase(game, 'GAME_OVER')
  const g = clone(game)
  const from = g.win?.from
  g.win = null
  g.phase = from === 'execution' ? 'EXECUTION_RESOLUTION' : 'DISCUSSION'
  addLog(g, 'Le MJ poursuit la partie malgré la condition de victoire.')
  return touch(g)
}

/** Fin de partie décidée par le MJ. */
export function endGameManually(game: Game, winner: Faction, reason: string): Game {
  const g = clone(game)
  g.win = { winner, reason: reason || 'Fin de partie décidée par le MJ.', at: new Date().toISOString(), from: 'manual', confirmed: true }
  g.phase = 'GAME_OVER'
  addLog(g, `Fin de partie décidée par le MJ : victoire ${winner === 'investigator' ? 'des Investigateurs' : 'du Culte'}.`)
  return touch(g)
}
