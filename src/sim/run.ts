/**
 * Une partie simulée de bout en bout, avec le vrai moteur de l'app (mêmes règles que la table).
 *
 * Séparation des informations : les agents ne lisent jamais l'état du moteur. Chaque Investigateur ne connaît
 * que ce que la table sait (annonces, morts, votes) et ses propres réponses de nuit ; le Culte connaît en plus
 * ses membres, ses bluffs et ce que l'Espion et le Voué lui ont appris. Le simulateur joue aussi le MJ : il choisit
 * les réponses fausses données aux joueurs frappés de Folie.
 */
import { CATEGORIES, DISTRIBUTION, PLAYABLE_ROLES, applyVariants, getRole, switchVariants, type PlayerCount } from '@/domain/catalog'
import {
  applyExecution, assignRoles, checkComposition, closeJudgment, closeNomination, createGame, currentStep, endNight,
  hasUsesLeft, livingNeighbours, nominate, openDiscussion, openNominations, playableRoles, previewStep, priestOf, scriptRoles,
  setBallot, setIdGenerator, setPlayers, startGame, startNextNight, stepSpec, submitStep, useExorcism, type StepInput,
} from '@/domain/engine'
import type { Category, Game, NightStep, Player, StepRecord } from '@/domain/types'
import { emptyPublic, posterior, type Fact, type Posterior, type PublicState } from './model'
import { Rng } from './rng'

/* ------------------------------------------------------------------ réglages */

export interface GoodParams {
  /** Probabilité d'une décision au hasard (erreur humaine). */
  noise: number
  /** Probabilité, chaque jour, qu'un Investigateur encore discret annonce son rôle et ses infos. */
  openness: number
  /** Part de réponses fausses que les joueurs prévoient (Folie, apparences). */
  eps: number
  /** Soupçon minimal pour nommer ou voter. */
  minScore: number
  /** Part des infos publiques qu'un joueur retient et prend au sérieux (le reste est oublié ou ignoré). */
  attention: number
  /** Probabilité de suivre le groupe : voter oui quand le vote est sur le point de passer. */
  herd: number
}

export interface CultParams {
  /** Culte « malin » : bluffs cohérents, cibles choisies. Sinon : choix au hasard. */
  smart: boolean
  noise: number
  /** Probabilité qu'un Cultiste vote pour un innocent nommé (vote en bloc : 0,85 ; discret : plus bas). */
  voteRate?: number
}

export interface SimConfig {
  players: PlayerCount
  composition?: string[]
  forcePriest?: string
  /** Rôle imposé dans les compositions tirées. */
  forceRole?: string
  /** Rôles écartés des compositions tirées. */
  exclude?: string[]
  /** Script de la partie : compositions et bluffs viennent de sa liste. */
  script?: string
  /** Répartition imposée (indice dans `DISTRIBUTION[players]`) ; sinon la première. */
  distribution?: number
  /** Variantes de règles en test. */
  variants?: string[]
  /**
   * Contrôles diagnostiques (brief V1.1, §7) : désactiver les pouvoirs des Investigateurs (choix passés, informations
   * ignorées, pas d'exorcisme) ou ceux des Servants (choix passés ou sans effet, renseignements ignorés).
   */
  controls?: { noGoodPowers?: boolean; noServantPowers?: boolean }
  good: GoodParams
  cult: CultParams
  /** Probabilité que le MJ donne une réponse fausse à un joueur frappé de Folie. */
  mjLie: number
  maxNights: number
  trace: boolean
}

export const NOVICE: GoodParams = { noise: 0.3, openness: 0.6, eps: 0.15, minScore: 0.25, attention: 0.45, herd: 0.35 }
export const CASUAL: GoodParams = { noise: 0.2, openness: 0.75, eps: 0.15, minScore: 0.25, attention: 0.6, herd: 0.25 }
export const SHARP: GoodParams = { noise: 0.05, openness: 0.95, eps: 0.12, minScore: 0.25, attention: 0.9, herd: 0.05 }
export const SMART_CULT: CultParams = { smart: true, noise: 0.1 }
export const NAIVE_CULT: CultParams = { smart: false, noise: 0.5 }

export const DEFAULT_CONFIG: SimConfig = {
  players: 7, script: 'arkham', good: CASUAL, cult: SMART_CULT, mjLie: 0.75, maxNights: 12, trace: false,
}

/* ------------------------------------------------------------------ résultat */

export type EndReason = 'priest_executed' | 'priest_redirected' | 'priest_exorcised' | 'no_investigators' | 'two_left' | 'unresolved'

export interface GameResult {
  seed: string
  winner: 'investigator' | 'cultist' | 'unresolved' | 'invalid'
  reason: EndReason | 'invalid'
  error?: string
  nights: number
  players: number
  roles: string[]
  priest: string
  /** Camps des exécutés, dans l'ordre. */
  executions: ('priest' | 'servant' | 'good')[]
  daysWithoutExecution: number
  danforth: 'unused' | 'used' | 'killed_priest'
  dyerUsed: boolean
  /** Exorciste : jamais utilisé, a tué un Servant, ou rien ne s'est passé. */
  merian: 'unused' | 'hit' | 'miss'
  /** Nombre de morts évitées par une protection ou une garde à vue, de nuit. */
  saves: number
  /** Cthulhu a utilisé son second choix. */
  castroRetry: boolean
  /** Le Réanimateur a ramené quelqu'un. */
  westRevived: boolean
  /** Exécution évitée par l'Hypnotiseur. */
  hypnosisSaved: boolean
  /** Le Justicier (variante) a été exécuté avec une désignation valable. */
  justiceRevealed: boolean
  /** Le Lié est mort avec un exécuté. */
  bondDeath: boolean
  madAnswers: number
  trace?: string[]
}

