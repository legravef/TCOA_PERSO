/**
 * Aléatoire reproductible. Chaque partie dérive tous ses flux (composition, placement, chaque agent…)
 * d'une graine textuelle : `fork('étiquette')` crée un sous-flux indépendant et stable, de sorte
 * qu'ajouter une décision à un agent ne décale pas l'aléa des autres.
 */

function xmur3(str: string): number {
  let h = 1779033703 ^ str.length
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^= h >>> 16) >>> 0
}

export class Rng {
  private state: number
  readonly seed: string

  constructor(seed: string) {
    this.seed = seed
    this.state = xmur3(seed)
  }

  /** mulberry32 : flottant uniforme dans [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0
    let t = this.state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  int(n: number): number {
    return Math.floor(this.next() * n)
  }

  chance(p: number): boolean {
    return this.next() < p
  }

  pick<T>(list: readonly T[]): T {
    if (list.length === 0) throw new Error('pick: liste vide')
    return list[this.int(list.length)]!
  }

  shuffle<T>(list: readonly T[]): T[] {
    const a = [...list]
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.int(i + 1)
      ;[a[i], a[j]] = [a[j]!, a[i]!]
    }
    return a
  }

  fork(label: string): Rng {
    return new Rng(`${this.seed}/${label}`)
  }
}

/** Graine de la partie n°`index` d'une campagne. */
export function gameSeed(campaignSeed: string, index: number): string {
  return `${campaignSeed}#${index}`
}
