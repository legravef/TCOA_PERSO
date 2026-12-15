import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useGameStore } from '@/state/store'
import { getRole } from '@/domain/catalog'
import type { Player } from '@/domain/types'
import { art, roleArt } from '@/ui/art'
import type { Reminder } from './Panels'
import { moodOf } from '@/ui/mood'
import { RoleToken } from './RoleToken'
import { TableChart } from './TableChart'

export interface SeatBadge {
  /** Clé d'illustration (art) ou texte court. */
  art?: string
  text?: string
  tone?: 'gold' | 'danger' | 'good'
}

const TONE: Record<string, string> = {
  gold: 'bg-ink-0 text-surface-0',
  danger: 'bg-danger text-ink-0',
  good: 'bg-success text-surface-0',
}

/** Déplace l'élément `from` à la place `to` ; les autres se décalent. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const out = [...list]
  const [x] = out.splice(from, 1)
  out.splice(to, 0, x!)
  return out
}

const RADIUS = 39.5
const seatPos = (i: number, n: number) => {
  const a = (-90 + (360 / Math.max(n, 1)) * i) * (Math.PI / 180)
  return { x: 50 + RADIUS * Math.cos(a), y: 50 + RADIUS * Math.sin(a) }
}
/** Place du cercle la plus proche d'un point (en % du plateau). */
function nearestSeat(x: number, y: number, n: number): number {
  const deg = (Math.atan2(y - 50, x - 50) * 180) / Math.PI + 90
  return Math.round((((deg % 360) + 360) % 360) / (360 / n)) % n
}

/**
 * La table : les joueurs en cercle, façon grimoire, sur un plateau gravé qui suit l'ambiance.
 * `onSeatClick` rend les sièges cliquables ; `isSelectable` grise ceux qui ne sont pas pertinents.
 * `onReorder` permet de glisser un joueur vers une autre place : les autres se décalent.
 */