/** Nombre pseudo-aléatoire stable dans [0, 1) tiré d'une chaîne. */
function hash01(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/* ------------------------------------------------------------------ composition */

/**
 * Composition tirée selon les règles V1, puis adaptée aux variantes (échange de rôles) : à graine égale,
 * V1 et variantes jouent les mêmes tables, ce qui rend les comparaisons appariées.
 */
export function sampleComposition(players: PlayerCount, rng: Rng, opts: { forcePriest?: string; forceRole?: string; exclude?: string[]; script?: string; distribution?: number; variants?: string[] } = {}): string[] {
  const only = scriptRoles(opts.script)
  const dist = DISTRIBUTION[players]![opts.distribution ?? 0] ?? DISTRIBUTION[players]![0]!
  let best: string[] = []
  for (let attempt = 0; attempt < 3000; attempt++) {
    const pick = (cat: Category, n: number) =>
      rng.shuffle(PLAYABLE_ROLES.filter((r) => r.category === cat && !(opts.exclude ?? []).includes(r.id) && (!only || only.includes(r.id))).map((r) => r.id)).slice(0, n)
    const roles = CATEGORIES.flatMap((c) => (c === 'priest' && opts.forcePriest ? [opts.forcePriest] : pick(c, dist[c])))
    if (opts.forceRole && !roles.includes(switchVariants([opts.forceRole], opts.variants ?? [], [])[0]!)) continue
    if (checkComposition(roles, players, opts.script).errors.length) continue
    best = roles
    break
  }
  return applyVariants(best, opts.variants ?? [])
}

/* ------------------------------------------------------------------ valeurs */

/** Valeur d'un rôle pour la ville (= priorité de meurtre pour le Culte, priorité de protection pour la ville). */
const VALUE: Record<string, number> = {
  armitage: 3, peaslee: 3, ammi: 2.2, willett: 1.8, wilmarth: 1.6, angell: 1, dyer: 2.2, zann: 2.5, west: 2,
  danforth: 1.3, legrasse: 1.6, merian: 2.5, munoz: 1.2, slater: 0.4, derby: 0.8, olmstead: 0.5, ammi_ancre: 2, justicier: 1,
}
const INFO_ROLES = ['armitage', 'peaslee', 'ammi', 'ammi_ancre', 'willett', 'wilmarth', 'angell', 'dyer', 'munoz']

interface Mind {
  id: string
  role: string
  good: boolean
  revealed: boolean
  /** Infos reçues et déclarations, dans l'ordre ; `sharedUpTo` = combien sont déjà publiques. */
  known: Fact[]
  sharedUpTo: number
  /** Cultiste : nuits pour lesquelles il a déjà inventé un récit. */
  fabricatedUpTo: number
}

interface Team {
  members: Set<string>
  /** Monde inventé que les menteurs racontent : un faux Grand Prêtre et un faux Servant. */
  fakePriest: string | null
  fakeServant: string | null
  knownRoles: Map<string, string>
}

class Simulation {
  g!: Game
  readonly rng: Rng
  readonly cfg: SimConfig
  pub!: PublicState
  minds = new Map<string, Mind>()
  team: Team = { members: new Set(), fakePriest: null, fakeServant: null, knownRoles: new Map() }
  executedOnDay = new Map<number, string>()
  /** Morts déjà consultés par chaque Médium. */
  seenDead = new Map<string, Set<string>>()
  /** Joueur nommé par le Fanatique, par jour. */
  fanaticNominee = new Map<number, string>()
  result: GameResult
  private postCache = new Map<string, Posterior>()

  constructor(cfg: SimConfig, seed: string) {
    this.cfg = cfg
    this.rng = new Rng(seed)
    this.result = {
      seed, winner: 'unresolved', reason: 'unresolved', nights: 0, players: cfg.players, roles: [], priest: '', executions: [],
      daysWithoutExecution: 0, danforth: 'unused', dyerUsed: false, merian: 'unused', saves: 0, castroRetry: false,
      westRevived: false, hypnosisSaved: false, justiceRevealed: false, bondDeath: false, madAnswers: 0, ...(cfg.trace ? { trace: [] } : {}),
    }
  }

  log(s: string): void {
    this.result.trace?.push(s)
  }
  name(id: string | null | undefined): string {
    return this.g.players.find((p) => p.id === id)?.name ?? '—'
  }
  player(id: string): Player {
    return this.g.players.find((p) => p.id === id)!
  }
  alive(): Player[] {
    return this.g.players.filter((p) => p.alive)
  }
  touch(): void {
    this.postCache.clear()
  }

  /* ---------------- croyances ---------------- */

  /** Ce que pense un Investigateur (ou la table, `id = null`). */
  belief(id: string | null): Posterior {
    const key = id ?? '__public__'
    const hit = this.postCache.get(key)
    if (hit) return hit
    const m = id ? this.minds.get(id) : undefined
    const good = !!m && m.good
    const extra = good ? m!.known.slice(m!.sharedUpTo) : []
    // Chaque joueur retient une partie des infos publiques, toujours la même (ses propres infos, toujours).
    const att = this.cfg.good.attention
    const pub = good && att < 1 ? { ...this.pub, facts: this.pub.facts.filter((f, i) => f.by === id || hash01(`${this.result.seed}:${id}:${i}`) < att) } : this.pub
    const post = posterior(pub, extra, good ? m!.id : null, this.cfg.good.eps)
    this.postCache.set(key, post)
    return post
  }

  /** Soupçon utile à la ville : le Grand Prêtre compte plus que les Servants. */
  score(post: Posterior, x: string): number {
    const pr = post.priest.get(x) ?? 0
    return pr + 0.3 * ((post.cult.get(x) ?? 0) - pr)
  }

  valueOf(x: string, forCult: boolean): number {
    const role = forCult ? (this.team.knownRoles.get(x) ?? this.pub.claims.get(x)) : this.pub.claims.get(x)
    return role ? (VALUE[role] ?? 1) : 1
  }

  /* ---------------- mise en place ---------------- */

  setup(): void {
    const cfg = this.cfg
    const roles = cfg.composition ?? sampleComposition(cfg.players, this.rng.fork('composition'), cfg)
    const seated = this.rng.fork('seats').shuffle(roles)
    let g = setPlayers({ ...createGame(), variants: cfg.variants ?? [], scriptId: cfg.script ?? null }, seated.map((_, i) => `J${i + 1}`))
    g = assignRoles(g, Object.fromEntries(g.players.map((p, i) => [p.id, seated[i]!])))
    const r = this.rng.fork('start')
    this.g = startGame(g, () => r.next())
    const servants = seated.filter((id) => getRole(id)?.category === 'servant').length
    this.pub = emptyPublic(this.g.players.map((p) => p.id), servants)
    for (const p of this.g.players) {
      this.minds.set(p.id, { id: p.id, role: p.roleId!, good: p.faction === 'investigator', revealed: false, known: [], sharedUpTo: 0, fabricatedUpTo: 0 })
    }
    this.result.roles = seated
    this.result.priest = priestOf(this.g)!.roleId!
    this.log(`Composition : ${this.g.players.map((p) => `${p.name}=${getRole(p.roleId)!.name}`).join(', ')} · bluffs ${this.g.bluffs.map((b) => getRole(b)!.name).join(', ')}`)
  }

  /* ---------------- nuit ---------------- */

  night(): void {
    const n = this.g.nightNumber
    for (let guard = 0; guard < 60; guard++) {
      const step = currentStep(this.g)
      if (!step) break
      const input = this.decide(step)
      const preview = previewStep(this.g, step.id, input)
      if ((!input.passed || step.roleId === 'west' || step.kind === 'vow_wake') && preview.options.length && preview.truth !== null) {
        if (!preview.mad) input.answer = this.rng.pick(preview.options) // plusieurs réponses vraies (Guetteur)
        else if (this.rng.chance(this.cfg.mjLie)) {
          const lies = preview.options.filter((o) => o !== preview.truth)
          if (lies.length) {
            input.answer = this.rng.pick(lies)
            this.result.madAnswers++
          }
        }
      }
      this.g = submitStep(this.g, step.id, input)
      this.observe(step, this.g.night!.records.at(-1)!)
    }
    const kills = this.g.night!.kills
    this.g = endNight(this.g)
    const deaths = this.g.nightHistory.at(-1)!.deaths
    this.pub.victims.set(n, deaths[0] ?? null)
    this.result.saves += kills.filter((k) => k.outcome === 'protected' || k.outcome === 'custody').length
    for (const d of deaths) this.pub.alive.delete(d)
    this.log(`Nuit ${n} : ${deaths.length ? `mort de ${deaths.map((d) => this.name(d)).join(', ')}` : 'personne'}${this.g.custody?.night === n ? ` · garde à vue de ${this.name(this.g.custody.playerId)}` : ''}`)
    this.touch()
  }

  /** Choix d'un joueur (ou du MJ) au réveil en cours. */
  decide(step: NightStep): StepInput {
    if (step.kind === 'cult_intro' || step.kind === 'vow_wake' || !step.playerId) return { targetIds: [] }
    const p = this.player(step.playerId)
    const role = getRole(p.roleId)!
    if (role.category === 'priest') return this.priestChoice(step, p)
    const spec = stepSpec(this.g, step)
    const cands = spec.candidates.map((c) => c.id)
    if (spec.count === 0) return { targetIds: [] }
    if (cands.length < spec.count) return { targetIds: [], passed: true }
    const rnd = (k: number, pool = cands) => this.rng.shuffle(pool).slice(0, k)
    const mind = this.minds.get(p.id)!
    const n = this.g.nightNumber

    if (!mind.good && this.cfg.controls?.noServantPowers) {
      // Contrôle : Servant neutralisé. Choix facultatif passé ; choix obligatoire sans effet utile
      // (Sorcière : un innocent, qui apparaît déjà Investigateur ; Corrupteur, Espion : un allié).
      if (spec.optional) return { targetIds: [], passed: true }
      const pool = role.id === 'keziah' ? cands.filter((c) => !this.team.members.has(c)) : cands.filter((c) => this.team.members.has(c))
      return { targetIds: this.rng.shuffle(pool.length >= spec.count ? pool : cands).slice(0, spec.count) }
    }
    if (mind.good && this.cfg.controls?.noGoodPowers && role.category === 'investigator') {
      if (spec.optional) return { targetIds: [], passed: true }
      return { targetIds: rnd(spec.count) } // l'information reçue sera ignorée
    }
    if (!mind.good) {
      const chosen = this.cultPower(role.id, cands, p.id)
      for (const c of this.rng.shuffle(cands)) if (chosen.length < spec.count && !chosen.includes(c)) chosen.push(c)
      return { targetIds: chosen.slice(0, spec.count) }
    }
    if (role.id === 'angell') {
      // Le MJ désigne : au hasard parmi les innocents (ou un Cultiste, s'il veut tromper un Archiviste fou).
      const cult = cands.filter((c) => this.player(c).faction === 'cultist')
      const lie = this.isMadNow(p.id) && cult.length > 0 && this.rng.chance(this.cfg.mjLie)
      if (lie) this.result.madAnswers++
      const honest = cands.filter((c) => this.player(c).faction !== 'cultist')
      return { targetIds: lie ? [this.rng.pick(cult), ...this.rng.shuffle(honest).slice(0, spec.count - 1)] : rnd(spec.count) }
    }
    if (role.id === 'munoz') {
      // Le Fanatique vérifie le joueur qu'il a nommé aujourd'hui, s'il le soupçonne encore.
      const nominee = this.fanaticNominee.get(n - 1)
      if (!nominee || !cands.includes(nominee)) return { targetIds: [], passed: true }
      return this.score(this.belief(p.id), nominee) >= 0.2 || n >= 4 ? { targetIds: [nominee] } : { targetIds: [], passed: true }
    }
    if (this.rng.chance(this.cfg.good.noise)) {
      if (spec.optional && this.rng.chance(0.5)) return { targetIds: [], passed: true }
      return { targetIds: rnd(spec.count) }
    }
    const post = this.belief(p.id)
    const bySuspicion = [...cands].sort((a, b) => this.score(post, b) - this.score(post, a))
    const byTrust = [...cands].sort((a, b) => (post.cult.get(a) ?? 0) - (post.cult.get(b) ?? 0) || this.valueOf(b, false) - this.valueOf(a, false))
    const top = bySuspicion[0]!
    const L = this.alive().length
    switch (role.id) {
      case 'armitage': {
        const a = this.rng.chance(0.7) ? top : this.rng.pick(bySuspicion.slice(0, 3))
        const b = byTrust.find((x) => x !== a) ?? cands.find((x) => x !== a)!
        return { targetIds: [a, b] }
      }
      case 'peaslee':
        return { targetIds: [this.rng.chance(0.75) ? top : this.rng.pick(bySuspicion.slice(0, 3))] }
      case 'willett': {
        // Sonder celui dont l'information pèse le plus, parmi ceux qu'on croit innocents.
        const pickW = [...cands].filter((x) => (post.cult.get(x) ?? 0) < 0.5).sort((a, b) => this.valueOf(b, false) - this.valueOf(a, false))[0]
        return { targetIds: [pickW ?? byTrust[0]!] }
      }
      case 'wilmarth': {
        const seen = this.seenDead.get(p.id) ?? new Set<string>()
        const when = (x: string) => { const d = this.player(x); return d.deathNight !== null ? 2 * d.deathNight - 1 : 2 * (d.deathDay ?? 0) }
        // Les morts dont le rôle annoncé reste douteux d'abord ; on garde un usage pour plus tard.
        const fresh = cands.filter((x) => !seen.has(x)).sort((a, b) => when(b) - when(a))
        if (!fresh.length || (p.usesRemaining === 2 && n < 3 && this.rng.chance(0.5))) return { targetIds: [], passed: true }
        seen.add(fresh[0]!)
        this.seenDead.set(p.id, seen)
        return { targetIds: [fresh[0]!] }
      }
      case 'ammi': {
        // Le joueur dont les voisins concentrent le plus d'incertitude sur le Culte.
        const gain = (x: string) => -Math.abs(livingNeighbours(this.g, x).reduce((acc, nb) => acc + (post.cult.get(nb.id) ?? 0), 0) - 0.5)
        return { targetIds: [[...cands].sort((a, b) => gain(b) - gain(a))[0]!] }
      }
      case 'ammi_ancre': {
        // Ancre : la place dont les voisins concentrent le plus d'incertitude. Changement unique quand l'ancre
        // ne donne plus rien (deux NON de suite).
        const gain = (x: string) => -Math.abs(livingNeighbours(this.g, x).reduce((acc, nb) => acc + (post.cult.get(nb.id) ?? 0), 0) - 0.5)
        const best = [...cands].sort((a, b) => gain(b) - gain(a))[0]!
        if (!spec.optional) return { targetIds: [best] }
        const last = mind.known.filter((f) => f.k === 'nearCult' && f.by === p.id).slice(-2)
        return last.length === 2 && last.every((f) => f.k === 'nearCult' && !f.v) ? { targetIds: [best] } : { targetIds: [], passed: true }
      }
      case 'justicier': return { targetIds: [top] } // désigner chaque nuit ne coûte rien : le plus suspect
      case 'dyer': {
        // Une seule fois : attendre que des soupçons se dessinent (nuit 2 ou 3), viser les trois plus suspects.
        if (n < 2 || (n === 2 && this.rng.chance(0.5))) return { targetIds: [], passed: true }
        return { targetIds: bySuspicion.slice(0, 3) }
      }
      case 'zann': {
        const best = [...cands].sort((a, b) => this.valueOf(b, false) * (1 - (post.cult.get(b) ?? 0)) - this.valueOf(a, false) * (1 - (post.cult.get(a) ?? 0)))
        return { targetIds: [best[0]!] }
      }
      case 'west': return { targetIds: [cands[0]!] } // un assassiné à ramener : toujours
      case 'danforth': {
        const pr = post.priest.get(top) ?? 0
        if (pr < 0.35 && n < 4) return { targetIds: [], passed: true }
        const keeper = [...cands].filter((x) => x !== top).sort((a, b) => this.valueOf(b, false) * (1 - (post.cult.get(b) ?? 0)) - this.valueOf(a, false) * (1 - (post.cult.get(a) ?? 0)))[0]!
        return { targetIds: [top, keeper] }
      }
      case 'legrasse': {
        // Garder à vue le Grand Prêtre présumé (pas de meurtre), ou protéger un pilier en fin de partie.
        const byPriest = [...cands].sort((a, b) => (post.priest.get(b) ?? 0) - (post.priest.get(a) ?? 0))
        if ((post.priest.get(byPriest[0]!) ?? 0) >= 0.4 || L <= 5) return { targetIds: [byPriest[0]!] }
        return { targetIds: [], passed: true }
      }
      case 'olmstead': case 'derby':
        // Malédiction ou lien : sur le joueur le plus sûr (le moins de dégâts, le moins de risque d'exécution).
        return { targetIds: [byTrust[0]!] }
      case 'slater':
        // Livrer au Grand Prêtre un joueur qu'on croit Cultiste : l'information ne lui sert à rien.
        return { targetIds: [top] }
      default:
        return { targetIds: rnd(spec.count) }
    }
  }

  /** Pouvoirs des Servants. */
  cultPower(roleId: string, cands: string[], self: string): string[] {
    const smart = this.cfg.cult.smart && !this.rng.chance(this.cfg.cult.noise)
    if (!smart) return [this.rng.pick(cands)]
    const priest = priestOf(this.g)!
    const goods = cands.filter((c) => !this.team.members.has(c))
    const pub = this.belief(null)
    const threat = (x: string) => this.valueOf(x, true) * (1 - (pub.cult.get(x) ?? 0) * 0.5) * (INFO_ROLES.includes(this.team.knownRoles.get(x) ?? this.pub.claims.get(x) ?? '') ? 1.3 : 1)
    const mostDangerous = [...goods].sort((a, b) => threat(b) - threat(a))[0]
    switch (roleId) {
      case 'curwen': return [mostDangerous ?? this.rng.pick(cands)]
      case 'keziah': return [cands.includes(priest.id) && (pub.cult.get(priest.id) ?? 0) >= (pub.cult.get(self) ?? 0) ? priest.id : self]
      case 'asenath': {
        // Protéger de l'exécution le membre du Culte le plus soupçonné.
        const allies = cands.filter((c) => this.team.members.has(c))
        return [[...allies].sort((a, b) => (pub.cult.get(b) ?? 0) - (pub.cult.get(a) ?? 0))[0] ?? priest.id]
      }
      case 'suydam': {
        const unknown = goods.filter((x) => !this.team.knownRoles.has(x))
        return [[...unknown].sort((a, b) => threat(b) - threat(a))[0] ?? mostDangerous ?? this.rng.pick(cands)]
      }
      default: return [this.rng.pick(cands)]
    }
  }

  priestChoice(step: NightStep, p: Player): StepInput {
    const smart = this.cfg.cult.smart && !this.rng.chance(this.cfg.cult.noise)
    const spec = stepSpec(this.g, step)
    const cands = spec.candidates.map((c) => c.id).filter((x) => !this.team.members.has(x))
    if (!cands.length) return { targetIds: [], passed: true }
    const pub = this.belief(null)
    const value = (x: string) => this.valueOf(x, true) * (1 - (pub.cult.get(x) ?? 0) * 0.6) * (0.85 + 0.3 * this.rng.next())
    const best = () => (smart ? [...cands].sort((a, b) => value(b) - value(a))[0]! : this.rng.pick(cands))
    if (spec.action === 'Déguiser') {
      // Second déguisement : seulement quand un détecteur risque de lire le Grand Prêtre (sinon on le garde).
      if (step.kind === 'disguise' && !(this.g.nightNumber >= 3 && ((pub.priest.get(p.id) ?? 0) >= 0.25 || this.rng.chance(0.3)))) return { targetIds: [], passed: true }
      return { targetIds: [best()] }
    }
    if (!smart) return { targetIds: [this.rng.pick(cands)] }
    const pool = cands.filter((x) => x !== this.team.fakePriest || cands.length === 1)
    return { targetIds: [[...pool].sort((a, b) => value(b) - value(a))[0]!] }
  }

  /** Ce que l'acteur apprend après son réveil. */
  observe(step: NightStep, rec: StepRecord): void {
    const n = this.g.nightNumber
    if (step.kind === 'cult_intro') {
      for (const p of this.g.players) if (p.faction === 'cultist') {
        this.team.members.add(p.id)
        this.team.knownRoles.set(p.id, p.roleId!)
      }
      return
    }
    if (step.kind === 'vow_wake') {
      const vow = [...this.g.night!.records].reverse().find((r) => r.roleId === 'slater' && r.kind === 'role')
      const roleName = rec.given?.split(' : ')[1]
      const r = PLAYABLE_ROLES.find((x) => x.name === roleName)
      if (vow?.targetIds[0] && r) this.team.knownRoles.set(vow.targetIds[0], r.id)
      return
    }
    if (step.kind === 'retry' && !rec.passed) this.result.castroRetry = true
    if (rec.roleId === 'danforth' && !rec.passed) this.result.danforth = 'used'
    if (rec.roleId === 'dyer' && !rec.passed) this.result.dyerUsed = true
    if (rec.roleId === 'west' && !rec.passed && rec.targetIds.length) this.result.westRevived = true
    if (!rec.playerId || (rec.passed && rec.roleId !== 'west') || step.kind !== 'role') return
    const m = this.minds.get(rec.playerId)!
    const t = rec.targetIds
    if (this.cfg.trace) this.log(`  ${rec.summary}`)
    if (!m.good) {
      if (rec.roleId === 'suydam' && rec.given && !this.cfg.controls?.noServantPowers) {
        const r = PLAYABLE_ROLES.find((x) => x.name === rec.given)
        if (r && t[0]) this.team.knownRoles.set(t[0], r.id)
      }
      return
    }
    if (this.cfg.controls?.noGoodPowers && getRole(rec.roleId)?.category === 'investigator') return
    const add = (f: Fact) => m.known.push(f)
    const by = m.id
    if (t.length && !['angell', 'west', 'munoz'].includes(rec.roleId ?? '')) add({ k: 'action', by, n, targets: [...t] })
    const given = rec.given
    if (given === null) return
    switch (rec.roleId) {
      case 'armitage': add({ k: 'same', by, n, a: t[0]!, b: t[1]!, v: given === 'OUI' }); break
      case 'munoz': add({ k: 'faction', by, n, x: t[0]!, cult: given === 'Cultiste', noPriest: true }); break
      case 'wilmarth': {
        const r = PLAYABLE_ROLES.find((x) => x.name === given)
        if (r && t[0]) add({ k: 'faction', by, n, x: t[0], cult: r.category === 'servant' || r.category === 'priest' })
        break
      }
      case 'ammi': add({ k: 'nearCult', by, n, around: livingNeighbours(this.g, t[0]!).map((x) => x.id), v: given === 'OUI' }); break
      case 'ammi_ancre': add({ k: 'nearCult', by, n, around: livingNeighbours(this.g, t[0]!).filter((x) => x.id !== t[0]).map((x) => x.id), v: given === 'OUI' }); break
      case 'dyer': add({ k: 'count', by, n, ids: [...t], v: Number(given) }); break
      case 'angell': for (const x of t) add({ k: 'faction', by, n, x, cult: false }); break
      case 'peaslee': {
        const target = given === 'personne' ? null : this.g.players.find((p) => p.name === given)?.id ?? null
        add({ k: 'visited', by, n, x: t[0]!, target })
        break
      }
    }
  }

  /* ---------------- jour : annonces ---------------- */

  /** Les Investigateurs partagent ce qu'ils savent ; le Culte raconte son monde inventé. */
  talk(): void {
    const day = this.g.dayNumber
    for (const p of this.rng.shuffle(this.alive())) {
      const m = this.minds.get(p.id)!
      if (!m.good) continue
      if (!m.revealed && (day >= 3 || this.rng.chance(this.cfg.good.openness))) {
        m.revealed = true
        this.pub.claims.set(p.id, m.role)
      }
      if (m.revealed) this.share(m)
    }
    this.chooseFakeWorld()
    for (const p of this.alive()) {
      const m = this.minds.get(p.id)!
      if (m.good) continue
      if (!this.pub.claims.has(p.id)) {
        if (this.cfg.cult.smart || this.rng.chance(0.6)) this.pub.claims.set(p.id, this.pickBluff(p.id))
        else continue
      }
      this.fabricate(m)
    }
    this.touch()
  }

  share(m: Mind): void {
    for (const f of m.known.slice(m.sharedUpTo)) this.pub.facts.push(f)
    m.sharedUpTo = m.known.length
    this.touch()
  }

  pickBluff(id: string): string {
    const used = new Set(this.pub.claims.values())
    const bluffs = this.g.bluffs.filter((b) => !used.has(b))
    const script = scriptRoles(this.g.scriptId, this.g.variants)
    const any = playableRoles(this.g.variants).filter((r) => r.category === 'investigator' && (!script || script.includes(r.id))).map((r) => r.id)
    if (!this.cfg.cult.smart) return this.rng.chance(0.4) ? this.rng.pick(any) : (bluffs[0] ?? this.rng.pick(any))
    const info = bluffs.filter((b) => INFO_ROLES.includes(b))
    const isPriest = getRole(this.player(id).roleId)?.category === 'priest'
    const choice = isPriest ? (info[0] ?? bluffs[0]) : (bluffs.find((b) => !info.includes(b)) ?? bluffs[0])
    return choice ?? this.rng.pick(any)
  }

  chooseFakeWorld(): void {
    const goods = this.alive().filter((p) => !this.team.members.has(p.id) && !this.pub.confirmed.has(p.id)).map((p) => p.id)
    const fp = this.team.fakePriest
    if (!fp || !this.player(fp).alive) this.team.fakePriest = goods.length ? this.rng.pick(goods) : null
    const fs = this.team.fakeServant
    if (!fs || fs === this.team.fakePriest) this.team.fakeServant = this.rng.pick(goods.filter((x) => x !== this.team.fakePriest).concat([this.team.fakePriest ?? goods[0] ?? '']))
  }

  /** Un menteur invente, pour chaque nuit passée, ce que son rôle annoncé aurait appris dans le monde inventé. */
  fabricate(m: Mind): void {
    const role = this.pub.claims.get(m.id)
    const F = this.team.fakePriest
    const S = this.team.fakeServant
    const appF = (x: string) => x === F || x === S || this.pub.claims.get(x) === 'olmstead'
    const others = this.alive().filter((p) => p.id !== m.id).map((p) => p.id)
    const smart = this.cfg.cult.smart
    for (let n = m.fabricatedUpTo + 1; n <= this.g.nightNumber; n++) {
      const by = m.id
      const push = (f: Fact) => this.pub.facts.push(f)
      const frame = !!F && F !== m.id && this.player(F).alive && (smart ? this.rng.chance(0.6) : this.rng.chance(0.3))
      switch (role) {
        case 'armitage': {
          const a = frame ? F! : this.rng.pick(others)
          const b = this.rng.pick(others.filter((x) => x !== a))
          push({ k: 'action', by, n, targets: [a, b] })
          push({ k: 'same', by, n, a, b, v: smart ? appF(a) === appF(b) : this.rng.chance(0.5) })
          break
        }
        case 'peaslee': {
          const x = frame ? F! : this.rng.pick(others)
          const victim = this.pub.victims.get(n)
          const declared = (this.pub.facts.find((f) => f.k === 'action' && f.by === x && f.n === n) as { targets: string[] } | undefined)?.targets ?? []
          const target = x === F && n >= 2 && victim ? victim : declared[0] ?? null
          push({ k: 'action', by, n, targets: [x] })
          push({ k: 'visited', by, n, x, target })
          break
        }
        case 'ammi': case 'ammi_ancre': {
          const x = (F && others.find((o) => livingNeighbours(this.g, o).some((nb) => nb.id === F))) ?? this.rng.pick(others)
          const around = livingNeighbours(this.g, x).map((nb) => nb.id)
          push({ k: 'action', by, n, targets: [x] })
          push({ k: 'nearCult', by, n, around, v: around.some((a) => a === F || a === S) })
          break
        }
        case 'dyer':
          if (n === 2 && F) {
            const three = [F, ...this.rng.shuffle(others.filter((x) => x !== F)).slice(0, 2)]
            push({ k: 'action', by, n, targets: three })
            push({ k: 'count', by, n, ids: three, v: three.filter(appF).length })
          }
          break
        case 'zann':
          if (n >= 2) push({ k: 'action', by, n, targets: [this.rng.pick(others)] })
          break
        case 'angell':
          if (n === 1) {
            const allies = [...this.team.members].filter((x) => x !== m.id && this.player(x).alive)
            push({ k: 'faction', by, n, x: this.rng.pick(others), cult: false })
            push({ k: 'faction', by, n, x: allies.length && this.rng.chance(0.5) ? this.rng.pick(allies) : this.rng.pick(others), cult: false })
          }
          break
      }
    }
    m.fabricatedUpTo = this.g.nightNumber
  }

  /* ---------------- jour : exorcisme ---------------- */

  dayPowers(): void {
    const mer = this.g.players.find((p) => p.roleId === 'merian' && p.alive && hasUsesLeft(p))
    if (!mer || !this.minds.get(mer.id)!.good || this.g.dayNumber < 2 || this.cfg.controls?.noGoodPowers) return
    const post = this.belief(mer.id)
    const cands = this.alive().filter((p) => p.id !== mer.id).map((p) => p.id)
    // Chercher un Servant : un joueur du Culte qui n'est pas le Grand Prêtre. Un échec ne coûte que l'usage.
    const servantScore = (x: string) => (post.cult.get(x) ?? 0) - (post.priest.get(x) ?? 0)
    const best = [...cands].sort((a, b) => servantScore(b) - servantScore(a))[0]
    const L = this.alive().length
    if (!best || !(servantScore(best) >= 0.35 || (L <= 5 && servantScore(best) >= 0.2))) return
    this.g = useExorcism(this.g, mer.id, best)
    const rec = this.g.dayPowers.at(-1)!
    this.minds.get(mer.id)!.revealed = true
    this.pub.claims.set(mer.id, 'merian')
    if (rec.given === 'mort') {
      this.result.merian = 'hit'
      this.pub.confirmed.add(mer.id)
      this.pub.facts.push({ k: 'servant', by: mer.id, n: this.g.nightNumber, x: best, v: true })
      this.pub.alive.delete(best)
    } else {
      this.result.merian = 'miss'
      this.pub.facts.push({ k: 'servant', by: mer.id, n: this.g.nightNumber, x: best, v: false })
    }
    this.log(`Jour ${this.g.dayNumber} : ${rec.summary}`)
    this.touch()
  }

  isMadNow(id: string): boolean {
    const f = this.g.folie
    return !!f && f.playerId === id && f.night === this.g.nightNumber
  }

  /* ---------------- jour : jugement ---------------- */

  wantsNominee(id: string, pool: string[]): string | null {
    const m = this.minds.get(id)!
    const L = this.alive().length
    if (!m.good) {
      const goods = pool.filter((x) => !this.team.members.has(x))
      if (!goods.length) return null
      if (!this.cfg.cult.smart) return this.rng.chance(0.3) ? this.rng.pick(goods) : null
      if (L <= 4) return [...goods].sort((a, b) => this.score(this.belief(null), b) - this.score(this.belief(null), a))[0]!
      if (!this.rng.chance(0.5)) return null
      const F = this.team.fakePriest
      return F && goods.includes(F) ? F : [...goods].sort((a, b) => this.score(this.belief(null), b) - this.score(this.belief(null), a))[0]!
    }
    if (!pool.length) return null
    if (this.rng.chance(this.cfg.good.noise * 0.5)) return this.rng.chance(0.5) ? this.rng.pick(pool) : null
    const post = this.belief(id)
    const best = [...pool].sort((a, b) => this.score(post, b) - this.score(post, a))[0]
    if (!best) return null
    if (L === 3) return best
    if (L === 4) return (post.priest.get(best) ?? 0) >= 0.45 ? best : null
    return this.score(post, best) >= this.cfg.good.minScore ? best : null
  }

  wantsVote(id: string, cand: string, dead: boolean): boolean {
    if (id === cand) return false
    const m = this.minds.get(id)!
    const L = this.alive().length
    if (!m.good) {
      if (this.team.members.has(cand)) return false
      if (dead) return L <= 4
      return L <= 4 || this.rng.chance(this.cfg.cult.smart ? (this.cfg.cult.voteRate ?? 0.85) : 0.5)
    }
    // Le Lié ne vote pas l'exécution du joueur auquel il s'est lié.
    if (m.role === 'derby' && this.g.bond?.playerId === cand && this.g.bond.night === this.g.dayNumber) return false
    const post = this.belief(id)
    const others = this.alive().filter((p) => p.id !== id).map((p) => p.id)
    const top = Math.max(...others.map((x) => this.score(post, x)))
    const mine = this.score(post, cand)
    const isTop = mine >= top - 1e-9
    let yes: boolean
    if (L === 3) yes = isTop
    else if (L === 4) yes = (post.priest.get(cand) ?? 0) >= 0.45
    else yes = mine >= this.cfg.good.minScore && mine >= 0.8 * top
    if (dead) yes = yes && (L <= 4 || mine >= 0.6)
    if (this.rng.chance(this.cfg.good.noise * 0.25)) yes = !yes
    return yes
  }

  judgment(): void {
    if (this.cfg.trace) {
      const post = this.belief(null)
      this.log(`Jour ${this.g.dayNumber} · annonces : ${[...this.pub.claims].map(([x, r]) => `${this.name(x)}=${getRole(r)?.name}`).join(', ')}`)
      this.log(`  soupçon public (GP/Culte) : ${this.alive().map((p) => `${p.name} ${Math.round(100 * (post.priest.get(p.id) ?? 0))}/${Math.round(100 * (post.cult.get(p.id) ?? 0))}`).join(', ')}`)
    }
    this.g = openNominations(this.g)
    const day = this.g.dayNumber
    const nominated = new Set<string>()
    for (const nominator of this.rng.shuffle(this.alive().map((p) => p.id))) {
      const pool = this.alive().map((p) => p.id).filter((x) => x !== nominator && !nominated.has(x))
      let cand = this.wantsNominee(nominator, pool)
      // Le Fanatique doit nommer quelqu'un chaque jour.
      const fanatic = this.player(nominator).roleId === 'munoz'
      if (!cand && fanatic && pool.length) {
        const post = this.belief(nominator)
        cand = [...pool].sort((a, b) => this.score(post, b) - this.score(post, a))[0]!
      }
      if (!cand) continue
      if (fanatic) this.fanaticNominee.set(day, cand)
      nominated.add(cand)
      this.g = nominate(this.g, nominator, cand)
      // Le candidat se défend : un Investigateur encore discret dévoile son rôle et ses infos.
      const cm = this.minds.get(cand)!
      if (cm.good && !cm.revealed) {
        cm.revealed = true
        this.pub.claims.set(cand, cm.role)
        this.share(cm)
      } else if (!cm.good && !this.pub.claims.has(cand)) {
        this.pub.claims.set(cand, this.pickBluff(cand))
        this.fabricate(cm)
        this.touch()
      }
      const threshold = this.g.judgment!.threshold
      for (const v of this.g.players) {
        if (!v.alive && !v.ghostVote) continue
        let yes = this.wantsVote(v.id, cand, !v.alive)
        const nom = this.g.judgment!.nominations.at(-1)!
        const count = nom.voterIds.length + nom.ghostVoterIds.length
        if (!yes && v.alive && v.id !== cand && this.minds.get(v.id)!.good && count >= threshold - 1 && this.rng.chance(this.cfg.good.herd)) yes = true
        if (yes) this.g = setBallot(this.g, v.id, true)
      }
      const nom = this.g.judgment!.nominations.at(-1)!
      this.g = closeNomination(this.g)
      this.log(`Jour ${day} : ${this.name(nominator)} nomme ${this.name(cand)} → ${nom.voterIds.length + nom.ghostVoterIds.length} voix (seuil ${this.g.judgment!.threshold})`)
    }
    this.g = closeJudgment(this.g)
    const after = this.g.judgment!
    if (after.leaderId && after.outcome === 'pending') {
      const x = this.player(after.leaderId)
      const kind = getRole(x.roleId)?.category === 'priest' ? 'priest' : x.faction === 'cultist' ? 'servant' : 'good'
      const before = new Set(this.alive().map((p) => p.id))
      this.g = applyExecution(this.g)
      if (this.g.judgment!.outcome === 'cancelled_by_hypnosis') {
        this.result.hypnosisSaved = true
        this.log(`Jour ${day} : ${x.name} survit à son exécution (hypnose)`)
        this.touch()
        return
      }
      this.result.executions.push(kind)
      this.executedOnDay.set(day, x.id)
      for (const id of before) if (!this.player(id).alive) this.pub.alive.delete(id)
      if (this.g.players.some((p) => p.deathCause === 'lien' && p.deathDay === day)) this.result.bondDeath = true
      // Justicier exécuté : il annonce ce qu'il a appris avant de mourir (rôle exact → camp de sa cible).
      const just = this.g.dayPowers.find((d) => d.roleId === 'justicier' && d.day === day)
      if (just) {
        this.result.justiceRevealed = true
        const jm = this.minds.get(just.playerId)!
        const r = getRole(this.g.players.find((q) => q.id === just.targetIds[0])?.roleId ?? null)
        const shown = just.mad && this.rng.chance(this.cfg.mjLie) ? 'investigator' : r?.category
        if (just.targetIds[0] && shown) {
          jm.known.push({ k: 'faction', by: jm.id, n: this.g.nightNumber, x: just.targetIds[0], cult: shown === 'servant' || shown === 'priest' })
          this.share(jm)
        }
      }
      this.log(`Jour ${day} : exécution de ${x.name} (${getRole(x.roleId)!.name}, ${kind})`)
      this.touch()
    } else {
      this.result.daysWithoutExecution++
      this.log(`Jour ${day} : pas d'exécution`)
    }
  }

  /* ---------------- boucle ---------------- */

  play(): void {
    this.setup()
    for (;;) {
      if (this.g.nightNumber > this.cfg.maxNights) return
      this.night()
      if (this.g.phase === 'GAME_OVER') break
      this.g = openDiscussion(this.g)
      this.talk()
      this.dayPowers()
      if ((this.g.phase as string) === 'GAME_OVER') break
      this.judgment()
      if (this.g.phase === 'GAME_OVER') break
      this.g = startNextNight(this.g)
      this.g.log = []
    }
    const win = this.g.win!
    this.result.winner = win.winner
    const priest = priestOf(this.g)!
    if (win.winner === 'investigator') {
      this.result.reason = priest.deathCause === 'execution' || priest.deathCause === 'lien' ? 'priest_executed' : priest.deathCause === 'exorcisme' ? 'priest_exorcised' : 'priest_redirected'
    } else this.result.reason = this.g.players.some((p) => p.alive && p.faction === 'investigator') ? 'two_left' : 'no_investigators'
    if (this.result.reason === 'priest_redirected') this.result.danforth = 'killed_priest'
    this.log(`Fin : ${win.reason}`)
  }
}

/** Joue une partie. Même graine + même configuration = même partie. */
export function runGame(cfg: SimConfig, seed: string): GameResult {
  let k = 0
  setIdGenerator(() => `i${k++}`)
  const sim = new Simulation(cfg, seed)
  try {
    sim.play()
  } catch (e) {
    sim.result.winner = 'invalid'
    sim.result.reason = 'invalid'
    sim.result.error = e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e)
  } finally {
    setIdGenerator(null)
  }
  sim.result.nights = sim.g?.nightNumber ?? 0
  return sim.result
}
