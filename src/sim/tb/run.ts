/**
 * Partie simulée de Trouble Brewing avec les **mêmes bots** que la simulation d'Arkham (`../run.ts`) :
 * mêmes réglages (`GoodParams`, `CultParams`), même raisonnement sur les mondes possibles, mêmes habitudes
 * d'annonce, de mensonge (un monde inventé raconté par tout le Mal), de nomination et de vote.
 *
 * Correspondances : Démon = Grand Prêtre, Sbires = Servants, Bien = Investigateurs (Étrangers compris).
 * Ajouts propres à Trouble Brewing, gardés aussi simples que possible :
 *  - le Bien ménage le Saint annoncé et, à 3 vivants, n'exécute pas si un Maire de confiance est vivant ;
 *  - un Villageois annoncé teste une Vierge annoncée (jours 1 à 3) ;
 *  - le Pourfendeur tire sur le Démon présumé quand le soupçon est assez net ;
 *  - l'Imp très soupçonné passe son rôle à un Sbire (s'il en reste un).
 * Comme dans la simulation d'Arkham, les morts ne parlent plus ; seul le Gardien des corbeaux livre son
 * information (sa capacité n'existe qu'à sa mort).
 */
import { CASUAL, SMART_CULT, type CultParams, type GoodParams } from '../run'
import { Rng } from '../rng'
import { DEFAULT_ST, TbGame, sampleTbComposition, type TbAgent, type TbEndCode, type TbNightRecord, type TbPlayer, type TbStoryteller } from './engine'
import { tbPosterior, type TbFact, type TbPosterior, type TbPublic } from './model'
import { TB_ROLE_IDS, isEvilRole, roleKind, roleName, type TbRoleId } from './roles'

export interface TbSimConfig {
  players: number
  composition?: TbRoleId[]
  forceRole?: TbRoleId
  exclude?: TbRoleId[]
  good: GoodParams
  cult: CultParams
  st: TbStoryteller
  /** Contrôle : pouvoirs du Bien désactivés (choix au hasard, informations ignorées, pas de tir). */
  controls?: { noGoodPowers?: boolean }
  maxNights: number
  trace: boolean
}

export const TB_DEFAULT: TbSimConfig = { players: 7, good: CASUAL, cult: SMART_CULT, st: DEFAULT_ST, maxNights: 12, trace: false }

export interface TbResult {
  seed: string
  winner: 'good' | 'evil' | 'unresolved' | 'invalid'
  reason: TbEndCode | 'unresolved' | 'invalid'
  error?: string
  nights: number
  players: number
  roles: TbRoleId[]
  executions: ('demon' | 'minion' | 'good')[]
  daysWithoutExecution: number
  virgin: 'untested' | 'triggered' | 'blank'
  slayer: 'unused' | 'hit' | 'miss'
  starpass: boolean
  swTakeover: boolean
  /** Réponses fausses données par le conteur (Ivrogne, poison). */
  falseInfos: number
  trace?: string[]
}

/** Valeur d'un rôle pour la ville (priorité de meurtre pour le Mal, de protection pour le Moine). */
const VALUE: Partial<Record<TbRoleId, number>> = {
  empath: 3, fortune_teller: 3, undertaker: 2.2, monk: 2.5, chef: 1.2, washerwoman: 1, librarian: 1, investigator: 1.2,
  ravenkeeper: 0.6, virgin: 1, slayer: 2, soldier: 0.2, mayor: 1.5, butler: 0.5, saint: 0.3, recluse: 0.4,
}
const INFO: TbRoleId[] = ['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortune_teller', 'undertaker', 'ravenkeeper']
const GOOD_ROLES = TB_ROLE_IDS.filter((r) => !isEvilRole(r) && r !== 'drunk')

