/**
 * Moteur de Trouble Brewing pour le simulateur (étalon interne, voir roles.ts).
 *
 * Même découpage que la simulation d'Arkham : le moteur applique les règles et joue le MJ (le conteur) ;
 * les choix des joueurs viennent d'un `TbAgent`. Tout l'aléa vient d'une graine : même graine, même partie.
 *
 * Décisions du conteur (paramètres `TbStoryteller`) :
 *  - Ivrogne ou empoisonné : réponse fausse avec la probabilité `mjLie` (comme le MJ d'Arkham face à la Folie) ;
 *  - Reclus : apparaît Mauvais (Sbire ou Démon) avec la probabilité `recluseEvil`, à chaque vérification ;
 *  - Espion : apparaît Bon (Villageois ou Étranger) avec la probabilité `spyGood`, à chaque vérification ;
 *  - Maire attaqué la nuit : la mort est détournée avec la probabilité `mayorBounce` ;
 *  - Imp qui se tue : la Femme écarlate devient l'Imp si elle est vivante, sinon un Sbire vivant au hasard.
 */
import { Rng } from '../rng'
import {
  TB_DISTRIBUTION, TB_NIGHT1, TB_NIGHTS, TB_ROLE_IDS, isEvilRole, roleKind, roleName, rolesOfKind,
  type TbKind, type TbRoleId, type TbStep,
} from './roles'

export interface TbStoryteller {
  mjLie: number
  recluseEvil: number
  spyGood: number
  mayorBounce: number
}

export const DEFAULT_ST: TbStoryteller = { mjLie: 0.75, recluseEvil: 0.5, spyGood: 0.5, mayorBounce: 0.5 }

export type TbEndCode = 'demon_executed' | 'demon_slain' | 'starpass_failed' | 'mayor' | 'saint' | 'two_left'

export type TbDeathCause = 'demon' | 'starpass' | 'execution' | 'virgin' | 'slayer'

export interface TbPlayer {
  id: string
  seat: number
  /** Vrai rôle (il change si un Sbire devient l'Imp). */
  role: TbRoleId
  /** Rôle de départ. */
  startRole: TbRoleId
  /** Ce que le joueur croit être (l'Ivrogne croit être un Villageois absent). */
  believes: TbRoleId
  evil: boolean
  alive: boolean
  /** Un mort garde un vote, utilisable une fois. */
  ghostVote: boolean
  /** Pourfendeur, Vierge : capacité consommée. */
  abilityUsed: boolean
  death: { cause: TbDeathCause; night: number | null; day: number | null } | null
}

export type TbInfo =
  /** Lavandière, Bibliothécaire, Enquêteur : « a ou b est `role` » ; `role` null : aucun Étranger en jeu. */
  | { k: 'pair'; role: TbRoleId | null; a: string | null; b: string | null }
  | { k: 'chef'; v: number }
  | { k: 'empath'; around: string[]; v: number }
  | { k: 'ft'; a: string; b: string; yes: boolean }
  /** Croque-mort, Gardien des corbeaux : rôle (apparent) d'un joueur. */
  | { k: 'role'; x: string; role: TbRoleId }
  /** Présentations du Mal : le Démon, les Sbires, et pour le Démon les 3 bluffs. */
  | { k: 'evil_team'; demon: string; minions: string[]; bluffs?: TbRoleId[] }
  /** Espion : tout le grimoire. */
  | { k: 'grimoire' }

export interface TbNightRecord {
  night: number
  playerId: string
  /** Capacité utilisée (le rôle que le joueur croit avoir). */
  ability: TbStep
  targets: string[]
  info: TbInfo | null
  /** Vérité du grimoire si la réponse donnée est fausse (Ivrogne, empoisonné). */
  falseOf: TbInfo | null
}

/** Choix des joueurs. `candidates` : choix légaux ; renvoyer `count` identifiants. */
export interface TbAgent {
  choose(g: TbGame, player: TbPlayer, ability: TbRoleId, count: number, candidates: string[]): string[]
}

export interface TbSetupOptions {
  /** Rôle que croit avoir l'Ivrogne (Villageois absent). */
  drunkAs?: TbRoleId
  /** Bon joueur qui apparaît Démon à la Voyante. */
  redHerring?: string
  bluffs?: TbRoleId[]
}

