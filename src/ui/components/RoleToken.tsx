import type { Player } from '@/domain/types'
import { factionOfCategory, getRole } from '@/domain/catalog'
import { art, roleArt } from '@/ui/art'

type Faction = Player['faction']

function monogram(name: string): string {
  const parts = name.replace(/[^\p{L} ]/gu, '').split(' ').filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1]![0]! : '')).toUpperCase()
}

/**
 * Jeton serti d'un personnage : illustration, ou monogramme sur l'emblème du camp si le personnage
 * n'a pas d'illustration, ou enveloppe scellée si masqué.
 * `size` en pixels ; `size={0}` laisse la taille à la classe CSS (ex. `seat-token`).
 */
export function RoleToken({
  roleId, faction, hidden = false, dead = false, size = 56, className = '',
}: {
  roleId: string | null
  faction?: Faction
  hidden?: boolean
  dead?: boolean
  size?: number
  className?: string
}) {
  const role = getRole(roleId)
  const f = hidden ? 'hidden' : (faction ?? (role ? factionOfCategory(role.category) : 'hidden'))
  // Jeton caché : un sceau vierge (direction A), aucun motif.
  const src = hidden ? undefined : roleArt(roleId)
  return (
    <span
      className={`token token-${f} ${dead ? 'token-dead' : ''} ${className}`}
      style={size ? { width: size, height: size, fontSize: size * 0.36 } : undefined}
    >
      <span className="token-face">
        {src ? (
          <img src={src} alt="" draggable={false} className="h-[80%] w-[80%] object-contain" />
        ) : (
          <>
            {f !== 'hidden' && <img src={art(f === 'cultist' ? 'cultistes' : 'investigateurs')} alt="" draggable={false} className="token-watermark" />}
            <span className="token-monogram">{role && !hidden ? monogram(role.name) : ''}</span>
          </>
        )}
      </span>
    </span>
  )
}

export function Emblem({ name, size = 28, className = '' }: { name: string; size?: number; className?: string }) {
  const src = art(name)
  if (!src) return null
  return <img src={src} alt="" draggable={false} className={`inline-block object-contain ${className}`} style={{ height: size, width: 'auto' }} />
}
