/** Outils statistiques : tout est calculé à partir des échantillons, rien n'est supposé. */

export interface Proportion {
  n: number
  k: number
  p: number
  lo: number
  hi: number
}

const Z95 = 1.959964

/** Proportion avec intervalle de Wilson à 95 % (fiable aux petits effectifs et près de 0 ou 1). */
export function proportion(k: number, n: number): Proportion {
  if (n === 0) return { n, k, p: NaN, lo: NaN, hi: NaN }
  const p = k / n
  const z2 = Z95 * Z95
  const denom = 1 + z2 / n
  const center = (p + z2 / (2 * n)) / denom
  const half = (Z95 * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom
  return { n, k, p, lo: Math.max(0, center - half), hi: Math.min(1, center + half) }
}

export interface Diff {
  diff: number
  lo: number
  hi: number
  /** Vrai si l'intervalle à 95 % exclut 0. */
  significant: boolean
}

/** Différence de deux proportions indépendantes (Wald) : A − B. */
export function diffProportions(a: Proportion, b: Proportion): Diff {
  const diff = a.p - b.p
  const se = Math.sqrt((a.p * (1 - a.p)) / a.n + (b.p * (1 - b.p)) / b.n)
  const lo = diff - Z95 * se
  const hi = diff + Z95 * se
  return { diff, lo, hi, significant: lo > 0 || hi < 0 }
}

/** Différence appariée (mêmes graines) : moyenne des écarts partie par partie, intervalle normal. */
export function pairedDiff(a: number[], b: number[]): Diff & { n: number } {
  const n = Math.min(a.length, b.length)
  let sum = 0
  let sumSq = 0
  for (let i = 0; i < n; i++) {
    const d = a[i]! - b[i]!
    sum += d
    sumSq += d * d
  }
  const mean = sum / n
  const variance = n > 1 ? (sumSq - n * mean * mean) / (n - 1) : 0
  const se = Math.sqrt(variance / n)
  const lo = mean - Z95 * se
  const hi = mean + Z95 * se
  return { n, diff: mean, lo, hi, significant: lo > 0 || hi < 0 }
}

export function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN
}

export function quantile(xs: number[], q: number): number {
  if (xs.length === 0) return NaN
  const s = [...xs].sort((a, b) => a - b)
  const pos = (s.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo)
}

export const median = (xs: number[]): number => quantile(xs, 0.5)

export function histogram(xs: number[], max: number): number[] {
  const h = Array.from({ length: max + 1 }, () => 0)
  for (const x of xs) h[Math.min(max, x)]!++
  return h
}

/** Formate une proportion : « 54,2 % [51,1 ; 57,3] ». */
export function fmtPct(p: Proportion, digits = 1): string {
  if (Number.isNaN(p.p)) return '—'
  const f = (x: number) => (x * 100).toFixed(digits).replace('.', ',')
  return `${f(p.p)} % [${f(p.lo)} ; ${f(p.hi)}]`
}

export function fmtDiff(d: Diff, digits = 1): string {
  const f = (x: number) => (x * 100).toFixed(digits).replace('.', ',')
  const sign = d.diff >= 0 ? '+' : ''
  return `${sign}${f(d.diff)} pts [${f(d.lo)} ; ${f(d.hi)}]${d.significant ? ' *' : ''}`
}

export const num = (x: number, digits = 2): string => (Number.isNaN(x) ? '—' : x.toFixed(digits).replace('.', ','))

/**
 * Régression logistique (IRLS, légère pénalité ridge pour rester identifiable quand des variables sont liées).
 * Renvoie les coefficients et leurs écarts-types approchés. X sans constante : elle est ajoutée en colonne 0.
 */
export function logistic(X: number[][], y: number[], ridge = 1): { beta: number[]; se: number[]; cov: number[][] } {
  const n = X.length
  const k = (X[0]?.length ?? 0) + 1
  const rows = X.map((r) => [1, ...r])
  let beta = Array.from({ length: k }, () => 0)
  let H: number[][] = []
  for (let iter = 0; iter < 30; iter++) {
    const g = Array.from({ length: k }, () => 0)
    H = Array.from({ length: k }, () => Array.from({ length: k }, () => 0))
    for (let i = 0; i < n; i++) {
      const r = rows[i]!
      let z = 0
      for (let j = 0; j < k; j++) z += r[j]! * beta[j]!
      const p = 1 / (1 + Math.exp(-z))
      const w = p * (1 - p)
      for (let a = 0; a < k; a++) {
        if (r[a] === 0) continue
        g[a]! += r[a]! * (y[i]! - p)
        for (let b = 0; b < k; b++) if (r[b] !== 0) H[a]![b]! += w * r[a]! * r[b]!
      }
    }
    for (let a = 1; a < k; a++) {
      H[a]![a]! += ridge
      g[a]! -= ridge * beta[a]!
    }
    const step = solve(H, g)
    beta = beta.map((b, j) => b + step[j]!)
    if (Math.max(...step.map(Math.abs)) < 1e-7) break
  }
  const inv = invert(H)
  return { beta, se: inv.map((row, j) => Math.sqrt(Math.max(0, row[j]!))), cov: inv }
}

function invert(M: number[][]): number[][] {
  const n = M.length
  const A = M.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))])
  for (let c = 0; c < n; c++) {
    let piv = c
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r]![c]!) > Math.abs(A[piv]![c]!)) piv = r
    ;[A[c], A[piv]] = [A[piv]!, A[c]!]
    const d = A[c]![c]! || 1e-12
    for (let j = 0; j < 2 * n; j++) A[c]![j]! /= d
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = A[r]![c]!
      if (f === 0) continue
      for (let j = 0; j < 2 * n; j++) A[r]![j]! -= f * A[c]![j]!
    }
  }
  return A.map((r) => r.slice(n))
}

function solve(M: number[][], b: number[]): number[] {
  const inv = invert(M)
  return inv.map((row) => row.reduce((s, v, j) => s + v * b[j]!, 0))
}