/** Composition tirée selon la répartition officielle (Baron : +2 Étrangers). */
export function sampleTbComposition(players: number, rng: Rng): TbRoleId[] {
  const dist = TB_DISTRIBUTION[players]
  if (!dist) throw new Error(`Trouble Brewing : ${players} joueurs non pris en charge`)
  let [tf, out] = dist
  const minions = rng.shuffle(rolesOfKind('minion')).slice(0, dist[2])
  if (minions.includes('baron')) { tf -= 2; out += 2 }
  return [...rng.shuffle(rolesOfKind('townsfolk')).slice(0, tf), ...rng.shuffle(rolesOfKind('outsider')).slice(0, out), ...minions, 'imp']
}

export class TbGame {
  readonly players: TbPlayer[]
  readonly st: TbStoryteller
  private readonly rng: Rng
  bluffs: TbRoleId[]
  redHerring: string | null
  night = 0
  day = 0
  phase: 'setup' | 'night' | 'day' | 'over' = 'setup'
  winner: 'good' | 'evil' | null = null
  reason = ''
  /** Cause de fin, pour les statistiques. */
  code: TbEndCode | null = null
  starpasses = 0
  swTakeovers = 0
  poison: { id: string; night: number } | null = null
  monk: { id: string; night: number } | null = null
  /** Maître choisi par le Majordome (la nuit `night`, valable le jour du même numéro). */
  master: { butler: string; master: string; night: number } | null = null
  records: TbNightRecord[] = []
  log: string[] = []
  /** Jour en cours. */
  nominators = new Set<string>()
  nominees = new Set<string>()
  best: { id: string | null; votes: number; tie: boolean } = { id: null, votes: 0, tie: false }
  dayOver = false
  executedOnDay = new Map<number, string>()
  /** Joueurs qui ont déjà tenté un tir de Pourfendeur (vrai ou bluff). */
  shots = new Set<string>()
  /** Morts de la dernière nuit. */
  lastNightDeaths: string[] = []

  constructor(seated: TbRoleId[], seed: string, st: TbStoryteller = DEFAULT_ST, opts: TbSetupOptions = {}) {
    this.st = st
    this.rng = new Rng(`${seed}/conteur`)
    const setup = new Rng(`${seed}/mise-en-place`)
    const absentTownsfolk = rolesOfKind('townsfolk').filter((r) => !seated.includes(r))
    const drunkAs = opts.drunkAs ?? (seated.includes('drunk') ? setup.pick(absentTownsfolk) : null)
    this.players = seated.map((role, i) => ({
      id: `J${i + 1}`, seat: i, role, startRole: role, believes: role === 'drunk' ? drunkAs! : role, evil: isEvilRole(role),
      alive: true, ghostVote: true, abilityUsed: false, death: null,
    }))
    const goods = this.players.filter((p) => !p.evil)
    this.redHerring = opts.redHerring ?? (seated.includes('fortune_teller') ? setup.pick(goods).id : null)
    // Bluffs du Démon : des Villageois absents de préférence (et pas le faux rôle de l'Ivrogne), puis des Étrangers.
    const pool = [...setup.shuffle(absentTownsfolk.filter((r) => r !== drunkAs)), ...setup.shuffle(rolesOfKind('outsider').filter((r) => !seated.includes(r)))]
    this.bluffs = opts.bluffs ?? pool.slice(0, 3)
  }

  /* ---------------- consultation ---------------- */

  player(id: string): TbPlayer {
    const p = this.players.find((x) => x.id === id)
    if (!p) throw new Error(`joueur inconnu : ${id}`)
    return p
  }
  alive(): TbPlayer[] {
    return this.players.filter((p) => p.alive)
  }
  demon(): TbPlayer | undefined {
    return this.players.find((p) => p.role === 'imp' && p.alive)
  }
  /** Ivre ou empoisonné : la capacité ne fonctionne pas et l'information peut être fausse. */
  impaired(p: TbPlayer): boolean {
    return p.role === 'drunk' || (this.poison?.id === p.id && this.poison.night === this.night)
  }
  /** Capacité réelle et active : le joueur a vraiment ce rôle et n'est ni ivre ni empoisonné. */
  sober(p: TbPlayer, role: TbRoleId): boolean {
    return p.role === role && !this.impaired(p)
  }
  /** Les deux voisins vivants les plus proches (sans soi). */
  aliveNeighbours(id: string): string[] {
    const n = this.players.length
    const seat = this.player(id).seat
    const out: string[] = []
    for (const dir of [-1, 1]) {
      for (let k = 1; k < n; k++) {
        const p = this.players[(seat + dir * k + n * k) % n]!
        if (p.id === id) break
        if (p.alive) { if (!out.includes(p.id)) out.push(p.id); break }
      }
    }
    return out
  }
  threshold(): number {
    return Math.ceil(this.alive().length / 2)
  }

