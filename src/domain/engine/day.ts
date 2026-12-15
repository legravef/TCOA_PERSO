import type { Game } from '@/domain/types'
import { getRole } from '@/domain/catalog'
import { addLog, checkVictory, clone, fail, getPlayer, hasUsesLeft, requirePhase, touch } from './helpers'

export function openDiscussion(game: Game): Game {
  requirePhase(game, 'DAWN')
  const g = clone(game)
  g.phase = 'DISCUSSION'
  addLog(g, `Jour ${g.dayNumber} : discussion ouverte.`)
  return touch(g)
}

/** Le joueur peut-il réellement exorciser ? (vrai Exorciste, vivant, usage disponible) */
export function canExorcise(game: Game, playerId: string): boolean {
  const p = getPlayer(game, playerId)
  return p.roleId === 'merian' && p.alive && hasUsesLeft(p)
}

/**
 * Exorcisme public. N'importe quel joueur vivant peut tenter un exorcisme avec le même protocole :
 * seul le vrai Exorciste, avec son usage, tue un Servant. Sinon, rien ne se passe, et la table ne peut pas
 * distinguer un échec d'un bluff. `given` vaut « mort » ou « rien ».
 */
export function useExorcism(game: Game, claimantId: string, targetId: string): Game {
  requirePhase(game, 'DISCUSSION')
  const g = clone(game)
  const claimant = getPlayer(g, claimantId)
  const target = getPlayer(g, targetId)
  if (!claimant.alive) fail('Un mort ne peut pas tenter d’exorcisme.')
  if (!target.alive) fail('La cible doit être vivante.')
  if (target.id === claimant.id) fail('L’exorcisme désigne un autre joueur.')
  const real = canExorcise(g, claimantId)
  let given = 'rien'
  let summary: string
  if (real) {
    claimant.usesRemaining = 0
    if (getRole(target.roleId)?.category === 'servant') {
      target.alive = false
      target.deathCause = 'exorcisme'
      target.deathDay = g.dayNumber
      given = 'mort'
      summary = `Exorciste (${claimant.name}) exorcise ${target.name} : c’est un Servant, il meurt.`
    } else {
      summary = `Exorciste (${claimant.name}) exorcise ${target.name} : ce n’est pas un Servant, rien ne se passe.`
    }
  } else {
    const why = claimant.roleId === 'merian' ? 'pouvoir déjà utilisé' : `bluff, ${getRole(claimant.roleId)?.name ?? '—'}`
    summary = `${claimant.name} tente d’exorciser ${target.name} (${why}) : rien ne se passe.`
  }
  g.dayPowers.push({ day: g.dayNumber, playerId: claimant.id, roleId: 'merian', targetIds: [targetId], truth: given, given, mad: false, bluff: !real || undefined, summary })
  addLog(g, summary)
  checkVictory(g, 'manual')
  return touch(g)
}

/** Joueurs nommés publiquement, pour le rappel du Fanatique. */
export function fanaticReminder(game: Game): string | null {
  const f = game.players.find((p) => p.roleId === 'munoz' && p.alive)
  return f ? `${f.name} (Fanatique) doit nommer un joueur aujourd’hui s’il en a la possibilité.` : null
}
