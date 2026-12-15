/**
 * Modèle de données de The Cult of Arkham V1 (catalogue fondateur, script Arkham jouable).
 * Tout l'état est sérialisable en JSON (sauvegarde, reprise, annulation).
 */

export type Faction = 'investigator' | 'cultist'

/** Catégorie de départ d'un personnage. Les Marqués sont des Investigateurs avec un défaut. */
export type Category = 'investigator' | 'marked' | 'servant' | 'priest'

/** 🔁 un choix chaque nuit · 🌙 info de départ · 💥 coup d'éclat · défaut (Marqués) · Culte. */
export type RoleType = 'recurring' | 'start' | 'burst' | 'flaw' | 'cult'

/** Les trois scénarios fondateurs. */
export type ScriptId = 'arkham' | 'innsmouth' | 'abime'

/**
 * Statut d'un rôle dans le catalogue canonique :
 * - reference : pouvoir de référence (V1 d'Arkham), implémenté dans le moteur ;
 * - candidate : pouvoir candidat (Innsmouth, Abîme), documenté mais pas encore jouable ;
 * - reserve : concept de la réserve R&D, hors des trois scripts.
 */
/** reference : pouvoir V1 jouable ; variant : version expérimentale, jouable seulement si sa variante est active. */
export type RoleStatus = 'reference' | 'candidate' | 'reserve' | 'variant'

export type Phase =
  | 'SETUP'
  | 'NIGHT'
  | 'DAWN'
  | 'DISCUSSION'
  | 'NOMINATIONS'
  | 'EXECUTION_RESOLUTION'
  | 'GAME_OVER'

export interface RoleDef {
  /** Identifiant stable, en minuscules. */
  id: string
  /** Nom du rôle, celui qu'on utilise à la table (« Réanimateur »). */
  name: string
  /** Personnage lovecraftien qui incarne le rôle (« Herbert West »). Provisoire hors Arkham. */
  character: string
  category: Category
  type: RoleType
  /** Force estimée : 1 faible, 2 moyenne, 3 forte (indicatif, non mesuré). */
  strength: 1 | 2 | 3
  /** Texte du pouvoir, tel qu'on le lit au joueur. */
  description: string
  /** Rappel pour le MJ (cas limites, ce qu'il doit dire). */
  reminder?: string
  /** Usages limités (null = illimité ou sans objet). */
  maxUses: number | null
  /** Scripts qui contiennent ce rôle (vide pour la réserve). */
  scripts: ScriptId[]
  status: RoleStatus
  /** Clé d'illustration, si elle diffère de l'identifiant. */
  art?: string
  /** Pour un rôle `variant` : la variante (voir `VARIANTS`) qui le rend jouable. */
  variant?: string
  /** Personnages qui ne peuvent jamais être en jeu en même temps. */
  excludes?: string[]
}

export interface Player {
  id: string
  name: string
  seat: number
  roleId: string | null
  faction: Faction | null
  alive: boolean
  /** Vote fantôme unique : true tant qu'il n'a pas été consommé. */
  ghostVote: boolean
  deathCause: 'meurtre' | 'execution' | 'exorcisme' | 'lien' | null
  deathNight: number | null
  deathDay: number | null
  usesRemaining: number | null
}

/* ------------------------------------------------------------------ nuit */

export type StepKind =
  | 'cult_intro' // N1 : le Culte se reconnaît, bluffs du Grand Prêtre
  | 'role' // réveil d'un personnage pour son pouvoir
  | 'vow_wake' // le Grand Prêtre apprend le joueur désigné par le Voué
  | 'retry' // Cthulhu : sa cible était protégée, il peut en choisir une autre
  | 'disguise' // Nyarlathotep : déguisement supplémentaire, en plus du meurtre

export interface NightStep {
  id: string
  kind: StepKind
  playerId: string | null
  roleId: string | null
}

/** Ce que le MJ a saisi et répondu à un réveil. */
export interface StepRecord {
  stepId: string
  kind?: StepKind
  playerId: string | null
  roleId: string | null
  /** Le joueur n'a rien fait (pouvoir facultatif) ou le MJ a passé l'étape. */
  passed: boolean
  targetIds: string[]
  /** Réponse vraie calculée par l'app. */
  truth: string | null
  /** Réponse effectivement donnée au joueur. */
  given: string | null
  /** Le joueur était frappé de Folie. */
  mad: boolean
  /** Résumé lisible pour le journal et le bilan. */
  summary: string
}