  /* ---------------- apparences (décisions du conteur) ---------------- */

  private regEvil(p: TbPlayer): boolean {
    if (p.role === 'recluse') return this.rng.chance(this.st.recluseEvil)
    if (p.role === 'spy') return !this.rng.chance(this.st.spyGood)
    return p.evil
  }
  private regDemon(p: TbPlayer): boolean {
    if (p.role === 'imp') return true
    if (p.role === 'recluse') return this.rng.chance(this.st.recluseEvil)
    return false
  }
  /** Rôle montré au Croque-mort ou au Gardien des corbeaux. */
  private regRole(p: TbPlayer): TbRoleId {
    if (p.role === 'recluse' && this.rng.chance(this.st.recluseEvil)) return this.rng.pick([...rolesOfKind('minion'), 'imp'])
    if (p.role === 'spy' && this.rng.chance(this.st.spyGood)) return this.rng.pick([...rolesOfKind('townsfolk'), ...rolesOfKind('outsider')])
    return p.role
  }
  /** Le joueur apparaît-il comme un Villageois (Vierge) ? */
  private regTownsfolk(p: TbPlayer): boolean {
    if (p.role === 'spy') return this.rng.chance(this.st.spyGood)
    return roleKind(p.role) === 'townsfolk'
  }

  /* ---------------- nuit ---------------- */

  /** Joue une nuit entière. Renvoie les réveils de la nuit, dans l'ordre. */
  runNight(agent: TbAgent): TbNightRecord[] {
    if (this.winner) return []
    this.night++
    this.phase = 'night'
    const start = this.records.length
    const killed: string[] = []
    for (const step of this.night === 1 ? TB_NIGHT1 : TB_NIGHTS) {
      if (this.winner) break
      this.step(step, agent, killed)
    }
    this.lastNightDeaths = killed
    this.log.push(`Nuit ${this.night} : ${killed.length ? killed.join(', ') + ' mort' : 'personne ne meurt'}`)
    this.checkTwoLeft()
    if (!this.winner) this.phase = 'day'
    return this.records.slice(start)
  }

  private actors(role: TbRoleId): TbPlayer[] {
    return this.players.filter((p) => p.alive && p.believes === role)
  }

  private record(p: TbPlayer, ability: TbStep, targets: string[], truth: TbInfo | null, lie: () => TbInfo | null = () => null): TbNightRecord {
    let info = truth
    let falseOf: TbInfo | null = null
    if (truth && ability !== 'minion_info' && ability !== 'demon_info' && this.impaired(p) && this.rng.chance(this.st.mjLie)) {
      const l = lie()
      if (l) { info = l; falseOf = truth }
    }
    const rec: TbNightRecord = { night: this.night, playerId: p.id, ability, targets, info, falseOf }
    this.records.push(rec)
    return rec
  }

  private choose(agent: TbAgent, p: TbPlayer, ability: TbRoleId, count: number, candidates: string[]): string[] {
    if (candidates.length < count) return []
    const picked = agent.choose(this, p, ability, count, candidates)
    if (picked.length !== count || picked.some((x) => !candidates.includes(x)) || new Set(picked).size !== count) {
      throw new Error(`${p.id} (${roleName(ability)}) : choix illégal ${picked.join(',')}`)
    }
    return picked
  }

