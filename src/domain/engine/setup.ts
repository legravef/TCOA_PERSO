import type { Category, Game, Player, RoleDef } from '@/domain/types'
import { CATEGORIES, CATEGORY_PLURAL, DISTRIBUTION, PLAYER_COUNTS, RECURRING_INFO, ROLES, applyVariants, factionOfCategory, getRole, getScript, getVariant, isPlayable, isPlayerCount, switchVariants } from '@/domain/catalog'
import { addLog, clone, fail, getPlayer, newId, requirePhase, touch } from './helpers'
import { beginNight } from './night'

export function createGame(): Game {
  const now = new Date().toISOString()
  return {
    id: newId(), version: '1.0', createdAt: now, updatedAt: now, phase: 'SETUP', nightNumber: 0, dayNumber: 0,
    players: [], scriptId: null, bluffs: [], folie: null, custody: null, lastTargets: {}, curse: null, cover: null,
    disguise: null, hypnosis: null, bond: null, vowChosen: [], lastExecutedId: null, variants: [], anchor: null, justice: null,
    night: null, nightHistory: [], dayPowers: [], publicAnnouncement: null, judgment: null, win: null, log: [],
  }
}

export function blankPlayer(name: string, seat: number, id = newId()): Player {
  return {
    id, name, seat, roleId: null, faction: null, alive: true, ghostVote: true,
    deathCause: null, deathNight: null, deathDay: null, usesRemaining: null,
  }
}

/** Définit la liste des joueurs (ordre = sièges). Conserve identifiants et rôles aux mêmes positions. */
export function setPlayers(game: Game, names: string[]): Game {
  requirePhase(game, 'SETUP')
  const g = clone(game)
  const cleaned = names.map((n) => n.trim())
  if (!isPlayerCount(cleaned.length)) fail(`Il faut de ${PLAYER_COUNTS[0]} à ${PLAYER_COUNTS.at(-1)} joueurs.`)
  if (cleaned.some((n) => !n)) fail('Chaque joueur doit avoir un nom.')
  if (new Set(cleaned.map((n) => n.toLowerCase())).size !== cleaned.length) fail('Deux joueurs ont le même nom.')
  g.players = cleaned.map((name, seat) => {
    const prev = g.players[seat]
    const p = blankPlayer(name, seat, prev?.id)
    if (prev?.roleId) { p.roleId = prev.roleId; p.faction = prev.faction }
    return p
  })
  return touch(g)
}

/** Attribue secrètement les personnages (joueur → rôle). `null` retire l'attribution. */
export function assignRoles(game: Game, assignment: Record<string, string | null>): Game {
  requirePhase(game, 'SETUP')
  const g = clone(game)
  for (const [playerId, roleId] of Object.entries(assignment)) {
    const p = getPlayer(g, playerId)
    if (roleId === null) { p.roleId = null; p.faction = null; continue }
    const role = getRole(roleId)
    if (!role) fail(`Personnage inconnu : ${roleId}`)
    if (!isPlayable(role, g.variants)) fail(unplayable(role))
    p.roleId = role.id
    p.faction = factionOfCategory(role.category)
  }
  return touch(g)
}

function unplayable(role: RoleDef): string {
  return role.status === 'variant' || role.status === 'reference'
    ? `${role.name} n’est pas jouable avec ces règles (variante non active ou rôle remplacé).`
    : `${role.name} n’est pas encore jouable dans l’app.`
}

export interface CompositionCheck {
  errors: string[]
  warnings: string[]
}

/** Personnages du script choisi (avec les échanges des variantes actives), ou `null` sans script. */
export function scriptRoles(scriptId: string | null | undefined, variants: readonly string[] = []): string[] | null {
  const roles = getScript(scriptId)?.roles
  return roles ? applyVariants(roles, variants) : null
}

/** Rôles jouables avec ces variantes (tous scripts confondus). */
export function playableRoles(variants: readonly string[] = []) {
  return ROLES.filter((r) => isPlayable(r, variants))
}

/**
 * Choisit les variantes de règle (préréglages A/B/C/D du brief V1.1). Les rôles devenus injouables
 * (remplacés par leur version expérimentale, ou l'inverse) sont échangés chez les joueurs qui les avaient.
 */
