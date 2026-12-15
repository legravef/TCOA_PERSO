import type { Game, Phase } from '@/domain/types'

/** Clés V1 : les parties de la V0.6/V0.7 (autres règles) restent dans le navigateur, sous `arkham6:`, sans être chargées. */
const INDEX_KEY = 'arkham1:index'
const GAME_PREFIX = 'arkham1:game:'
export const UNDO_LIMIT = 15

export interface SaveEntry {
  id: string
  label: string
  updatedAt: string
  phase: Phase
}

export interface Persisted {
  game: Game
  undoStack: Game[]
}

export function ls(): Storage | null {
  return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
}

export function loadSaveIndex(): SaveEntry[] {
  try {
    return JSON.parse(ls()?.getItem(INDEX_KEY) ?? '[]') as SaveEntry[]
  } catch {
    return []
  }
}

export function saveGame(game: Game, undoStack: Game[]): void {
  const storage = ls()
  if (!storage) return
  storage.setItem(`${GAME_PREFIX}${game.id}`, JSON.stringify({ game, undoStack } satisfies Persisted))
  const date = new Date(game.createdAt).toLocaleDateString('fr-FR')
  const entry: SaveEntry = {
    id: game.id, updatedAt: game.updatedAt, phase: game.phase,
    label: `Cult of Arkham V1 — ${date} — ${game.players.length} joueurs`,
  }
  const index = loadSaveIndex().filter((e) => e.id !== game.id)
  index.push(entry)
  storage.setItem(INDEX_KEY, JSON.stringify(index))
}

export function readGame(id: string): Persisted | null {
  try {
    const raw = ls()?.getItem(`${GAME_PREFIX}${id}`)
    return raw ? (JSON.parse(raw) as Persisted) : null
  } catch {
    return null
  }
}


export function removeGame(id: string): void {
  ls()?.removeItem(`${GAME_PREFIX}${id}`)
  ls()?.setItem(INDEX_KEY, JSON.stringify(loadSaveIndex().filter((e) => e.id !== id)))
}
