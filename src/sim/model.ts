/**
 * Modèle de déduction des agents : une distribution sur les « mondes » possibles.
 *
 * Un monde = qui est le Grand Prêtre + qui sont ses Servants (1 de 7 à 8 joueurs, 2 de 9 à 12 : c'est public).
 * Cela fait au plus quelques centaines de mondes : on les énumère tous et on pèse chaque monde par la
 * vraisemblance de ce qui a été dit et observé (règle de Bayes).
 *
 * Le Sang-Maudit et sa cible de la nuit (qu'il annonce) apparaissent Culte. La Sorcière et Nyarlathotep
 * ne sont pas modélisés : leurs effets passent dans la marge d'erreur `eps`.
 *
 * Ce qu'un joueur affirme est cru selon son camp dans le monde considéré :
 *  - un Investigateur dit vrai, sauf s'il était frappé de Folie (probabilité `eps`) ;
 *  - un Cultiste peut dire n'importe quoi (vraisemblance neutre 0,5).
 * Une affirmation incompatible avec un monde rend donc ce monde peu probable, sauf si l'orateur y est Cultiste.
 */

export type Fact =
  /** Érudit : a et b sont-ils du même camp ? */
  | { k: 'same'; by: string; n: number; a: string; b: string; v: boolean }
  /** Archiviste, Médium, Fanatique : x apparaît Cultiste (ou non). `noPriest` : le Grand Prêtre apparaît innocent (Fanatique). */
  | { k: 'faction'; by: string; n: number; x: string; cult: boolean; noPriest?: boolean }
  /** Explorateur : combien de ces joueurs apparaissent Culte. */
  | { k: 'count'; by: string; n: number; ids: string[]; v: number }
  /** Témoin : un membre du Culte est-il parmi ces voisins vivants ? */
  | { k: 'nearCult'; by: string; n: number; around: string[]; v: boolean }
  /** Guetteur : une des cibles de x cette nuit (`target`), ou personne (null). */
  | { k: 'visited'; by: string; n: number; x: string; target: string | null }
  /** Déclaration de l'orateur : les cibles qu'il dit avoir choisies cette nuit. */
  | { k: 'action'; by: string; n: number; targets: string[] }
  /** Exorcisme : x est mort (vrai, preuve publique) ; rien ne s'est passé (faux : affirmation de l'exorciste). */
  | { k: 'servant'; by: string; n: number; x: string; v: boolean }

export interface PublicState {
  /** Tous les joueurs (vivants et morts). */
  ids: string[]
  alive: Set<string>
  /** Rôle annoncé publiquement par chaque joueur. */
  claims: Map<string, string>
  facts: Fact[]
  /** Victime annoncée de chaque nuit (null : personne). */
  victims: Map<number, string | null>
  /** Joueurs dont le pouvoir a été prouvé publiquement (exorcisme réussi) : c'était bien leur rôle. */
  confirmed: Set<string>
  /** Nombre de Servants en jeu (public : il dépend du nombre de joueurs). */
  servants: number
}

export function emptyPublic(ids: string[], servants: number): PublicState {
  return { ids, alive: new Set(ids), claims: new Map(), facts: [], victims: new Map(), confirmed: new Set(), servants }
}

/** Le rôle annoncé agit-il (choisit une cible) cette nuit ? null = on ne peut pas savoir. */
function claimActs(role: string | undefined, n: number): boolean | null {
  switch (role) {
    case undefined: return null
    case 'armitage': case 'peaslee': case 'ammi': case 'willett': case 'olmstead': case 'derby':
    case 'curwen': case 'keziah': case 'suydam':
      return true
    case 'zann': return n >= 2
    case 'slater': case 'asenath': case 'dyer': case 'wilmarth': case 'danforth': case 'legrasse': case 'munoz': case 'west':
      return null
    default: return false
  }
}

interface World {
  p: string
  cult: Set<string>
  prior: number
}

export interface Posterior {
  cult: Map<string, number>
  priest: Map<string, number>
}

function combinations(items: string[], k: number): string[][] {
  if (k === 0) return [[]]
  const out: string[][] = []
  items.forEach((x, i) => { for (const rest of combinations(items.slice(i + 1), k - 1)) out.push([x, ...rest]) })
  return out
}

function worlds(pub: PublicState, self: string | null): World[] {
  const out: World[] = []
  for (const p of pub.ids) {
    if (!pub.alive.has(p) || p === self) continue // un Grand Prêtre mort aurait fini la partie
    const groups = combinations(pub.ids.filter((x) => x !== p && x !== self), pub.servants)
    for (const g of groups) out.push({ p, cult: new Set([p, ...g]), prior: 1 / groups.length })
  }
  return out
}

