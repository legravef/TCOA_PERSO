import type { Category, RoleDef, RoleType } from '@/domain/types'
import { CATEGORY_LABEL, factionOfCategory } from '@/domain/catalog'
import { RoleToken } from './RoleToken'

export const TYPE_LABEL: Record<RoleType, string> = {
  recurring: 'Chaque nuit',
  start: 'Info de départ',
  burst: 'Coup d’éclat',
  flaw: 'Défaut',
  cult: 'Culte',
}

/** En-tête par catégorie : cire vert-de-gris (Investigateurs, Marqués) ou sang séché (Culte), toujours sombre. */
export const BANNER: Record<Category, string> = {
  investigator: 'bg-good-bg',
  marked: 'bg-surface-3',
  servant: 'bg-evil-bg',
  priest: 'bg-evil-bg',
}

function stars(n: number): string {
  return '★'.repeat(n) + '☆'.repeat(3 - n)
}

/** Fiche de personnage : une page simple, bannière de catégorie. */
export function RoleCard({ role, compact = false, showReminder = false }: { role: RoleDef; compact?: boolean; showReminder?: boolean }) {
  return (
    <article className="panel overflow-hidden bg-surface-1">
      <header className={`flex items-center gap-3 px-3 py-2 text-ink-0 ${BANNER[role.category]}`}>
        <RoleToken roleId={role.id} faction={factionOfCategory(role.category)} size={compact ? 44 : 60} className="text-base" />
        <div className="min-w-0">
          <h3 className="font-display truncate text-xl leading-tight">{role.name}</h3>
          <p className="text-xs text-ink-1">{role.character} · {CATEGORY_LABEL[role.category]}</p>
        </div>
        <span className="ml-auto text-xs text-ink-2" title="Force estimée">{stars(role.strength)}</span>
      </header>
      <div className="space-y-2 px-3 py-3">
        <div className="font-caps flex flex-wrap gap-3 text-xs text-ink-2">
          <span className="border-b border-border px-0.5">{TYPE_LABEL[role.type]}</span>
          {role.status === 'candidate' && <span className="border-b border-border px-0.5">Candidat · pas encore jouable</span>}
        </div>
        <p className={`leading-snug ${compact ? 'text-xs' : 'text-sm'}`}>{role.description}</p>
        {showReminder && role.reminder && <p className="text-xs italic text-ink-2">MJ : {role.reminder}</p>}
      </div>
    </article>
  )
}
