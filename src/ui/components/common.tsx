import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'
import type { Game, Player, ScriptId } from '@/domain/types'
import { getRole } from '@/domain/catalog'
import { useGameStore } from '@/state/store'
import { moodOf } from '@/ui/mood'

export { TargetPicker } from './CircleTable'

type Tone = 'default' | 'public' | 'secret' | 'warn'

/** Carte de contenu. `public` = proclamation sur parchemin (à dire à voix haute) ; `secret` = à garder pour le MJ. */
export function Card({ title, children, tone = 'default', className = '' }: { title?: ReactNode; children: ReactNode; tone?: Tone; className?: string }) {
  const toneClass: Record<Tone, string> = {
    default: 'panel bg-surface-1/80',
    public: 'parchment',
    secret: 'panel border-evil/50 bg-evil-bg/40',
    warn: 'panel border-warn/60 bg-warn/10',
  }
  return (
    <section className={`screen-enter p-4 ${toneClass[tone]} ${className}`}>
      {title && (
        <h2 className={`font-caps mb-2 text-base ${tone === 'public' ? 'text-ink-2' : 'text-accent'}`}>
          {title}
        </h2>
      )}
      {children}
    </section>
  )
}

/** Titre de scène : ce que le MJ doit lire en premier sur chaque écran. */
export function SceneTitle({ title, hint }: { icon?: string; title: ReactNode; hint?: ReactNode }) {
  return (
    <header className="screen-enter flex flex-col items-center text-center">
      <h1 className="font-display text-4xl leading-tight">{title}</h1>
      {hint && <p className="mt-1 max-w-md text-sm italic text-ink-1">{hint}</p>}
    </header>
  )
}

/** Proclamation publique : texte que le MJ doit annoncer tel quel. */
export function Proclamation({ children, hint }: { icon?: string; children: ReactNode; hint?: string }) {
  return (
    <section className="parchment screen-enter flex flex-col items-center gap-2 px-5 py-6 text-center">
      <p className="font-caps text-xs text-ink-2">À annoncer à voix haute</p>
      <p className="font-display text-3xl leading-snug">{children}</p>
      {hint && <p className="text-xs italic text-ink-2">{hint}</p>}
    </section>
  )
}

export function FactionBadge({ faction }: { faction: Player['faction'] }) {
  if (!faction) return null
  return (
    <span className={`font-caps inline-flex items-center gap-1 text-xs ${faction === 'cultist' ? 'text-evil' : 'text-good'}`}>
      {faction === 'cultist' ? 'Cultiste' : 'Investigateur'}
    </span>
  )
}

export function Chip({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'gold' }) {
  return (
    <span className={`rounded-sm border px-2 py-0.5 text-xs ${tone === 'gold' ? 'border-accent/70 text-accent' : 'border-border text-ink-1'}`}>
      {children}
    </span>
  )
}

export function Ornament({ children }: { children: ReactNode }) {
  return <p className="ornament font-caps text-xs">{children}</p>
}

export function playerLabel(p: Player): string {
  return `${p.name} · ${getRole(p.roleId)?.name ?? '—'}`
}

export function powerLeft(p: Player): string {
  return p.usesRemaining === null ? '∞' : String(p.usesRemaining)
}

export function livingCounts(game: Game): { investigators: number; cultists: number } {
  return {
    investigators: game.players.filter((p) => p.alive && p.faction === 'investigator').length,
    cultists: game.players.filter((p) => p.alive && p.faction === 'cultist').length,
  }
}

/** Actions principales de l'écran, toujours visibles. Les écrans qui l'utilisent réservent la place avec `pb-24`. */
export function ActionBar({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface-0/92 px-4 py-3 backdrop-blur">
      <div className={`mx-auto flex items-center gap-2 ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}>{children}</div>
    </div>
  )
}

/** Fenêtre modale plein écran sur mobile. */
export function Modal({ title, onClose, children, scenario }: { title: string; onClose: () => void; children: ReactNode; scenario?: ScriptId }) {
  // Portail vers <body> : un ancêtre animé ou filtré ne peut plus confiner la fenêtre ni passer par-dessus.
  // Hors de la scène, elle reprend l'ambiance (nuit / jour) explicitement.
  const mood = useGameStore((st) => moodOf(st.game))
  return createPortal(
    // text-ink-0 : hors de .scene, le texte héritait du noir par défaut (illisible la nuit).
    <div data-mood={mood} data-scenario={scenario} className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 text-ink-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose} role="dialog" aria-label={title}>
      <div className="panel screen-enter max-h-[92vh] w-full max-w-lg overflow-y-auto bg-surface-1 px-4 pb-4" onClick={(e) => e.stopPropagation()}>
        {/* En-tête épinglé : le bouton Fermer reste visible quand on fait défiler une longue liste. */}
        <div className="sticky top-0 z-20 -mx-4 mb-3 flex items-center justify-between gap-2 border-b border-border bg-surface-1 px-4 py-3">
          <h2 className="font-display text-2xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer"
            className="relative z-10 flex shrink-0 items-center gap-1.5 rounded-[3px] border border-accent/60 px-3 py-1.5 font-caps text-sm text-ink-0 hover:bg-accent/15">
            <span aria-hidden="true" className="text-base leading-none">✕</span> Fermer
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