/** Vraisemblance d'une affirmation dans un monde. */
function likelihood(f: Fact, w: World, pub: PublicState, declared: Map<string, string[]>, cursed: Map<number, Set<string>>, eps: number): number {
  const inC = (x: string) => w.cult.has(x)
  const appearsCult = (x: string, n: number) => inC(x) || !!cursed.get(n)?.has(x)
  if (f.k === 'action') return 1
  if (f.k === 'servant' && f.v) return inC(f.x) && f.x !== w.p ? 0.98 : 0.02
  const liar = inC(f.by)
  let c: boolean | number | null = null
  switch (f.k) {
    case 'servant': c = !(inC(f.x) && f.x !== w.p); break
    case 'same': c = (appearsCult(f.a, f.n) === appearsCult(f.b, f.n)) === f.v; break
    case 'faction': c = (appearsCult(f.x, f.n) && !(f.noPriest && f.x === w.p)) === f.cult; break
    case 'count': c = f.ids.filter((x) => appearsCult(x, f.n)).length === f.v; break
    case 'nearCult': c = f.around.some((x) => appearsCult(x, f.n)) === f.v; break
    case 'visited': {
      if (f.x === w.p) {
        if (f.n < 2) c = null
        else if (f.target === null) c = false
        else {
          const victim = pub.victims.get(f.n)
          c = victim === undefined || victim === null ? 0.5 : f.target === victim ? 0.9 : 0.15
        }
      } else if (inC(f.x)) c = f.target !== null ? 0.5 : 0.05
      else {
        const d = declared.get(`${f.x}@${f.n}`)
        if (d) c = f.target === null ? d.length === 0 : d.includes(f.target)
        else {
          const acts = claimActs(pub.claims.get(f.x), f.n)
          c = acts === false ? f.target === null : null
        }
      }
      break
    }
  }
  if (c === null) return 1
  if (liar) return 0.5
  if (typeof c === 'number') return c
  return c ? 1 - eps : eps
}

/**
 * Distribution a posteriori. `self` (un Investigateur) se sait innocent ; `extra` = ce qu'il sait sans l'avoir dit.
 * `self = null` : la vision publique, celle d'un observateur qui ne sait rien de plus que la table.
 */
export function posterior(pub: PublicState, extra: Fact[], self: string | null, eps: number): Posterior {
  const facts = extra.length ? [...pub.facts, ...extra] : pub.facts
  const declared = new Map<string, string[]>()
  for (const f of facts) if (f.k === 'action') declared.set(`${f.by}@${f.n}`, f.targets)
  // Le Sang-Maudit (annoncé) et la cible qu'il déclare apparaissent Culte cette nuit-là.
  const cursed = new Map<number, Set<string>>()
  for (const [x, r] of pub.claims) {
    if (r !== 'olmstead') continue
    for (const [key, targets] of declared) {
      const [by, n] = key.split('@')
      if (by !== x) continue
      const set = cursed.get(Number(n)) ?? new Set<string>()
      set.add(x)
      for (const t of targets) set.add(t)
      cursed.set(Number(n), set)
    }
    for (let n = 1; n <= 20; n++) { const set = cursed.get(n) ?? new Set<string>(); set.add(x); cursed.set(n, set) }
  }
  const byRole = new Map<string, string[]>()
  for (const [x, r] of pub.claims) byRole.set(r, [...(byRole.get(r) ?? []), x])
  const conflicts = [...byRole.values()].filter((g) => g.length > 1)
  const killed = [...pub.victims.values()].filter((v): v is string => !!v)

  const cult = new Map(pub.ids.map((x) => [x, 0]))
  const priest = new Map(pub.ids.map((x) => [x, 0]))
  let total = 0
  for (const w of worlds(pub, self)) {
    let l = w.prior
    for (const g of conflicts) if (g.filter((x) => !w.cult.has(x)).length > 1) l *= 0.03
    for (const x of pub.confirmed) if (w.cult.has(x)) l *= 0.03
    for (const x of killed) if (w.cult.has(x)) l *= 0.05
    for (const f of facts) {
      l *= likelihood(f, w, pub, declared, cursed, eps)
      if (l < 1e-300) break
    }
    total += l
    for (const x of w.cult) cult.set(x, cult.get(x)! + l)
    priest.set(w.p, priest.get(w.p)! + l)
  }
  if (total > 0) {
    for (const x of pub.ids) {
      cult.set(x, cult.get(x)! / total)
      priest.set(x, priest.get(x)! / total)
    }
  }
  return { cult, priest }
}
