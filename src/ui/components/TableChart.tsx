import type { Mood } from '@/ui/mood'

const C = 500

/**
 * Le plateau derrière les sièges : deux cercles gravés à l'encre, rien d'autre.
 * Ni zodiaque, ni astres, ni sceau : la table réelle suffit, et l'œil va aux noms.
 * Dessiné en `currentColor` (couleur du filet de l'ambiance).
 */
export function TableChart({ mood }: { mood: Mood }) {
  return (
    <svg className="table-chart" viewBox="0 0 1000 1000" fill="none" stroke="currentColor" aria-hidden="true" data-mood={mood}>
      <circle cx={C} cy={C} r={494} strokeWidth={1.5} opacity={0.8} />
      <circle cx={C} cy={C} r={484} strokeWidth={0.75} opacity={0.45} />
      <circle cx={C} cy={C} r={278} strokeWidth={1} opacity={0.55} />
    </svg>
  )
}
