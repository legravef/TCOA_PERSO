import type { Game } from '@/domain/types'

export type Mood = 'night' | 'day'

/** La nuit est occulte, le jour est papier et encre. La fin de partie prend les couleurs du camp gagnant. */
export function moodOf(game: Game | null): Mood {
  if (!game) return 'night'
  switch (game.phase) {
    case 'DAWN':
    case 'DISCUSSION':
    case 'NOMINATIONS':
    case 'EXECUTION_RESOLUTION':
      return 'day'
    case 'GAME_OVER':
      return game.win?.winner === 'investigator' ? 'day' : 'night'
    default:
      return 'night'
  }
}