export type KillOutcome =
  | 'killed'
  | 'protected' // Veilleur
  | 'custody' // garde à vue
  | 'failed' // variante « la Folie bloque les actions » : Grand Prêtre fou
  | 'none'

export interface KillResult {
  priestId: string
  targetId: string
  victimId: string | null
  redirectedFrom: string | null
  outcome: KillOutcome
  /** Second choix de Cthulhu. */
  retry?: boolean
}

export interface NightState {
  night: number
  steps: NightStep[]
  records: StepRecord[]
  protectedId: string | null
  danforthPair: [string, string] | null
  kills: KillResult[]
  deaths: string[]
}

/* ------------------------------------------------------------------ jour */

export interface Nomination {
  id: string
  nominatorId: string
  candidateId: string
  accusation: string
  defense: string
  voterIds: string[]
  ghostVoterIds: string[]
  closed: boolean
}

export interface Judgment {
  day: number
  livingAtStart: number
  threshold: number
  nominations: Nomination[]
  closed: boolean
  leaderId: string | null
  noExecutionReason: 'no_nomination' | 'threshold_not_reached' | 'tie' | null
  outcome: 'pending' | 'executed' | 'none' | 'cancelled_by_hypnosis'
}

export interface DayPowerRecord {
  day: number
  playerId: string
  roleId: string
  targetIds: string[]
  truth: string | null
  given: string | null
  mad: boolean
  /** Tentative publique d'un joueur qui n'a pas (ou plus) le pouvoir : rien ne se passe. */
  bluff?: boolean
  summary: string
}

export interface WinState {
  winner: Faction
  reason: string
  at: string
  /** Moment où la victoire a été détectée : à l'aube (après la nuit) ou après une exécution. */
  from?: 'dawn' | 'execution' | 'manual'
  /** Le MJ a confirmé la fin de partie (sinon, l'app la propose et il peut continuer). */
  confirmed?: boolean
}

export interface LogEntry {
  id: string
  at: string
  phase: Phase
  night: number
  day: number
  /** Toujours réservé au MJ. */
  text: string
}

/** Effet posé une nuit, actif jusqu'au début de la nuit suivante. */
export interface NightMark {
  playerId: string
  night: number
}

export interface Game {
  id: string
  version: '1.0'
  createdAt: string
  updatedAt: string
  phase: Phase
  nightNumber: number
  dayNumber: number
  players: Player[]
  /** Script joué (voir `SCRIPTS`) ; absent : tous les rôles jouables. */
  scriptId?: string | null
  /** Les 3 Investigateurs absents montrés au Grand Prêtre. */
  bluffs: string[]
  /** Frappé de Folie par le Corrupteur : jusqu'au début de la nuit suivante. */
  folie: { playerId: string; byRoleId: string; night: number } | null
  /** Garde à vue du Policier : cette nuit-là, le joueur n'agit pas et ne peut pas être assassiné. */
  custody: NightMark | null
  /** Cibles choisies la nuit précédente, par joueur (règles « jamais deux nuits de suite »). */
  lastTargets: Record<string, { night: number; ids: string[] }>
  /** Sang-Maudit : ce joueur (et le Sang-Maudit) apparaissent Culte jusqu'à la nuit suivante. */
  curse: NightMark | null
  /** Sorcière : ce joueur apparaît Investigateur jusqu'à la nuit suivante. */
  cover: NightMark | null
  /** Nyarlathotep : ce joueur apparaît Culte (et Nyarlathotep Investigateur) jusqu'à la nuit suivante. */
  disguise: NightMark | null
  /** Hypnotiseur : ce joueur survit à son exécution le jour qui suit. */
  hypnosis: NightMark | null
  /** Lié : si ce joueur est exécuté le jour qui suit, le Lié meurt aussi. */
  bond: NightMark | null
  /** Joueurs déjà désignés par le Voué. */
  vowChosen: string[]
  /** Exécuté du dernier jour. */
  lastExecutedId: string | null
  night: NightState | null
  nightHistory: NightState[]
  dayPowers: DayPowerRecord[]
  publicAnnouncement: string | null
  judgment: Judgment | null
  win: WinState | null
  log: LogEntry[]
  /** Variantes de règles en test (équilibrage). */
  variants?: string[]
  /** Témoin ancré (variante) : joueur observé et changement d'ancre déjà consommé. */
  anchor?: { targetId: string; changed: boolean } | null
  /** Justicier (variante) : cible désignée la nuit `night` ; lue s'il est exécuté le jour `night`. */
  justice?: NightMark | null
}