  private step(step: TbStep, agent: TbAgent, killed: string[]): void {
    const all = this.players.map((p) => p.id)
    const living = this.alive().map((p) => p.id)
    const demon = this.players.find((p) => p.role === 'imp')!
    const minions = this.players.filter((p) => roleKind(p.role) === 'minion').map((p) => p.id)
    switch (step) {
      case 'minion_info':
        for (const id of minions) this.record(this.player(id), step, [], { k: 'evil_team', demon: demon.id, minions })
        return
      case 'demon_info':
        this.record(demon, step, [], { k: 'evil_team', demon: demon.id, minions, bluffs: [...this.bluffs] })
        return
      case 'poisoner':
        for (const p of this.actors(step)) {
          const [t] = this.choose(agent, p, step, 1, living)
          if (t) this.poison = { id: t, night: this.night }
          this.record(p, step, t ? [t] : [], null)
        }
        return
      case 'spy':
        for (const p of this.actors(step)) this.record(p, step, [], { k: 'grimoire' })
        return
      case 'washerwoman': case 'librarian': case 'investigator':
        for (const p of this.actors(step)) this.pairInfo(p, step)
        return
      case 'chef':
        for (const p of this.actors(step)) {
          const evil = this.players.map((x) => this.regEvil(x))
          const n = evil.length
          const v = evil.filter((e, i) => e && evil[(i + 1) % n]).length
          this.record(p, step, [], { k: 'chef', v }, () => ({ k: 'chef', v: v === 0 ? 1 : this.rng.chance(0.5) ? v - 1 : v + 1 }))
        }
        return
      case 'empath':
        for (const p of this.actors(step)) {
          const around = this.aliveNeighbours(p.id)
          const v = around.filter((x) => this.regEvil(this.player(x))).length
          const others = Array.from({ length: around.length + 1 }, (_, i) => i).filter((i) => i !== v)
          this.record(p, step, [], { k: 'empath', around, v }, () => (others.length ? { k: 'empath', around, v: this.rng.pick(others) } : null))
        }
        return
      case 'fortune_teller':
        for (const p of this.actors(step)) {
          const [a, b] = this.choose(agent, p, step, 2, all)
          if (!a || !b) continue
          const yes = [a, b].some((x) => x === this.redHerring || this.regDemon(this.player(x)))
          this.record(p, step, [a, b], { k: 'ft', a, b, yes }, () => ({ k: 'ft', a, b, yes: !yes }))
        }
        return
      case 'butler':
        for (const p of this.actors(step)) {
          const [t] = this.choose(agent, p, step, 1, living.filter((x) => x !== p.id))
          if (t) this.master = { butler: p.id, master: t, night: this.night }
          this.record(p, step, t ? [t] : [], null)
        }
        return
      case 'monk':
        for (const p of this.actors(step)) {
          const [t] = this.choose(agent, p, step, 1, living.filter((x) => x !== p.id))
          // La protection est jugée maintenant : un Moine ivre ou empoisonné ne protège personne.
          if (t && this.sober(p, 'monk')) this.monk = { id: t, night: this.night }
          this.record(p, step, t ? [t] : [], null)
        }
        return
      case 'imp':
        for (const p of this.actors(step)) {
          const [t] = this.choose(agent, p, step, 1, living)
          this.record(p, step, t ? [t] : [], null)
          if (t) this.demonKill(p, t, killed)
        }
        return
      case 'ravenkeeper':
        // Se réveille seulement s'il vient de mourir cette nuit (vrai ou faux Gardien des corbeaux).
        for (const p of this.players.filter((x) => x.believes === 'ravenkeeper' && killed.includes(x.id))) {
          const [t] = this.choose(agent, p, step, 1, all)
          if (!t) continue
          const role = this.regRole(this.player(t))
          this.record(p, step, [t], { k: 'role', x: t, role }, () => ({ k: 'role', x: t, role: this.rng.pick(TB_ROLE_IDS.filter((r) => r !== role)) }))
        }
        return
      case 'undertaker': {
        const executed = this.executedOnDay.get(this.night - 1)
        if (!executed) return
        for (const p of this.actors(step)) {
          const role = this.regRole(this.player(executed))
          this.record(p, step, [], { k: 'role', x: executed, role }, () => ({ k: 'role', x: executed, role: this.rng.pick(TB_ROLE_IDS.filter((r) => r !== role)) }))
        }
        return
      }
      default:
        return
    }
  }