function hash01(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/** Composition tirée (répartition officielle), avec rôle imposé ou exclus. */
export function sampleTb(players: number, rng: Rng, opts: { forceRole?: TbRoleId; exclude?: TbRoleId[] } = {}): TbRoleId[] {
  for (let i = 0; i < 3000; i++) {
    const roles = sampleTbComposition(players, rng)
    if (opts.forceRole && !roles.includes(opts.forceRole)) continue
    if (opts.exclude?.some((r) => roles.includes(r))) continue
    return roles
  }
  throw new Error('composition impossible')
}

interface Mind {
  id: string
  /** Rôle que le joueur croit avoir (Ivrogne compris) ; c'est ce qu'il annonce s'il est Bon. */
  role: TbRoleId
  good: boolean
  revealed: boolean
  known: TbFact[]
  sharedUpTo: number
  fabricatedUpTo: number
}

class TbSimulation implements TbAgent {
  g!: TbGame
  readonly rng: Rng
  readonly cfg: TbSimConfig
  pub!: TbPublic
  minds = new Map<string, Mind>()
  team = { members: new Set<string>(), fakeDemon: null as string | null, fakeMinions: [] as string[], knownRoles: new Map<string, TbRoleId>() }
  virginTested = new Set<string>()
  lastWords = new Set<string>()
  result: TbResult
  private cache = new Map<string, TbPosterior>()

  constructor(cfg: TbSimConfig, seed: string) {
    this.cfg = cfg
    this.rng = new Rng(seed)
    this.result = {
      seed, winner: 'unresolved', reason: 'unresolved', nights: 0, players: cfg.players, roles: [], executions: [], daysWithoutExecution: 0,
      virgin: 'untested', slayer: 'unused', starpass: false, swTakeover: false, falseInfos: 0, ...(cfg.trace ? { trace: [] } : {}),
    }
  }

  log(s: string): void { this.result.trace?.push(s) }
  touch(): void { this.cache.clear() }
  alive(): TbPlayer[] { return this.g.alive() }
  label(id: string): string { const p = this.g.player(id); return `${p.id}(${roleName(p.role)})` }

  /* ---------------- croyances ---------------- */

  belief(id: string | null): TbPosterior {
    const key = id ?? '__public__'
    const hit = this.cache.get(key)
    if (hit) return hit
    const m = id ? this.minds.get(id) : undefined
    const good = !!m && m.good
    const extra = good ? m!.known.slice(m!.sharedUpTo) : []
    const att = this.cfg.good.attention
    const pub = good && att < 1 ? { ...this.pub, facts: this.pub.facts.filter((f, i) => f.by === id || hash01(`${this.result.seed}:${id}:${i}`) < att) } : this.pub
    const post = tbPosterior(pub, extra, good ? m!.id : null, this.cfg.good.eps)
    this.cache.set(key, post)
    return post
  }

  /** Soupçon utile à la ville : le Démon compte plus que les Sbires (même formule qu'Arkham). */
  score(post: TbPosterior, x: string): number {
    const d = post.demon.get(x) ?? 0
    return d + 0.3 * ((post.evil.get(x) ?? 0) - d)
  }

  valueOf(x: string, forEvil: boolean): number {
    const role = (forEvil ? this.team.knownRoles.get(x) ?? this.pub.claims.get(x) : this.pub.claims.get(x)) as TbRoleId | undefined
    if (!role) return 1
    const p = this.g.player(x)
    if ((role === 'slayer' || role === 'virgin') && p.abilityUsed) return 0.6
    return VALUE[role] ?? 1
  }

  /* ---------------- mise en place ---------------- */

  setup(): void {
    const cfg = this.cfg
    const roles = cfg.composition ?? sampleTb(cfg.players, this.rng.fork('composition'), cfg)
    const seated = this.rng.fork('seats').shuffle(roles)
    this.g = new TbGame(seated, this.result.seed, cfg.st)
    this.pub = {
      ids: this.g.players.map((p) => p.id), alive: new Set(this.g.players.map((p) => p.id)), claims: new Map(), facts: [],
      nightKilled: new Set(), minions: seated.filter((r) => roleKind(r) === 'minion').length,
    }
    for (const p of this.g.players) this.minds.set(p.id, { id: p.id, role: p.believes, good: !p.evil, revealed: false, known: [], sharedUpTo: 0, fabricatedUpTo: 0 })
    this.result.roles = seated
    this.log(`Composition : ${this.g.players.map((p) => `${p.id}=${roleName(p.role)}${p.role === 'drunk' ? `(croit ${roleName(p.believes)})` : ''}`).join(', ')} · bluffs ${this.g.bluffs.map(roleName).join(', ')}`)
  }

  /* ---------------- nuit ---------------- */

  choose(_g: TbGame, p: TbPlayer, ability: TbRoleId, count: number, cands: string[]): string[] {
    const m = this.minds.get(p.id)!
    const rnd = () => this.rng.shuffle(cands).slice(0, count)
    if (!m.good) return this.evilChoice(p, ability, count, cands)
    if (this.cfg.controls?.noGoodPowers || this.rng.chance(this.cfg.good.noise)) return rnd()
    const post = this.belief(p.id)
    const others = cands.filter((x) => x !== p.id)
    if (others.length < count) return rnd()
    const evil = (x: string) => post.evil.get(x) ?? 0
    const bySusp = [...others].sort((a, b) => this.score(post, b) - this.score(post, a))
    const byTrust = [...others].sort((a, b) => evil(a) - evil(b) || this.valueOf(b, false) - this.valueOf(a, false))
    switch (ability) {
      case 'fortune_teller': {
        // Les deux Démons présumés parmi les vivants, en évitant de refaire la même paire.
        const pool = bySusp.filter((x) => this.pub.alive.has(x))
        if (pool.length < 2) return rnd()
        const done = new Set(m.known.filter((f) => f.k === 'ft').map((f) => (f.k === 'ft' ? [f.a, f.b].sort().join('|') : '')))
        const a = this.rng.chance(0.7) ? pool[0]! : this.rng.pick(pool.slice(0, 3))
        const b = pool.find((x) => x !== a && !done.has([a, x].sort().join('|'))) ?? pool.find((x) => x !== a)!
        return [a, b]
      }
      case 'monk': return [[...others].sort((a, b) => this.valueOf(b, false) * (1 - evil(b)) - this.valueOf(a, false) * (1 - evil(a)))[0]!]
      case 'butler': return [byTrust[0]!]
      case 'ravenkeeper': return [bySusp[0]!]
      default: return rnd()
    }
  }

  evilChoice(p: TbPlayer, ability: TbRoleId, count: number, cands: string[]): string[] {
    const smart = this.cfg.cult.smart && !this.rng.chance(this.cfg.cult.noise)
    const goods = cands.filter((x) => !this.team.members.has(x))
    if (!smart || !goods.length) {
      const pool = goods.length >= count ? goods : cands
      return this.rng.shuffle(pool).slice(0, count)
    }
    const pub = this.belief(null)
    if (ability === 'poisoner') {
      const threat = (x: string) => this.valueOf(x, true) * (1 - (pub.evil.get(x) ?? 0) * 0.5) * (INFO.includes((this.team.knownRoles.get(x) ?? this.pub.claims.get(x) ?? '') as TbRoleId) ? 1.3 : 1)
      return [[...goods].sort((a, b) => threat(b) - threat(a))[0]!]
    }
    if (ability === 'imp') {
      // Passation : l'Imp que la table tient pour le Démon se tue, un Sbire reprend le rôle.
      const heirs = this.alive().filter((x) => roleKind(x.role) === 'minion')
      if (heirs.length && (pub.demon.get(p.id) ?? 0) >= 0.5) return [p.id]
      const value = (x: string) => this.valueOf(x, true) * (1 - (pub.evil.get(x) ?? 0) * 0.6) * (0.85 + 0.3 * this.rng.next())
      const pool = goods.filter((x) => x !== this.team.fakeDemon || goods.length === 1)
      return [[...pool].sort((a, b) => value(b) - value(a))[0]!]
    }
    return this.rng.shuffle(cands).slice(0, count)
  }

  observe(recs: TbNightRecord[]): void {
    for (const rec of recs) {
      if (rec.falseOf) this.result.falseInfos++
      const m = this.minds.get(rec.playerId)!
      const info = rec.info
      if (!info) continue
      if (!m.good) {
        if (info.k === 'evil_team') {
          for (const id of [info.demon, ...info.minions]) { this.team.members.add(id); this.team.knownRoles.set(id, this.g.player(id).role) }
        } else if (info.k === 'grimoire') for (const p of this.g.players) this.team.knownRoles.set(p.id, p.role)
        continue
      }
      if (this.cfg.controls?.noGoodPowers) continue
      const by = m.id
      const n = rec.night
      if (this.cfg.trace) this.log(`  ${this.label(by)} [${roleName(rec.ability as TbRoleId)}] apprend ${JSON.stringify(info)}${rec.falseOf ? ' (FAUX)' : ''}`)
      switch (info.k) {
        case 'pair': if (info.role && info.a && info.b) m.known.push({ k: 'pair', by, n, minion: roleKind(info.role) === 'minion', role: info.role, a: info.a, b: info.b }); break
        case 'chef': m.known.push({ k: 'chef', by, n, v: info.v }); break
        case 'empath': m.known.push({ k: 'empath', by, n, around: info.around, v: info.v }); break
        case 'ft': m.known.push({ k: 'ft', by, n, a: info.a, b: info.b, yes: info.yes }); break
        case 'role': m.known.push({ k: 'role', by, n, x: info.x, evil: isEvilRole(info.role), demon: info.role === 'imp', drunk: info.role === 'drunk' }); break
      }
      if (rec.ability === 'ravenkeeper') this.lastWords.add(by)
    }
  }

  night(): void {
    const recs = this.g.runNight(this)
    this.observe(recs)
    for (const d of this.g.lastNightDeaths) { this.pub.alive.delete(d); this.pub.nightKilled.add(d) }
    this.log(`Nuit ${this.g.night} : ${this.g.lastNightDeaths.length ? `mort de ${this.g.lastNightDeaths.map((d) => this.label(d)).join(', ')}` : 'personne'}`)
    this.touch()
  }

  /* ---------------- jour : annonces ---------------- */

  talk(): void {
    const day = this.g.day
    for (const p of this.rng.shuffle(this.alive())) {
      const m = this.minds.get(p.id)!
      if (!m.good) continue
      if (!m.revealed && (day >= 3 || this.rng.chance(this.cfg.good.openness))) this.reveal(m)
      if (m.revealed) this.share(m)
    }
    for (const id of this.lastWords) this.reveal(this.minds.get(id)!)
    this.lastWords.clear()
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

  reveal(m: Mind): void {
    m.revealed = true
    this.pub.claims.set(m.id, m.role)
    this.share(m)
  }

  share(m: Mind): void {
    for (const f of m.known.slice(m.sharedUpTo)) this.pub.facts.push(f)
    m.sharedUpTo = m.known.length
    this.touch()
  }

  pickBluff(id: string): TbRoleId {
    const used = new Set(this.pub.claims.values())
    const bluffs = this.g.bluffs.filter((b) => !used.has(b))
    const any = GOOD_ROLES.filter((r) => !used.has(r))
    if (!this.cfg.cult.smart) return this.rng.chance(0.4) || !bluffs.length ? this.rng.pick(any.length ? any : GOOD_ROLES) : bluffs[0]!
    // La Vierge se teste aussitôt : un bluff que le Mal évite.
    const safe = bluffs.filter((b) => b !== 'virgin')
    const info = safe.filter((b) => INFO.includes(b))
    const isDemon = this.g.player(id).role === 'imp'
    const choice = isDemon ? (info[0] ?? safe[0]) : (safe.find((b) => !info.includes(b)) ?? safe[0])
    return choice ?? this.rng.pick(any.filter((r) => r !== 'virgin'))
  }

  chooseFakeWorld(): void {
    const goods = this.alive().filter((p) => !this.team.members.has(p.id)).map((p) => p.id)
    const fd = this.team.fakeDemon
    if (!fd || !this.g.player(fd).alive) this.team.fakeDemon = goods.length ? this.rng.pick(goods) : null
    const keep = this.team.fakeMinions.filter((x) => this.g.player(x).alive && x !== this.team.fakeDemon)
    const pool = this.rng.shuffle(goods.filter((x) => x !== this.team.fakeDemon && !keep.includes(x)))
    this.team.fakeMinions = [...keep, ...pool].slice(0, this.pub.minions)
  }

  /** Un menteur invente, pour chaque nuit passée, ce que son rôle annoncé aurait appris dans le monde inventé. */
  fabricate(m: Mind): void {
    const role = this.pub.claims.get(m.id) as TbRoleId
    const F = this.team.fakeDemon
    const S = this.team.fakeMinions
    const appE = (x: string) => x === F || S.includes(x)
    const others = this.alive().filter((p) => p.id !== m.id).map((p) => p.id)
    if (!others.length) return
    const smart = this.cfg.cult.smart
    const allies = [...this.team.members].filter((x) => x !== m.id && this.g.player(x).alive)
    for (let n = m.fabricatedUpTo + 1; n <= this.g.night; n++) {
      const by = m.id
      const push = (f: TbFact) => this.pub.facts.push(f)
      const frame = !!F && F !== m.id && this.g.player(F).alive && (smart ? this.rng.chance(0.6) : this.rng.chance(0.3))
      const other = (not: string) => this.rng.pick(others.filter((x) => x !== not).length ? others.filter((x) => x !== not) : others)
      switch (role) {
        case 'washerwoman': case 'librarian':
          if (n === 1) {
            // Couvrir un allié : « l'un des deux est Bon ».
            const a = allies.length && this.rng.chance(0.5) ? this.rng.pick(allies) : this.rng.pick(others)
            const claimed = this.pub.claims.get(a)
            const shown = claimed && roleKind(claimed as TbRoleId) === (role === 'washerwoman' ? 'townsfolk' : 'outsider') ? claimed : this.rng.pick(GOOD_ROLES.filter((r) => roleKind(r) === (role === 'washerwoman' ? 'townsfolk' : 'outsider')))
            push({ k: 'pair', by, n, minion: false, role: shown, a, b: other(a) })
          }
          break
        case 'investigator':
          if (n === 1) {
            const a = frame && S[0] ? S[0] : this.rng.pick(others)
            push({ k: 'pair', by, n, minion: true, role: this.rng.pick(['poisoner', 'spy', 'scarlet_woman', 'baron']), a, b: other(a) })
          }
          break
        case 'chef':
          if (n === 1) {
            const ids = this.pub.ids
            push({ k: 'chef', by, n, v: smart ? ids.filter((x, i) => appE(x) && appE(ids[(i + 1) % ids.length]!)).length : this.rng.int(2) })
          }
          break
        case 'empath': {
          const around = this.g.aliveNeighbours(m.id)
          push({ k: 'empath', by, n, around, v: smart ? around.filter(appE).length : this.rng.int(around.length + 1) })
          break
        }
        case 'fortune_teller': {
          const a = frame ? F! : this.rng.pick(others)
          const b = other(a)
          push({ k: 'ft', by, n, a, b, yes: smart ? a === F || b === F : this.rng.chance(0.3) })
          break
        }
        case 'undertaker': {
          const x = n >= 2 ? this.g.executedOnDay.get(n - 1) : undefined
          if (x) push({ k: 'role', by, n, x, evil: this.team.members.has(x) ? false : appE(x), demon: !this.team.members.has(x) && x === F })
          break
        }
      }
    }
    m.fabricatedUpTo = this.g.night
  }

  /* ---------------- jour : Pourfendeur ---------------- */

  dayPowers(): void {
    if (this.cfg.controls?.noGoodPowers) return
    for (const p of this.alive()) {
      const m = this.minds.get(p.id)!
      if (!m.good || m.role !== 'slayer' || this.g.shots.has(p.id) || this.g.winner) continue
      const post = this.belief(p.id)
      const cands = this.alive().filter((x) => x.id !== p.id).map((x) => x.id)
      const best = [...cands].sort((a, b) => (post.demon.get(b) ?? 0) - (post.demon.get(a) ?? 0))[0]
      if (!best) continue
      const pd = post.demon.get(best) ?? 0
      const L = this.alive().length
      // Le tir ne coûte rien et l'Imp vise vite un Pourfendeur annoncé : tirer tôt sur le meilleur suspect.
      if (!(pd >= 0.3 || L <= 5 || (this.g.day >= 2 && pd >= 0.2))) continue
      const died = this.g.slay(p.id, best)
      if (p.role === 'slayer') this.result.slayer = died ? 'hit' : 'miss'
      this.reveal(m)
      this.pub.facts.push({ k: 'slay', by: p.id, n: this.g.night, x: best, died })
      if (died) this.pub.alive.delete(best)
      this.log(`Jour ${this.g.day} : ${this.label(p.id)} tire sur ${this.label(best)} → ${died ? 'mort' : 'rien'}`)
      this.touch()
    }
  }

  /* ---------------- jour : jugement ---------------- */

  /** Le Bien protège un Maire de confiance à 3 vivants (pas d'exécution, victoire du Maire). */
  trustsMayor(id: string, post: TbPosterior): boolean {
    if (this.alive().length !== 3) return false
    return this.alive().some((p) => this.pub.claims.get(p.id) === 'mayor' && (p.id === id || (post.evil.get(p.id) ?? 0) < 0.5))
  }

  goodScore(post: TbPosterior, x: string): number {
    const s = this.score(post, x)
    return this.pub.claims.get(x) === 'saint' ? s * 0.2 : s
  }

  wantsNominee(id: string, pool: string[]): string | null {
    const m = this.minds.get(id)!
    const L = this.alive().length
    if (!m.good) {
      const goods = pool.filter((x) => !this.team.members.has(x) && this.pub.claims.get(x) !== 'virgin')
      if (!goods.length) return null
      if (!this.cfg.cult.smart) return this.rng.chance(0.3) ? this.rng.pick(goods) : null
      const saint = goods.find((x) => this.team.knownRoles.get(x) === 'saint' || this.pub.claims.get(x) === 'saint')
      if (saint && this.rng.chance(0.5)) return saint
      const pub = this.belief(null)
      if (L <= 4) return [...goods].sort((a, b) => this.score(pub, b) - this.score(pub, a))[0]!
      if (!this.rng.chance(0.5)) return null
      const F = this.team.fakeDemon
      return F && goods.includes(F) ? F : [...goods].sort((a, b) => this.score(pub, b) - this.score(pub, a))[0]!
    }
    if (!pool.length) return null
    if (this.rng.chance(this.cfg.good.noise * 0.5)) return this.rng.chance(0.5) ? this.rng.pick(pool) : null
    const post = this.belief(id)
    const best = [...pool].sort((a, b) => this.goodScore(post, b) - this.goodScore(post, a))[0]
    if (!best) return null
    if (this.trustsMayor(id, post) && (post.demon.get(best) ?? 0) < 0.7) return null
    if (L === 3) return best
    if (L === 4) return (post.demon.get(best) ?? 0) >= 0.45 ? best : null
    return this.goodScore(post, best) >= this.cfg.good.minScore ? best : null
  }

  wantsVote(id: string, cand: string, dead: boolean): boolean {
    if (id === cand) return false
    const m = this.minds.get(id)!
    const L = this.alive().length
    if (!m.good) {
      if (this.team.members.has(cand)) return false
      if (this.team.knownRoles.get(cand) === 'saint') return true
      if (dead) return L <= 4
      return L <= 4 || this.rng.chance(this.cfg.cult.smart ? (this.cfg.cult.voteRate ?? 0.85) : 0.5)
    }
    const post = this.belief(id)
    const others = this.alive().filter((p) => p.id !== id).map((p) => p.id)
    const top = Math.max(...others.map((x) => this.goodScore(post, x)))
    const mine = this.goodScore(post, cand)
    let yes: boolean
    // Exécuter un vrai Saint fait perdre : seulement sur une quasi-certitude.
    if (this.pub.claims.get(cand) === 'saint') yes = (post.demon.get(cand) ?? 0) >= 0.6
    else if (this.trustsMayor(id, post)) yes = (post.demon.get(cand) ?? 0) >= 0.7
    else if (L === 3) yes = mine >= top - 1e-9
    else if (L === 4) yes = (post.demon.get(cand) ?? 0) >= 0.45
    else yes = mine >= this.cfg.good.minScore && mine >= 0.8 * top
    if (dead) yes = yes && (L <= 4 || mine >= 0.6)
    if (this.pub.claims.get(cand) === 'saint') return yes // pas d'erreur ni d'effet de groupe sur un Saint annoncé
    if (this.rng.chance(this.cfg.good.noise * 0.25)) yes = !yes
    return yes
  }

  /** Une nomination complète : Vierge, défense du nommé, votes. Renvoie false si la journée s'arrête. */
  nomination(nominator: string, cand: string): boolean {
    const claimsVirgin = this.pub.claims.get(cand) === 'virgin' && !this.virginTested.has(cand)
    const nominatorTownsfolk = roleKind((this.pub.claims.get(nominator) ?? 'drunk') as TbRoleId) === 'townsfolk'
    const firstOfVirgin = this.g.player(cand).role === 'virgin' && !this.g.player(cand).abilityUsed
    const triggered = this.g.nominate(nominator, cand)
    if (claimsVirgin) this.virginTested.add(cand)
    if (firstOfVirgin) this.result.virgin = triggered ? 'triggered' : this.result.virgin === 'triggered' ? 'triggered' : 'blank'
    if (claimsVirgin && nominatorTownsfolk) { this.pub.facts.push({ k: 'virgin', by: cand, n: this.g.night, nominator, triggered }); this.touch() }
    if (triggered) {
      this.pub.alive.delete(nominator)
      this.log(`Jour ${this.g.day} : ${this.label(nominator)} nomme la Vierge ${this.label(cand)} et meurt`)
      this.touch()
      return false
    }
    const cm = this.minds.get(cand)!
    if (cm.good && !cm.revealed) this.reveal(cm)
    else if (!cm.good && !this.pub.claims.has(cand)) { this.pub.claims.set(cand, this.pickBluff(cand)); this.fabricate(cm); this.touch() }
    const threshold = this.g.threshold()
    const yes: string[] = []
    for (const v of this.g.players) {
      if (!v.alive && !v.ghostVote) continue
      let y = this.wantsVote(v.id, cand, !v.alive)
      if (!y && v.alive && v.id !== cand && this.minds.get(v.id)!.good && this.pub.claims.get(cand) !== 'saint' && yes.length >= threshold - 1 && this.rng.chance(this.cfg.good.herd)) y = true
      if (y) yes.push(v.id)
    }
    const n = this.g.vote(cand, yes)
    this.log(`Jour ${this.g.day} : ${this.label(nominator)} nomme ${this.label(cand)} → ${n} voix (seuil ${threshold})`)
    return true
  }

  judgment(): void {
    const g = this.g
    if (this.cfg.trace) {
      const post = this.belief(null)
      this.log(`Jour ${g.day} · annonces : ${[...this.pub.claims].map(([x, r]) => `${x}=${roleName(r as TbRoleId)}`).join(', ')}`)
      this.log(`  soupçon public (Démon/Mal) : ${this.alive().map((p) => `${p.id} ${Math.round(100 * (post.demon.get(p.id) ?? 0))}/${Math.round(100 * (post.evil.get(p.id) ?? 0))}`).join(', ')}`)
    }
    let open = true
    // Test de la Vierge : un Villageois annoncé (Bon) nomme une Vierge annoncée, les trois premiers jours.
    const virgin = this.alive().find((p) => this.pub.claims.get(p.id) === 'virgin' && !this.virginTested.has(p.id))
    if (virgin && g.day <= 3 && !this.cfg.controls?.noGoodPowers) {
      const testers = this.alive().filter((p) => p.id !== virgin.id && this.minds.get(p.id)!.good && this.minds.get(p.id)!.revealed
        && roleKind(this.minds.get(p.id)!.role) === 'townsfolk' && g.canNominate(p.id, virgin.id))
      // Le testeur : le Villageois annoncé qui a le moins de valeur pour la ville (on ne sacrifie pas l'Empathe).
      const tester = [...testers].sort((a, b) => this.valueOf(a.id, false) - this.valueOf(b.id, false))[0]
      if (tester && this.rng.chance(0.6)) open = this.nomination(tester.id, virgin.id)
    }
    if (open) {
      for (const nominator of this.rng.shuffle(this.alive().map((p) => p.id))) {
        if (g.dayOver || g.winner || !g.player(nominator).alive) break
        const pool = this.alive().map((p) => p.id).filter((x) => x !== nominator && g.canNominate(nominator, x))
        const cand = this.wantsNominee(nominator, pool)
        if (!cand) continue
        if (!this.nomination(nominator, cand)) break
      }
    }
    const before = new Set(this.alive().map((p) => p.id))
    const executed = g.endDay()
    for (const id of before) if (!g.player(id).alive) this.pub.alive.delete(id)
    const victim = executed ?? g.executedOnDay.get(g.day)
    if (victim) {
      const p = g.player(victim)
      this.result.executions.push(p.role === 'imp' ? 'demon' : p.evil ? 'minion' : 'good')
      this.log(`Jour ${g.day} : exécution de ${this.label(victim)}`)
    } else {
      this.result.daysWithoutExecution++
      this.log(`Jour ${g.day} : pas d'exécution`)
    }
    this.touch()
  }

  /* ---------------- boucle ---------------- */

  play(): void {
    this.setup()
    for (;;) {
      if (this.g.night >= this.cfg.maxNights) return
      this.night()
      if (this.g.winner) break
      this.g.startDay()
      this.talk()
      this.dayPowers()
      if (this.g.winner) break
      this.judgment()
      if (this.g.winner) break
    }
    this.result.winner = this.g.winner!
    this.result.reason = this.g.code ?? 'unresolved'
    this.log(`Fin : ${this.g.reason}`)
  }
}

/** Joue une partie de Trouble Brewing. Même graine + même configuration = même partie. */
export function runTbGame(cfg: TbSimConfig, seed: string): TbResult {
  const sim = new TbSimulation(cfg, seed)
  try {
    sim.play()
  } catch (e) {
    sim.result.winner = 'invalid'
    sim.result.reason = 'invalid'
    sim.result.error = e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e)
  }
  if (sim.g) {
    sim.result.nights = sim.g.night
    sim.result.starpass = sim.g.starpasses > 0
    sim.result.swTakeover = sim.g.swTakeovers > 0
  }
  return sim.result
}