export function setVariants(game: Game, variants: string[]): Game {
  requirePhase(game, 'SETUP')
  for (const v of variants) if (!getVariant(v)) fail(`Variante inconnue : ${v}`)
  const g = clone(game)
  const before = g.variants ?? []
  g.variants = [...new Set(variants)]
  for (const p of g.players) if (p.roleId) p.roleId = switchVariants([p.roleId], before, g.variants)[0]!
  g.bluffs = []
  addLog(g, g.variants.length ? `Variantes : ${g.variants.map((v) => getVariant(v)!.label).join(', ')}.` : 'Règles V1 de référence.')
  return touch(g)
}

export function setScript(game: Game, scriptId: string | null): Game {
  requirePhase(game, 'SETUP')
  const script = getScript(scriptId)
  if (scriptId && !script) fail(`Script inconnu : ${scriptId}`)
  if (script && !script.playable) fail(`${script.label} n’est pas encore jouable dans l’app.`)
  const g = clone(game)
  g.scriptId = scriptId
  g.bluffs = []
  return touch(g)
}

export function countByCategory(roleIds: string[]): Record<Category, number> {
  const out: Record<Category, number> = { investigator: 0, marked: 0, servant: 0, priest: 0 }
  for (const id of roleIds) {
    const r = getRole(id)
    if (r) out[r.category]++
  }
  return out
}

/** Vérifie une composition (liste de rôles) pour un nombre de joueurs. Les avertissements n'empêchent pas de jouer. */
export function checkComposition(roleIds: string[], players: number, scriptId?: string | null, variants: readonly string[] = []): CompositionCheck {
  const errors: string[] = []
  const warnings: string[] = []
  const dist = DISTRIBUTION[players]
  if (!dist) return { errors: [`Format non prévu : ${players} joueurs.`], warnings }
  if (roleIds.length !== players) errors.push(`Il faut ${players} personnages (actuellement ${roleIds.length}).`)
  if (new Set(roleIds).size !== roleIds.length) errors.push('Chaque personnage est unique : doublon détecté.')
  const c = countByCategory(roleIds)
  if (roleIds.length === players && !dist.some((d) => CATEGORIES.every((k) => d[k] === c[k]))) {
    const expected = dist.map((d) => CATEGORIES.map((k) => `${d[k]} ${CATEGORY_PLURAL[k]}`).join(', ')).join(' ou ')
    errors.push(`Répartition attendue : ${expected}.`)
  }
  for (const id of roleIds) {
    for (const ex of getRole(id)?.excludes ?? []) {
      if (roleIds.includes(ex) && id < ex) errors.push(`${getRole(id)!.name} et ${getRole(ex)!.name} ne peuvent pas être en jeu ensemble.`)
    }
  }
  const script = scriptRoles(scriptId, variants)
  if (script) for (const id of roleIds) if (!script.includes(id)) errors.push(`${getRole(id)?.name ?? id} n’est pas dans le script choisi.`)
  for (const id of roleIds) if (getRole(id) && !isPlayable(getRole(id), variants)) errors.push(unplayable(getRole(id)!))
  // Garde-fous internes au MJ (§7.3) : jamais bloquants.
  const has = (...ids: string[]) => ids.every((id) => roleIds.includes(id))
  const info = roleIds.filter((id) => RECURRING_INFO.includes(id))
  if (info.length < 2) warnings.push(`Seulement ${info.length} rôle(s) d’information récurrente : la ville risque de jouer à l’aveugle (2 conseillés).`)
  if (has('armitage', 'angell', 'dyer')) warnings.push('Érudit, Archiviste et Explorateur ensemble : surveillez la production de certitudes.')
  if (has('armitage', 'peaslee') && !roleIds.includes('curwen') && !roleIds.includes('keziah') && !roleIds.includes('olmstead')) {
    warnings.push('Érudit et Guetteur sans Corrupteur, Sorcière ni Sang-Maudit en face : beaucoup d’information certaine.')
  }
  if (has('zann', 'west', 'danforth') && players <= 8) warnings.push('Veilleur, Réanimateur et Leurre à faible effectif : risque d’excès de protection.')
  if (has('suydam', 'slater')) warnings.push('Espion et Voué ensemble : surveillez la quantité de renseignements livrés au Culte.')
  if (roleIds.includes('willett') && !roleIds.includes('curwen')) warnings.push('Aliéniste sans Corrupteur : aucune source de Folie, son pouvoir est presque inutilisable.')
  if (roleIds.includes('derby')) warnings.push('Lié en jeu : surveillez les doubles morts et les fins de partie prématurées.')
  return { errors, warnings }
}

