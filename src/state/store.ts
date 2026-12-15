import { create } from 'zustand'
import type { Game } from '@/domain/types'
import { RuleError, assignRoles, createGame, randomComposition, setPlayers, setScript } from '@/domain/engine'
import { UNDO_LIMIT, loadSaveIndex, readGame, removeGame, saveGame, type Persisted, type SaveEntry } from './persistence'

interface GameStore {
  game: Game | null
  undoStack: Game[]
  saves: SaveEntry[]
  error: string | null

  newGame: (scriptId?: string) => void
  /** Mode test MJ : partie à 7 prête à démarrer, composition tirée au hasard (valide, sans avertissement). */
  newTestGame: (rng?: () => number, players?: number) => void
  loadGame: (id: string) => void
  deleteGame: (id: string) => void
  closeGame: () => void
  /** Applique une transition du moteur ; en cas d'erreur de règle, l'état est inchangé et l'erreur affichée. */
  apply: (transition: (game: Game) => Game) => boolean
  undo: () => void
  clearError: () => void
  exportGame: () => string | null
  importGame: (json: string) => void
}

export const useGameStore = create<GameStore>((set, get) => ({
  game: null,
  undoStack: [],
  saves: loadSaveIndex(),
  error: null,

  newGame: (scriptId) => {
    const game = scriptId ? setScript(createGame(), scriptId) : createGame()
    saveGame(game, [])
    set({ game, undoStack: [], error: null, saves: loadSaveIndex() })
  },

  newTestGame: (rng = Math.random, players = 7) => {
    let game = setPlayers(setScript(createGame(), 'arkham'), Array.from({ length: players }, (_, i) => `Joueur ${i + 1}`))
    const roles = randomComposition(players, rng, 'arkham')
    for (let i = roles.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[roles[i], roles[j]] = [roles[j]!, roles[i]!]
    }
    game = assignRoles(game, Object.fromEntries(game.players.map((p, i) => [p.id, roles[i]!])))
    saveGame(game, [])
    set({ game, undoStack: [], error: null, saves: loadSaveIndex() })
  },

  loadGame: (id) => {
    const saved = readGame(id)
    if (!saved) {
      set({ error: 'Sauvegarde introuvable.' })
      return
    }
    set({ game: saved.game, undoStack: saved.undoStack ?? [], error: null })
  },

  deleteGame: (id) => {
    removeGame(id)
    set({ saves: loadSaveIndex() })
  },

  closeGame: () => set({ game: null, undoStack: [], error: null, saves: loadSaveIndex() }),

  apply: (transition) => {
    const { game, undoStack } = get()
    if (!game) return false
    try {
      const next = transition(game)
      const stack = [...undoStack, game].slice(-UNDO_LIMIT)
      saveGame(next, stack)
      set({ game: next, undoStack: stack, error: null, saves: loadSaveIndex() })
      return true
    } catch (e) {
      if (e instanceof RuleError) {
        set({ error: e.message })
        return false
      }
      throw e
    }
  },

  undo: () => {
    const { undoStack } = get()
    const previous = undoStack[undoStack.length - 1]
    if (!previous) return
    const stack = undoStack.slice(0, -1)
    saveGame(previous, stack)
    set({ game: previous, undoStack: stack, error: null, saves: loadSaveIndex() })
  },

  clearError: () => set({ error: null }),

  exportGame: () => {
    const { game, undoStack } = get()
    return game ? JSON.stringify({ game, undoStack } satisfies Persisted, null, 2) : null
  },

  importGame: (json) => {
    try {
      const parsed = JSON.parse(json) as Partial<Persisted>
      if (!parsed.game?.id || !Array.isArray(parsed.game.players)) throw new Error('structure inattendue')
      saveGame(parsed.game, parsed.undoStack ?? [])
      set({ game: parsed.game, undoStack: parsed.undoStack ?? [], error: null, saves: loadSaveIndex() })
    } catch (e) {
      set({ error: `Import impossible : ${e instanceof Error ? e.message : 'fichier invalide'}.` })
    }
  },
}))
