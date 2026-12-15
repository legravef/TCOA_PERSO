/**
 * Auditeur statique des compositions (brief V1.1, §6). Il énumère toutes les compositions légales d'Arkham
 * (rôles, pas placements ni décisions) et relève des risques de conception. Il ne prédit pas les chances de
 * victoire et n'interdit rien : chaque signal est un avertissement pour le MJ, avec son hypothèse.
 *
 * Les familles de rôles ci-dessous sont des heuristiques documentées, modifiables ici.
 */
import type { Category } from '@/domain/types'
import { CATEGORIES, DISTRIBUTION, PLAYER_COUNTS, PRESETS, getRole } from '@/domain/catalog'
import { checkComposition, scriptRoles } from '@/domain/engine'

/** Familles de pouvoirs (Arkham, variantes comprises). */
export const FAMILIES = {
  /** Information chaque nuit. */
  recurring: ['armitage', 'ammi', 'ammi_ancre', 'peaslee', 'willett'],
  /** Information de départ (nuit 1). */
  start: ['angell'],
  /** Information limitée ou conditionnelle (usage unique, morts, nomination, exécution). */
  limited: ['dyer', 'wilmarth', 'munoz', 'justicier'],
  /** Information sur les actions (qui a ciblé qui) plutôt que sur les camps. */
  indirect: ['peaslee'],
  /** Sources mécaniques de faux : Folie, puis camps apparents. */
  folie: ['curwen'],
  appearance: ['olmstead', 'keziah', 'nyarla'],
  /** Pouvoirs qui empêchent ou détournent une mort. */
  protection: ['zann', 'west', 'danforth', 'legrasse', 'asenath'],
  /** Renseignements livrés au Culte. */
  cultIntel: ['suydam', 'slater'],
} as const

/** Événements publics à cause unique : ce qu'ils confirment à la table. */
export const PUBLIC_EVENTS: Record<string, string> = {
  merian: 'Exorcisme réussi : confirme l’Exorciste et la victime comme Servant.',
  legrasse: 'Garde à vue annoncée à l’aube : confirme qu’un Policier est en jeu (pas son identité).',
  asenath: 'Exécution annulée : confirme un Hypnotiseur en jeu, donc un Servant connu par son rôle.',
  derby: 'Double mort à l’exécution : confirme le Lié et son lien.',
  justicier: 'Lecture au moment de l’exécution : information privée, mais le mort peut la révéler.',
}

/** Pouvoirs qui dépendent d'un autre rôle pour avoir un effet. */
export const DEPENDENCIES: { role: string; needs: string[]; risk: string }[] = [
  { role: 'willett', needs: ['curwen'], risk: 'Aliéniste sans Corrupteur : aucune source de Folie, son pouvoir n’a presque jamais d’effet.' },
]

/** Associations à signaler (jamais bloquantes). */
export const SYNERGIES: { roles: string[]; unless?: string[]; risk: string }[] = [
  { roles: ['armitage', 'angell', 'dyer'], risk: 'Érudit + Archiviste + Explorateur : recoupements potentiellement très efficaces.' },
  { roles: ['zann', 'west', 'danforth'], risk: 'Veilleur + Réanimateur + Leurre : meurtres empêchés ou détournés, rythme potentiellement prolongé.' },
  { roles: ['suydam', 'slater'], risk: 'Espion + Voué : beaucoup de renseignements accessibles au Culte.' },
  { roles: ['suydam', 'castro'], unless: ['olmstead', 'curwen', 'keziah'], risk: 'Espion + Cthulhu sans Sang-Maudit, Corrupteur ni Sorcière : aucune falsification mécanique.' },
]

export interface SetAnalysis {
  roles: string[]
  recurring: number
  start: number
  limited: number
  falsifiers: number
  protections: number
  /** Bornes d'information des Investigateurs : réveils porteurs d'information au plus, par nuit (N1, N2, N3). */
  infoBound: [number, number, number]
  flags: string[]
}

const count = (roles: readonly string[], fam: readonly string[]) => roles.filter((r) => fam.includes(r)).length

/**
 * Analyse d'une composition. Bornes : chaque rôle d'information vivant et non entravé donne une lecture ;
 * l'Explorateur, le Médium et le Fanatique au plus une fois chacun (comptés en N2) ; le Justicier ne compte pas
 * (il dépend d'une exécution). Les lectures ne s'additionnent pas comme des informations indépendantes.
 */
export function analyse(roles: readonly string[]): SetAnalysis {
  const recurring = count(roles, FAMILIES.recurring)
  const start = count(roles, FAMILIES.start)
  const limited = count(roles, FAMILIES.limited)
  const falsifiers = count(roles, FAMILIES.folie) + count(roles, FAMILIES.appearance)
  const protections = count(roles, FAMILIES.protection)
  const once = count(roles, ['dyer', 'wilmarth', 'munoz'])
  const flags: string[] = []
  if (falsifiers === 0) flags.push('Aucune source mécanique de faux (Folie ou camp apparent) : seuls les mensonges des joueurs brouillent l’information.')
  if (recurring + start >= 4 && falsifiers <= 1) flags.push('Beaucoup d’information (4 rôles ou plus) pour une seule source de faux au plus.')
  if (recurring < 2) flags.push('Moins de 2 rôles d’information récurrente : la ville risque de jouer à l’aveugle.')
  if (recurring === 0) flags.push('Aucun rôle d’information récurrente.')
  if (protections >= 3) flags.push('3 pouvoirs ou plus qui empêchent ou détournent une mort : rythme potentiellement prolongé.')
  for (const d of DEPENDENCIES) if (roles.includes(d.role) && !d.needs.some((n) => roles.includes(n))) flags.push(d.risk)
  for (const s of SYNERGIES) if (s.roles.every((r) => roles.includes(r)) && !(s.unless ?? []).some((r) => roles.includes(r))) flags.push(s.risk)
  return { roles: [...roles], recurring, start, limited, falsifiers, protections, infoBound: [recurring + start, recurring + once, recurring], flags }
}