  /** Lavandière (Villageois), Bibliothécaire (Étranger), Enquêteur (Sbire). */
  private pairInfo(p: TbPlayer, ability: 'washerwoman' | 'librarian' | 'investigator'): void {
    const kind: TbKind = ability === 'washerwoman' ? 'townsfolk' : ability === 'librarian' ? 'outsider' : 'minion'
    const others = this.players.filter((x) => x.id !== p.id)
    // Porteurs possibles, apparences comprises (Espion : Villageois ou Étranger ; Reclus : Sbire).
    const holders: { id: string; role: TbRoleId }[] = []
    for (const x of others) {
      if (roleKind(x.role) === kind && !(x.role === 'spy' && kind === 'minion' && this.rng.chance(this.st.spyGood))) holders.push({ id: x.id, role: x.role })
      else if (x.role === 'spy' && kind !== 'minion' && this.rng.chance(this.st.spyGood)) holders.push({ id: x.id, role: this.rng.pick(rolesOfKind(kind)) })
      else if (x.role === 'recluse' && kind === 'minion' && this.rng.chance(this.st.recluseEvil)) holders.push({ id: x.id, role: this.rng.pick(rolesOfKind('minion')) })
    }
    const pairWith = (h: { id: string; role: TbRoleId }): TbInfo => {
      const decoy = this.rng.pick(others.filter((x) => x.id !== h.id)).id
      const [a, b] = this.rng.chance(0.5) ? [h.id, decoy] : [decoy, h.id]
      return { k: 'pair', role: h.role, a, b }
    }
    const truth: TbInfo = holders.length ? pairWith(this.rng.pick(holders)) : { k: 'pair', role: null, a: null, b: null }
    const lie = (): TbInfo | null => {
      if (kind === 'outsider' && holders.length && this.rng.chance(0.3)) return { k: 'pair', role: null, a: null, b: null }
      // Un rôle du bon type, montré sur deux joueurs qui ne l'ont pas.
      for (let i = 0; i < 20; i++) {
        const role = this.rng.pick(rolesOfKind(kind))
        const [a, b] = this.rng.shuffle(others.filter((x) => x.role !== role)).slice(0, 2)
        if (a && b) return { k: 'pair', role, a: a.id, b: b.id }
      }
      return null
    }
    this.record(p, ability, [], truth, lie)
  }

  private demonKill(imp: TbPlayer, targetId: string, killed: string[]): void {
    if (this.impaired(imp)) return
    if (targetId === imp.id) {
      // L'Imp se tue : un Sbire vivant devient l'Imp (la Femme écarlate d'abord).
      this.kill(imp, 'demon', killed)
      const minions = this.alive().filter((p) => roleKind(p.role) === 'minion')
      const heir = minions.find((p) => p.role === 'scarlet_woman') ?? (minions.length ? this.rng.pick(minions) : undefined)
      imp.death = { cause: 'starpass', night: this.night, day: null }
      this.starpasses++
      if (heir) {
        heir.role = 'imp'
        heir.believes = 'imp'
        this.log.push(`${heir.id} devient l’Imp (passation)`)
      } else this.end('good', 'L’Imp s’est tué sans Sbire pour lui succéder.', 'starpass_failed')
      return
    }
    const t = this.player(targetId)
    if (!t.alive) return
    if (this.monk?.night === this.night && this.monk.id === t.id) return
    if (this.sober(t, 'soldier')) return
    let victim = t
    if (this.sober(t, 'mayor') && this.rng.chance(this.st.mayorBounce)) {
      const pool = this.alive().filter((p) => p.id !== t.id && p.id !== imp.id && !this.sober(p, 'soldier') && !(this.monk?.night === this.night && this.monk.id === p.id))
      if (pool.length) victim = this.rng.pick(pool)
    }
    this.kill(victim, 'demon', killed)
  }

  private kill(p: TbPlayer, cause: TbDeathCause, killed?: string[]): void {
    p.alive = false
    p.death = { cause, night: this.phase === 'night' ? this.night : null, day: this.phase === 'day' ? this.day : null }
    killed?.push(p.id)
  }

  /* ---------------- jour ---------------- */

  startDay(): void {
    if (this.winner) return
    this.day = this.night
    this.phase = 'day'
    this.nominators.clear()
    this.nominees.clear()
    this.best = { id: null, votes: 0, tie: false }
    this.dayOver = false
  }

  canNominate(nominator: string, nominee: string): boolean {
    return !this.dayOver && !this.winner && this.player(nominator).alive && this.player(nominee).alive
      && !this.nominators.has(nominator) && !this.nominees.has(nominee)
  }

  /**
   * Nomination. La Vierge, à sa première nomination, exécute immédiatement un nominateur Villageois (la journée
   * s'arrête). Renvoie true si la Vierge s'est déclenchée.
   */
  nominate(nominator: string, nominee: string): boolean {
    if (!this.canNominate(nominator, nominee)) throw new Error(`nomination illégale : ${nominator} → ${nominee}`)
    this.nominators.add(nominator)
    this.nominees.add(nominee)
    const v = this.player(nominee)
    if (v.role === 'virgin' && !v.abilityUsed) {
      v.abilityUsed = true
      if (!this.impaired(v) && this.regTownsfolk(this.player(nominator))) {
        this.log.push(`Jour ${this.day} : ${nominator} nomme la Vierge ${nominee} et meurt`)
        this.execute(nominator, 'virgin')
        this.dayOver = true
        return true
      }
    }
    return false
  }