/**
 * Composition tirée au hasard dans le script : valide, et sans avertissement si possible.
 * Respecte la première répartition prévue pour ce nombre de joueurs. Le tirage « équilibré » de la V0.7
 * reposait sur l'ancien catalogue : il reviendra quand le banc aura recalibré le modèle sur la V1.
 */
export function randomComposition(players: number, rng: () => number = Math.random, scriptId?: string | null, variants: readonly string[] = []): string[] {
  const script = scriptRoles(scriptId, variants)
  const dist = DISTRIBUTION[players]?.[0]
  if (!dist) fail(`Format non prévu : ${players} joueurs.`)
  const pick = (cat: Category, n: number) => {
    const pool = playableRoles(variants).filter((r) => r.category === cat && (!script || script.includes(r.id))).map((r) => r.id)
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
    }
    return pool.slice(0, n)
  }
  let best: string[] = []
  let bestWarnings = Infinity
  for (let attempt = 0; attempt < 200; attempt++) {
    const roles = CATEGORIES.flatMap((c) => pick(c, dist[c]))
    const check = checkComposition(roles, players, scriptId, variants)
    if (check.errors.length) continue
    if (check.warnings.length < bestWarnings) { best = roles; bestWarnings = check.warnings.length }
    if (bestWarnings === 0) break
  }
  return best
}

export function validateSetup(game: Game): string[] {
  const errors: string[] = []
  if (!isPlayerCount(game.players.length)) errors.push(`Il faut de ${PLAYER_COUNTS[0]} à ${PLAYER_COUNTS.at(-1)} joueurs.`)
  if (game.players.some((p) => !p.roleId)) errors.push('Tous les joueurs doivent avoir un personnage.')
  else errors.push(...checkComposition(game.players.map((p) => p.roleId!), game.players.length, game.scriptId, game.variants).errors)
  if (game.bluffs.length && game.bluffs.length !== 3) errors.push('Il faut exactement 3 bluffs pour le Grand Prêtre.')
  return errors
}

/** Investigateurs absents, parmi lesquels on choisit les 3 bluffs du Grand Prêtre. */
export function absentInvestigators(game: Game): string[] {
  const present = new Set(game.players.map((p) => p.roleId))
  const script = scriptRoles(game.scriptId, game.variants)
  return playableRoles(game.variants).filter((r) => r.category === 'investigator' && !present.has(r.id) && (!script || script.includes(r.id))).map((r) => r.id)
}

export function randomBluffs(game: Game, rng: () => number = Math.random): string[] {
  const pool = [...absentInvestigators(game)]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
  }
  return pool.slice(0, 3)
}

export function setBluffs(game: Game, roleIds: string[]): Game {
  requirePhase(game, 'SETUP')
  const g = clone(game)
  const absent = new Set(absentInvestigators(g))
  if (roleIds.some((id) => !absent.has(id))) fail('Un bluff doit être un Investigateur absent de la partie.')
  if (new Set(roleIds).size !== roleIds.length) fail('Bluffs en double.')
  if (roleIds.length > 3) fail('Trois bluffs au plus.')
  g.bluffs = [...roleIds]
  return touch(g)
}

/** Démarre la partie : initialise pouvoirs et bluffs, puis ouvre la nuit 1. */
export function startGame(game: Game, rng: () => number = Math.random): Game {
  requirePhase(game, 'SETUP')
  const errors = validateSetup(game)
  if (errors.length) fail(errors.join(' '))
  const g = clone(game)
  for (const p of g.players) {
    p.usesRemaining = getRole(p.roleId)!.maxUses
    p.ghostVote = true
  }
  if (g.bluffs.length !== 3) g.bluffs = randomBluffs(g, rng)
  addLog(g, `Partie démarrée à ${g.players.length} joueurs. Bluffs du Grand Prêtre : ${g.bluffs.map((b) => getRole(b)?.name).join(', ')}.`)
  return touch(beginNight(g))
}