/** Combinaisons de k éléments. */
function* combos<T>(items: readonly T[], k: number, from = 0, acc: T[] = []): Generator<T[]> {
  if (acc.length === k) { yield [...acc]; return }
  for (let i = from; i <= items.length - (k - acc.length); i++) {
    acc.push(items[i]!)
    yield* combos(items, k, i + 1, acc)
    acc.pop()
  }
}

/** Toutes les compositions légales pour une répartition, dans le script Arkham avec ces variantes. */
export function* legalSets(dist: Record<Category, number>, variants: readonly string[]): Generator<string[]> {
  const script = scriptRoles('arkham', variants)!
  const byCat = Object.fromEntries(CATEGORIES.map((c) => [c, script.filter((id) => getRole(id)?.category === c)])) as Record<Category, string[]>
  for (const inv of combos(byCat.investigator, dist.investigator))
    for (const mk of combos(byCat.marked, dist.marked))
      for (const sv of combos(byCat.servant, dist.servant))
        for (const gp of combos(byCat.priest, dist.priest)) yield [...inv, ...mk, ...sv, ...gp]
}

export interface ConfigReport {
  players: number
  distribution: string
  preset: string
  sets: number
  /** Fréquence de chaque signal (part des compositions concernées). */
  flags: { text: string; share: number }[]
  /** Fréquence des avertissements MJ de l'app (checkComposition). */
  mjWarnings: { text: string; share: number }[]
  recurring: { min: number; median: number; max: number }
  falsifiers: { min: number; median: number; max: number }
  /** Part des bluffs possibles (Investigateurs absents) dont l'annonce exige un événement public difficile à imiter. */
  hardBluffShare: number
  examples: { why: string; roles: string[] }[]
}

const stats = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return { min: s[0] ?? 0, median: s[Math.floor(s.length / 2)] ?? 0, max: s.at(-1) ?? 0 }
}

/** Rôles dont un bluff est risqué : leur vrai porteur produit un événement public que le bluffeur ne peut pas imiter. */
export const HARD_BLUFFS = ['merian', 'legrasse', 'west']

export function auditConfig(players: number, distIndex: number, presetId: string): ConfigReport {
  const dist = DISTRIBUTION[players]![distIndex]!
  const preset = PRESETS.find((p) => p.id === presetId)!
  const flagCount = new Map<string, number>()
  const warnCount = new Map<string, number>()
  const rec: number[] = []
  const fal: number[] = []
  let sets = 0
  let hardBluffs = 0
  let absentTotal = 0
  const script = scriptRoles('arkham', preset.variants)!
  const investigators = script.filter((id) => getRole(id)?.category === 'investigator')
  const worst = { certainty: { score: -1, roles: [] as string[] }, blind: { score: Infinity, roles: [] as string[] }, slow: { score: -1, roles: [] as string[] } }
  for (const roles of legalSets(dist, preset.variants)) {
    sets++
    const a = analyse(roles)
    rec.push(a.recurring)
    fal.push(a.falsifiers)
    for (const f of a.flags) flagCount.set(f, (flagCount.get(f) ?? 0) + 1)
    for (const w of checkComposition(roles, players, 'arkham', preset.variants).warnings) warnCount.set(w, (warnCount.get(w) ?? 0) + 1)
    const absent = investigators.filter((id) => !roles.includes(id))
    absentTotal += absent.length
    hardBluffs += count(absent, HARD_BLUFFS)
    const certainty = a.recurring + a.start - 2 * a.falsifiers
    if (certainty > worst.certainty.score) worst.certainty = { score: certainty, roles }
    if (a.recurring < worst.blind.score) worst.blind = { score: a.recurring, roles }
    if (a.protections > worst.slow.score) worst.slow = { score: a.protections, roles }
  }
  const share = (m: Map<string, number>) => [...m].map(([text, n]) => ({ text, share: n / sets })).sort((x, y) => y.share - x.share)
  return {
    players, distribution: CATEGORIES.map((c) => dist[c]).join('/'), preset: preset.label, sets,
    flags: share(flagCount), mjWarnings: share(warnCount),
    recurring: stats(rec), falsifiers: stats(fal),
    hardBluffShare: absentTotal ? hardBluffs / absentTotal : 0,
    examples: [
      { why: 'Le plus d’information certaine (info − 2 × sources de faux)', roles: worst.certainty.roles },
      { why: 'Le moins d’information récurrente', roles: worst.blind.roles },
      { why: 'Le plus de protections', roles: worst.slow.roles },
    ],
  }
}

/**
 * Occasions garanties d'exécuter le Grand Prêtre : nombre de journées dans le pire cas pour la ville
 * (une exécution d'innocent chaque jour, un meurtre réussi chaque nuit à partir de la nuit 2, aucune protection).
 * Chaque mort évitée (protection, garde à vue, exécution annulée) ajoute au plus une journée.
 * Sans exécution, la partie dure plus longtemps (jusqu'à n − 2 journées) : ce n'est pas une borne de durée.
 */
export function guaranteedDays(players: number, saves = 0): number {
  return Math.max(0, Math.ceil((players - 2) / 2)) + saves
}

export function auditAll(presets: readonly string[] = PRESETS.map((p) => p.id)): ConfigReport[] {
  const out: ConfigReport[] = []
  for (const n of PLAYER_COUNTS) DISTRIBUTION[n]!.forEach((_, i) => { for (const p of presets) out.push(auditConfig(n, i, p)) })
  return out
}