  /**
   * Vote sur une nomination. Les morts votent avec leur vote fantôme (consommé). Le Majordome ne peut voter que si
   * son maître vote aussi. Renvoie le nombre de voix comptées.
   */
  vote(nominee: string, yes: string[]): number {
    const voters = new Set(yes)
    const counted: string[] = []
    for (const id of voters) {
      const p = this.player(id)
      if (!p.alive && !p.ghostVote) continue
      if (p.alive && p.believes === 'butler' && this.master?.butler === id && this.master.night === this.day && !voters.has(this.master.master)) continue
      counted.push(id)
    }
    for (const id of counted) { const p = this.player(id); if (!p.alive) p.ghostVote = false }
    const n = counted.length
    if (n >= this.threshold()) {
      if (n > this.best.votes) this.best = { id: nominee, votes: n, tie: false }
      else if (n === this.best.votes) this.best = { ...this.best, tie: true }
    }
    return n
  }

  /** Tir public du Pourfendeur (un joueur ne tire qu'une fois, vrai Pourfendeur ou non). Renvoie true si la cible meurt. */
  slay(shooter: string, target: string): boolean {
    if (this.winner || this.shots.has(shooter) || !this.player(shooter).alive) return false
    this.shots.add(shooter)
    const s = this.player(shooter)
    const t = this.player(target)
    if (s.role !== 'slayer' || s.abilityUsed) return false
    s.abilityUsed = true
    if (this.impaired(s) || !t.alive || !this.regDemon(t)) return false
    const before = this.alive().length
    this.kill(t, 'slayer')
    this.log.push(`Jour ${this.day} : le Pourfendeur ${shooter} abat ${t.id}`)
    if (t.role === 'imp') this.demonDied(before, 'demon_slain')
    this.checkTwoLeft()
    return true
  }

  /** Fin du jour : exécution du meneur (sans égalité), puis victoire du Maire. Renvoie l'exécuté. */
  endDay(): string | null {
    if (this.winner) return null
    let executed: string | null = this.executedOnDay.get(this.day) ?? null
    if (!this.dayOver && this.best.id && !this.best.tie) {
      executed = this.best.id
      this.execute(this.best.id, 'execution')
    }
    this.dayOver = true
    if (!this.winner && !executed && this.alive().length === 3 && this.alive().some((p) => this.sober(p, 'mayor'))) {
      this.end('good', 'Trois joueurs vivants, aucune exécution : le Maire fait gagner le Bien.', 'mayor')
    }
    return executed
  }

  private execute(id: string, cause: 'execution' | 'virgin'): void {
    const p = this.player(id)
    const before = this.alive().length
    this.kill(p, cause)
    this.executedOnDay.set(this.day, id)
    this.log.push(`Jour ${this.day} : exécution de ${id} (${roleName(p.role)})`)
    if (this.sober(p, 'saint')) { this.end('evil', 'Le Saint a été exécuté.', 'saint'); return }
    if (p.role === 'imp') this.demonDied(before, 'demon_executed')
    this.checkTwoLeft()
  }

  /** Mort de l'Imp de jour : la Femme écarlate le remplace s'il y avait au moins 5 vivants. */
  private demonDied(aliveBefore: number, code: TbEndCode): void {
    if (this.winner) return
    const sw = this.alive().find((p) => this.sober(p, 'scarlet_woman'))
    if (sw && aliveBefore >= 5) {
      sw.role = 'imp'
      sw.believes = 'imp'
      this.swTakeovers++
      this.log.push(`${sw.id} (Femme écarlate) devient l’Imp`)
      return
    }
    this.end('good', 'Le Démon est mort.', code)
  }

  private checkTwoLeft(): void {
    if (this.winner) return
    if (!this.demon()) { this.end('good', 'Le Démon est mort.', 'demon_executed'); return }
    if (this.alive().length <= 2) this.end('evil', 'Il ne reste que deux joueurs vivants.', 'two_left')
  }

  private end(winner: 'good' | 'evil', reason: string, code: TbEndCode): void {
    if (this.winner) return
    this.winner = winner
    this.reason = reason
    this.code = code
    this.phase = 'over'
    this.log.push(`Fin : ${reason}`)
  }
}