export function CircleTable({
  players, showRoles = true, selectedIds = [], isSelectable, onSeatClick, onReorder, badgesFor, remindersFor, highlightIds = [], calmSelection = false, children, className = '',
}: {
  players: Player[]
  showRoles?: boolean
  selectedIds?: string[]
  isSelectable?: (p: Player) => boolean
  onSeatClick?: (p: Player) => void
  onReorder?: (from: number, to: number) => void
  badgesFor?: (p: Player) => SeatBadge[]
  /** Jetons de rappel (effets en cours), posés entre le siège et le centre, comme dans le grimoire de BotC. */
  remindersFor?: (p: Player) => Reminder[]
  highlightIds?: string[]
  /** Sélection sans pulsation : pour les votes, où plusieurs sièges sont marqués à la fois. */
  calmSelection?: boolean
  children?: ReactNode
  className?: string
}) {
  const mood = useGameStore((s) => moodOf(s.game))
  const n = players.length
  const rootRef = useRef<HTMLDivElement>(null)
  // Glisser : la ref est mise à jour de façon synchrone (un geste rapide au doigt peut devancer le rendu).
  const dragRef = useRef<{ id: string; from: number; start: { x: number; y: number }; grab: { x: number; y: number }; moved: boolean; to: number } | null>(null)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; to: number } | null>(null)

  const toPct = (cx: number, cy: number) => {
    const r = rootRef.current?.getBoundingClientRect()
    return r ? { x: ((cx - r.left) / r.width) * 100, y: ((cy - r.top) / r.height) * 100 } : { x: 50, y: 50 }
  }
  function down(e: PointerEvent<HTMLButtonElement>, p: Player, i: number) {
    if (!onReorder) return
    e.preventDefault() // sinon le navigateur peut lancer une sélection et annuler la capture
    e.currentTarget.setPointerCapture(e.pointerId)
    const pt = toPct(e.clientX, e.clientY)
    const s = seatPos(i, n)
    dragRef.current = { id: p.id, from: i, start: { x: e.clientX, y: e.clientY }, grab: { x: pt.x - s.x, y: pt.y - s.y }, moved: false, to: i }
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = dragRef.current
    if (!d) return
    if (!d.moved && Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) < 6) return
    d.moved = true
    const pt = toPct(e.clientX, e.clientY)
    const x = Math.min(92, Math.max(8, pt.x - d.grab.x))
    const y = Math.min(92, Math.max(8, pt.y - d.grab.y))
    d.to = nearestSeat(x, y, n)
    setDrag({ id: d.id, x, y, to: d.to })
  }
  function up(p: Player) {
    const d = dragRef.current
    dragRef.current = null
    setDrag(null)
    if (!d || d.id !== p.id) return
    if (!d.moved) { onSeatClick?.(p); return } // simple toucher
    if (d.to !== d.from) onReorder?.(d.from, d.to)
  }

  // Pendant un glisser, les autres sièges montrent déjà la place qu'ils prendront.
  const fromIdx = drag ? players.findIndex((p) => p.id === drag.id) : -1
  const shown = drag && fromIdx >= 0 ? moveItem(players, fromIdx, drag.to) : players
  return (
    <div ref={rootRef} className={`table-root relative mx-auto aspect-square w-full max-w-[min(94vw,640px,calc(100svh-7rem))] ${onReorder ? 'select-none' : ''} ${className}`}>
      <div className="table-well" aria-hidden="true" />
      <TableChart mood={mood} />
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="table-center flex w-[34%] flex-col items-center text-center">{children}</div>
      </div>
      {players.map((p) => {
        const dragging = drag?.id === p.id
        const slot = seatPos(shown.indexOf(p), n)
        const x = dragging ? drag.x : slot.x
        const y = dragging ? drag.y : slot.y
        const i = players.indexOf(p)
        const selectable = isSelectable ? isSelectable(p) : !!onSeatClick || !!onReorder
        const selected = selectedIds.includes(p.id)
        const badges = badgesFor?.(p) ?? []
        const lit = highlightIds.includes(p.id)
        const active = (!!onSeatClick || !!onReorder) && selectable
        return (
          <button
            key={p.id}
            type="button"
            disabled={!active}
            aria-label={p.name}
            aria-pressed={onSeatClick ? selected : undefined}
            onClick={onReorder ? undefined : () => onSeatClick?.(p)}
            onPointerDown={(e) => down(e, p, i)}
            onPointerMove={move}
            onPointerUp={() => up(p)}
            onPointerCancel={() => { dragRef.current = null; setDrag(null) }}
            className={`absolute flex w-[22%] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[0.5cqw] ${
              dragging ? 'z-20 scale-110 cursor-grabbing' : 'transition-[left,top] duration-150 ease-out'
            } ${(onSeatClick || onReorder) && !selectable ? 'opacity-40' : ''} ${
              onReorder ? 'cursor-grab' : onSeatClick && selectable ? 'cursor-pointer active:scale-95' : 'cursor-default'
            }`}
            style={{ left: `${x}%`, top: `${y}%`, touchAction: onReorder ? 'none' : undefined }}
          >
            <span className={`relative rounded-full ${selected ? `ring-[3px] ring-accent ${calmSelection ? '' : 'glow'}` : lit ? 'ring-2 ring-accent/70' : ''}`}>
              <RoleToken roleId={p.roleId} faction={p.faction} hidden={!showRoles} dead={!p.alive} size={0} className="seat-token block" />
              {/* Jetons de rappel : à cheval sur le bord supérieur du jeton, dans l'emprise du siège (aucun chevauchement de voisin). */}
              {remindersFor?.(p).slice(0, 4).map((r, k) => {
                const deg = [-130, -50, -90, -170][k]! * (Math.PI / 180)
                return (
                  <span key={`r${k}`} className="reminder-disc" data-tone={r.tone} title={`${getRole(r.roleId)?.name ?? ''} : ${r.label}`}
                    style={{ left: `${50 + 50 * Math.cos(deg)}%`, top: `${50 + 50 * Math.sin(deg)}%` }}>
                    {roleArt(r.roleId) && <img src={roleArt(r.roleId)} alt={r.label} />}
                  </span>
                )
              })}
              {!p.alive && p.ghostVote && (
                <span title="Vote fantôme disponible" className="reminder-chip absolute -left-1 -top-1 !h-6 !w-6">
                  <img src={art('vote')} alt="Vote fantôme disponible" />
                </span>
              )}
              {badges.map((b, k) => (
                <span
                  key={k}
                  className={`absolute flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold shadow ${TONE[b.tone ?? 'gold']}`}
                  style={{ right: -4, top: -4 + k * 20 }}
                >
                  {b.art && art(b.art) ? <img src={art(b.art)} alt="" className="h-4 w-4 object-contain" /> : b.text}
                </span>
              ))}
            </span>
            <span className={`seat-name ${p.alive ? '' : 'seat-name-dead'}`}>{p.name}</span>
            {showRoles && p.roleId && (
              <span className={`seat-role ${p.faction === 'cultist' ? 'seat-role-cult' : ''} ${p.alive ? '' : 'opacity-60'}`}>{getRole(p.roleId)?.name}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Sélecteur de cibles sur la table. `candidates` = joueurs éligibles ; les autres sont grisés.
 * On désigne la personne là où elle est assise, au lieu d'une liste de boutons.
 */
export function TargetPicker({
  candidates, value, max, onChange, disabled = false, showRole = true, highlightIds, className, children,
}: {
  candidates: Player[]
  value: string[]
  max: number
  onChange: (ids: string[]) => void
  disabled?: boolean
  showRole?: boolean
  highlightIds?: string[]
  className?: string
  children?: ReactNode
}) {
  const players = useGameStore((s) => s.game?.players) ?? []
  const ok = new Set(candidates.map((c) => c.id))
  function toggle(p: Player) {
    if (value.includes(p.id)) onChange(value.filter((v) => v !== p.id))
    else if (max === 1) onChange([p.id])
    else onChange([...value, p.id].slice(-max))
  }
  return (
    <CircleTable
      players={players}
      showRoles={showRole}
      selectedIds={value}
      highlightIds={highlightIds}
      className={className}
      isSelectable={(p) => !disabled && ok.has(p.id)}
      onSeatClick={toggle}
      badgesFor={(p) => (value.includes(p.id) && max > 1 ? [{ text: String(value.indexOf(p.id) + 1) }] : [])}
    >
      {children}
    </CircleTable>
  )
}
