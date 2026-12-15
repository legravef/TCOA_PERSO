/**
 * Modèle de déduction des bots pour Trouble Brewing : même méthode que `../model.ts` (Arkham).
 *
 * Un monde = le Démon de départ + ses Sbires (leur nombre est public). Chaque monde est pesé par la vraisemblance
 * de ce qui a été dit et observé (règle de Bayes), avec les mêmes conventions qu'Arkham :
 *  - un Bon dit vrai, sauf erreur (probabilité `eps` : Ivrogne, poison, Reclus, Espion) ;
 *  - un Mauvais peut dire n'importe quoi (vraisemblance neutre 0,5) ;
 *  - deux joueurs qui annoncent le même rôle : au plus un des deux est Bon ;
 *  - un mort de nuit est rarement Mauvais (seul l'Imp qui se tue meurt ainsi).
 * Si le Démon de départ est mort (passation, Femme écarlate), le Démon actuel est un Sbire vivant du même monde.
 */
export type TbFact =
  /** Lavandière, Bibliothécaire (Bon montré) ou Enquêteur (Sbire montré) : a ou b. */
  | { k: 'pair'; by: string; n: number; minion: boolean; role: string; a: string; b: string }
  | { k: 'chef'; by: string; n: number; v: number }
  | { k: 'empath'; by: string; n: number; around: string[]; v: number }
  | { k: 'ft'; by: string; n: number; a: string; b: string; yes: boolean }
  /** Croque-mort, Gardien des corbeaux : x est Mauvais (et Démon) ou non. */
  | { k: 'role'; by: string; n: number; x: string; evil: boolean; demon: boolean; drunk?: boolean }
  /** Événement public : la Vierge (by) nommée par un Villageois annoncé ; déclenchée ou non. */
  | { k: 'virgin'; by: string; n: number; nominator: string; triggered: boolean }
  /** Événement public : tir du Pourfendeur annoncé (by) sur x. */
  | { k: 'slay'; by: string; n: number; x: string; died: boolean }

export interface TbPublic {
  /** Joueurs dans l'ordre des sièges. */
  ids: string[]
  alive: Set<string>
  claims: Map<string, string>
  facts: TbFact[]
  /** Morts de nuit. */
  nightKilled: Set<string>
  minions: number
}

export interface TbPosterior {
  evil: Map<string, number>
  demon: Map<string, number>
}

interface World {
  d: string
  evil: Set<string>
  /** Démon actuel possible (uniforme parmi eux). */
  now: string[]
  prior: number
}

function combinations(items: string[], k: number): string[][] {
  if (k === 0) return [[]]
  const out: string[][] = []
  items.forEach((x, i) => { for (const rest of combinations(items.slice(i + 1), k - 1)) out.push([x, ...rest]) })
  return out
}

function worlds(pub: TbPublic, self: string | null): World[] {
  const out: World[] = []
  for (const d of pub.ids) {
    if (d === self) continue
    const groups = combinations(pub.ids.filter((x) => x !== d && x !== self), pub.minions)
    for (const g of groups) {
      const now = pub.alive.has(d) ? [d] : g.filter((x) => pub.alive.has(x))
      if (!now.length) continue // la partie serait finie
      out.push({ d, evil: new Set([d, ...g]), now, prior: 1 / groups.length })
    }
  }
  return out
}

function likelihood(f: TbFact, w: World, pub: TbPublic, eps: number, goods: number, drunks: Set<string>): number {
  const inE = (x: string) => w.evil.has(x)
  // Un joueur révélé Ivrogne : ses informations et sa « Vierge » ne prouvent rien.
  if (drunks.has(f.by) && f.k !== 'slay') return 1
  if (f.k === 'virgin') {
    if (f.triggered) return !inE(f.nominator) && !inE(f.by) ? 0.97 : 0.03
    return inE(f.by) || inE(f.nominator) ? 1 : 0.15
  }
  if (f.k === 'slay') {
    if (f.died) return inE(f.x) ? 1 : 0.02
    if (inE(f.by)) return 1
    return w.now.includes(f.x) ? 0.15 : 1
  }
  if (inE(f.by)) return 0.5
  let c: boolean | number
  switch (f.k) {
    case 'pair': {
      if (f.minion) { c = (inE(f.a) && f.a !== w.d) || (inE(f.b) && f.b !== w.d); break }
      // Si un seul des deux annonce le rôle montré, c'est lui le porteur : il est Bon.
      const holders = [f.a, f.b].filter((x) => pub.claims.get(x) === f.role)
      c = holders.length === 1 ? !inE(holders[0]!) : !(inE(f.a) && inE(f.b))
      break
    }
    case 'chef': {
      const n = pub.ids.length
      c = pub.ids.filter((x, i) => inE(x) && inE(pub.ids[(i + 1) % n]!)).length === f.v
      break
    }
    case 'empath': c = f.around.filter(inE).length === f.v; break
    case 'ft': {
      const has = f.a === w.d || f.b === w.d
      const rh = Math.min(0.5, 2 / Math.max(2, goods))
      c = f.yes ? (has ? 1 - eps : rh) : has ? eps : 1 - rh * 0.5
      break
    }
    case 'role':
      if (f.evil !== inE(f.x)) c = false
      else if (f.demon && f.x !== w.d) c = 0.3
      else c = true
      break
  }
  if (typeof c === 'number') return c
  return c ? 1 - eps : eps
}

/** Distribution a posteriori. `self` (un Bon) se sait Bon ; `extra` = ce qu'il sait sans l'avoir dit. */
export function tbPosterior(pub: TbPublic, extra: TbFact[], self: string | null, eps: number): TbPosterior {
  const facts = extra.length ? [...pub.facts, ...extra] : pub.facts
  const byRole = new Map<string, string[]>()
  for (const [x, r] of pub.claims) byRole.set(r, [...(byRole.get(r) ?? []), x])
  const conflicts = [...byRole.values()].filter((g) => g.length > 1)
  const goods = pub.ids.length - pub.minions - 1
  const drunks = new Set(facts.filter((f) => f.k === 'role' && f.drunk).map((f) => (f as { x: string }).x))
  const evil = new Map(pub.ids.map((x) => [x, 0]))
  const demon = new Map(pub.ids.map((x) => [x, 0]))
  let total = 0
  for (const w of worlds(pub, self)) {
    let l = w.prior
    for (const g of conflicts) if (g.filter((x) => !w.evil.has(x)).length > 1) l *= 0.03
    for (const x of pub.nightKilled) if (w.evil.has(x)) l *= 0.05
    for (const f of facts) {
      l *= likelihood(f, w, pub, eps, goods, drunks)
      if (l < 1e-300) break
    }
    total += l
    for (const x of w.evil) evil.set(x, evil.get(x)! + l)
    for (const x of w.now) demon.set(x, demon.get(x)! + l / w.now.length)
  }
  if (total > 0) for (const x of pub.ids) { evil.set(x, evil.get(x)! / total); demon.set(x, demon.get(x)! / total) }
  return { evil, demon }
}
