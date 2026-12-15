import { nanoid } from 'nanoid'
import type { Faction, Game, Phase, Player, WinState } from '@/domain/types'
import { getRole } from '@/domain/catalog'

export class RuleError extends Error {}

export function fail(message: string): never {
  throw new RuleError(message)
}

export function clone<T>(value: T): T {
  return structuredClone(value)
}

const defaultIdGenerator = () => nanoid(10)
let idGenerator: () => string = defaultIdGenerator

/** Identifiants reproductibles pour les tests. `null` rétablit nanoid. */
export function setIdGenerator(generator: (() => string) | null): void {
  idGenerator = generator ?? defaultIdGenerator
}

export function newId(): string {
  return idGenerator()
}

export function getPlayer(game: Game, id: string): Player {
  const p = game.players.find((x) => x.id === id)
  if (!p) fail(`Joueur introuvable : ${id}`)
  return p
}

export function nameOf(game: Game, id: string | null | undefined): string {
  return game.players.find((p) => p.id === id)?.name ?? '—'
}

export function roleNameOf(player: Player | undefined): string {
  return getRole(player?.roleId)?.name ?? '—'
}

export function livingOf(game: Game, faction?: Faction): Player[] {
  return game.players.filter((p) => p.alive && (!faction || p.faction === faction))
}

export function findByRole(game: Game, roleId: string): Player | undefined {
  return game.players.find((p) => p.roleId === roleId)
}

/** Le Grand Prêtre en jeu (vivant ou mort). */
export function priestOf(game: Game): Player | undefined {
  return game.players.find((p) => getRole(p.roleId)?.category === 'priest')
}

export function addLog(game: Game, text: string): void {
  game.log.push({ id: newId(), at: new Date().toISOString(), phase: game.phase, night: game.nightNumber, day: game.dayNumber, text })
}

export function touch(game: Game): Game {
  game.updatedAt = new Date().toISOString()
  return game
}

export function requirePhase(game: Game, ...phases: Phase[]): void {
  if (!phases.includes(game.phase)) fail(`Action impossible en phase ${game.phase}.`)
}

export function hasUsesLeft(p: Player): boolean {
  return p.usesRemaining === null || p.usesRemaining > 0
}

/** Le joueur garde-t-il le pouvoir de son personnage ? (vivant) */
export function hasPower(p: Player): boolean {
  return p.alive
}

/** Variante de règle active ? */
export function rule(game: Game, variant: string): boolean {
  return !!game.variants?.includes(variant)
}

/** Un effet posé une nuit (jusqu'à la nuit suivante) est-il encore actif ? Il cesse si sa source meurt. */
function activeMark(game: Game, mark: { playerId: string; night: number } | null | undefined, sourceRoleId: string): boolean {
  if (!mark || mark.night !== game.nightNumber) return false
  const source = findByRole(game, sourceRoleId)
  return !!source && source.alive
}

/** Frappé de Folie en ce moment (Corrupteur vivant, jusqu'au début de la nuit suivante). */
export function isMad(game: Game, playerId: string): boolean {
  const f = game.folie
  if (!f || f.playerId !== playerId || f.night !== game.nightNumber) return false
  const source = findByRole(game, f.byRoleId)
  return !!source && source.alive
}

/**
 * Variante « la Folie bloque les actions » (Folie façon poison de BotC) : un joueur frappé de Folie voit aussi
 * ses pouvoirs à effet échouer. Par défaut (catalogue fondateur), la Folie ne touche que les informations.
 */
export function madnessBlocks(game: Game, playerId: string): boolean {
  return rule(game, 'folie_bloque') && isMad(game, playerId)
}

/** Voisins vivants, à gauche et à droite, dans l'ordre des sièges. */
export function livingNeighbours(game: Game, playerId: string): Player[] {
  const seats = [...game.players].sort((a, b) => a.seat - b.seat)
  const i = seats.findIndex((p) => p.id === playerId)
  if (i < 0) return []
  const out: Player[] = []
  for (const dir of [-1, 1]) {
    for (let k = 1; k < seats.length; k++) {
      const p = seats[(i + dir * k + seats.length * k) % seats.length]!
      if (p.id === playerId) break
      if (p.alive) {
        if (!out.some((o) => o.id === p.id)) out.push(p)
        break
      }
    }
  }
  return out
}

/**
 * Camp apparent d'un joueur pour les pouvoirs de détection de camp.
 * Priorité (§6.1) : Sang-Maudit, puis Sorcière, puis Nyarlathotep ; le dernier effet applicable l'emporte.
 * Exception : le Grand Prêtre apparaît toujours Investigateur au Fanatique (`observerRoleId`).
 */
export function apparentFaction(game: Game, playerId: string, observerRoleId?: string | null): Faction {
  const p = getPlayer(game, playerId)
  if (observerRoleId === 'munoz' && getRole(p.roleId)?.category === 'priest') return 'investigator'
  let f: Faction = p.faction ?? 'investigator'
  if (activeMark(game, game.curse, 'olmstead') && (playerId === game.curse!.playerId || p.roleId === 'olmstead')) f = 'cultist'
  if (activeMark(game, game.cover, 'keziah') && playerId === game.cover!.playerId) f = 'investigator'
  if (activeMark(game, game.disguise, 'nyarla')) {
    if (playerId === game.disguise!.playerId) f = 'cultist'
    else if (p.roleId === 'nyarla') f = 'investigator'
  }
  return f
}

/** Conditions de victoire (inchangées depuis la V0.6, à valider). Le Grand Prêtre mort l'emporte sur tout le reste. */
export function evaluateVictory(game: Game): WinState | null {
  const at = new Date().toISOString()
  const priest = priestOf(game)
  if (priest && !priest.alive) {
    return { winner: 'investigator', at, reason: `Le Grand Prêtre (${priest.name}) est mort.` }
  }
  const living = livingOf(game)
  if (livingOf(game, 'investigator').length === 0) {
    return { winner: 'cultist', at, reason: 'Plus aucun joueur du camp des Investigateurs n’est en vie.' }
  }
  if (living.length <= 2) {
    return { winner: 'cultist', at, reason: 'Il reste au plus deux joueurs en vie, dont le Grand Prêtre.' }
  }
  return null
}

/** Déclare la victoire détectée, s'il y en a une. */
export function checkVictory(g: Game, from: NonNullable<WinState['from']>): void {
  const win = evaluateVictory(g)
  if (!win) return
  g.win = { ...win, from }
  g.phase = 'GAME_OVER'
  addLog(g, `Victoire ${win.winner === 'investigator' ? 'des Investigateurs' : 'du Culte'} : ${win.reason}`)
}
