import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ARKHAM_ROLES, getRole } from '@/domain/catalog'
import { nameOf } from '@/domain/engine'
import type { Game, Player, StepRecord } from '@/domain/types'
import { Button } from './Button'
import { CircleTable } from './CircleTable'
import { RoleToken } from './RoleToken'

/**
 * Écrans montrés AUX JOUEURS (tablette tendue la nuit). Règle absolue : rien que le joueur ne sache déjà,
 * à part la réponse qui lui revient. Pas de rôle d'autrui, pas d'état (Folie, protection…), pas de compteur.
 * La séquence est toujours la même, que le joueur soit fou, entravé ou non.
 */
export function PlayerScreen({ label, children, onTap, wide = false }: { label: string; children: ReactNode; onTap?: () => void; wide?: boolean }) {
  // Portail vers <body> : aucun ancêtre animé ne peut le confiner, et rien de l'écran du MJ ne reste visible.
  return createPortal(
    <div className="fixed inset-0 z-[70] overflow-y-auto" role="dialog" aria-modal="true" aria-label={label} onClick={onTap}>
      {/* .scene impose position: relative : le décor vit dans un calque intérieur, le conteneur fixe reste plein écran. */}
      <div data-mood="night" className="scene flex min-h-full flex-col items-center px-5 py-8 text-center">
        <div className={`my-auto flex w-full flex-col items-center gap-5 ${wide ? 'max-w-xl md:landscape:max-w-6xl' : 'max-w-xl'}`}>{children}</div>
      </div>
    </div>,
    document.body,
  )
}

/** Le joueur choisit lui-même ses cibles sur la table (noms seulement). */
export function PlayerChoice({
  player, prompt, candidates, players, value, max, onChange, onConfirm, onPass,
}: {
  player: Player
  prompt: string
  candidates: Player[]
  players: Player[]
  value: string[]
  max: number
  onChange: (ids: string[]) => void
  onConfirm: () => void
  /** Pouvoir facultatif : le joueur peut ne rien faire cette nuit. */
  onPass?: () => void
}) {
  const role = getRole(player.roleId)!
  const ok = new Set(candidates.map((c) => c.id))
  function toggle(p: Player) {
    if (value.includes(p.id)) onChange(value.filter((v) => v !== p.id))
    else if (max === 1) onChange([p.id])
    else onChange([...value, p.id].slice(-max))
  }
  return (
    <PlayerScreen label={`Choix de ${player.name}`} wide>
      {/* Debout : tout en colonne. À l'horizontale (tablette) : le pouvoir et le bouton à gauche, la table à droite,
          à la hauteur de l'écran : le joueur choisit et confirme sans faire défiler. */}
      <div className="grid w-full justify-items-center gap-5 md:landscape:grid-cols-[minmax(0,1fr)_auto] md:landscape:grid-rows-[1fr_auto] md:landscape:items-center md:landscape:gap-x-12">
        <div className="flex w-full flex-col items-center gap-5 md:landscape:self-end">
          <RoleToken roleId={player.roleId} faction={player.faction} size={96} />
          <div>
            <p className="font-caps text-sm text-ink-2">{player.name}, tu es</p>
            <h1 className="font-display text-5xl leading-tight">{role.name}</h1>
          </div>
          {/* Rappel du pouvoir, en grand : le joueur le relit avant de choisir. */}
          <p className="w-full rounded-[3px] border border-accent/40 bg-surface-2/70 px-4 py-3 text-lg leading-snug text-ink-0">{role.description}</p>
          <p className="parchment font-display w-full px-4 py-3 text-2xl leading-snug">{prompt}</p>
        </div>
        <CircleTable players={players} showRoles={false} selectedIds={value} isSelectable={(p) => ok.has(p.id)} onSeatClick={toggle}
          className="md:landscape:col-start-2 md:landscape:row-span-2 md:landscape:row-start-1 md:landscape:w-[min(640px,52vw,calc(100svh-4rem))] md:landscape:max-w-none"
          badgesFor={(p) => (value.includes(p.id) && max > 1 ? [{ text: String(value.indexOf(p.id) + 1) }] : [])}>
          <span className="font-caps text-[max(11px,2.6cqw)] text-ink-1">{max > 1 ? `${value.length} / ${max}` : 'Touchez un joueur'}</span>
        </CircleTable>
        <div className="flex w-full flex-col gap-3 md:landscape:self-start">
          <Button variant="primary" className="w-full" disabled={value.length !== max} onClick={onConfirm}>Confirmer mon choix</Button>
          {onPass && <Button variant="ghost" className="w-full" onClick={onPass}>Ne rien faire cette nuit</Button>}
        </div>
      </div>
    </PlayerScreen>
  )
}

const HOLD_MS = 600

/** Bouton réservé au MJ : il n'agit qu'après un appui maintenu (un toucher accidentel ne fait rien). */
export function HoldButton({ label, onDone, className = '' }: { label: string; onDone: () => void; className?: string }) {
  const [holding, setHolding] = useState(false)
  const timer = useRef<number | null>(null)
  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    setHolding(false)
  }
  const start = (e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    stop()
    setHolding(true)
    timer.current = window.setTimeout(() => { timer.current = null; setHolding(false); onDone() }, HOLD_MS)
  }
  useEffect(() => stop, [])
  return (
    <button type="button" aria-label={`${label} (maintenir appuyé)`}
      onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}
      className={`hold-unlock select-none rounded-[3px] border border-border px-5 py-3 font-caps text-sm text-ink-2 ${className}`}
      data-holding={holding || undefined} style={{ ['--hold-ms' as string]: `${HOLD_MS}ms`, touchAction: 'none' }}>
      <span className="relative z-10">{label}</span>
    </button>
  )
}

/**
 * Écran tampon après TOUT écran joueur : identique pour tous, quel que soit ce qui vient d'être montré.
 * Seul un appui maintenu (geste délibéré du MJ) rend la main : un toucher accidentel du joueur ne révèle
 * jamais l'écran du MJ qui suit.
 */
export function HandBack({ onResume }: { onResume: () => void }) {
  return (
    <PlayerScreen label="Rendre la tablette">
      <p className="font-caps text-xs text-ink-2">La page se referme</p>
      <p className="font-display text-6xl">C’est terminé pour toi</p>
      <p className="text-lg text-ink-1">Ferme les yeux et rends la tablette au meneur de jeu.</p>
      <HoldButton className="mt-8" label="MJ · maintenir pour reprendre" onDone={onResume} />
    </PlayerScreen>
  )
}

/** Formulation lisible par le joueur de la réponse enregistrée. */
export function answerFor(game: Game, rec: StepRecord): { question: string; answer: string; roleId?: string } {
  const g = rec.given ?? '—'
  const t = rec.targetIds.map((id) => nameOf(game, id))
  if (g === 'rien') return { question: 'Cette nuit', answer: 'Rien.' }
  if (rec.kind === 'vow_wake') {
    const [who, role] = g.split(' : ')
    return { question: `Le Voué te livre ${who ?? '—'}, qui est`, answer: role ?? g, roleId: getRoleIdByName(role ?? '') }
  }
  switch (rec.roleId) {
    case 'armitage': return { question: `${t[0]} et ${t[1]}`, answer: g === 'OUI' ? 'Même camp' : 'Camps différents' }
    case 'ammi': return { question: `Un membre du Culte est-il voisin de ${t[0]} ?`, answer: g }
    case 'ammi_ancre': return { question: `Un membre du Culte est-il voisin de la place de ${t[0]} ?`, answer: g }
    case 'peaslee': return { question: `${t[0]} a ciblé cette nuit`, answer: g === 'personne' ? 'Personne' : g }
    case 'willett': return { question: `${t[0]} est-il frappé de Folie ?`, answer: g }
    case 'wilmarth': return { question: `${t[0]} était`, answer: g, roleId: getRoleIdByName(g) }
    case 'angell': return { question: 'N’appartiennent pas au Culte', answer: g }
    case 'dyer': return { question: `Parmi ${t.join(', ')}, membres du Culte`, answer: g }
    case 'west': return { question: 'Un joueur a-t-il été assassiné cette nuit ?', answer: g }
    case 'munoz': return { question: `${t[0]} est`, answer: g }
    case 'suydam': return { question: `${t[0]} est`, answer: g, roleId: getRoleIdByName(g) }
    default: return { question: '', answer: g }
  }
}

function getRoleIdByName(name: string): string | undefined {
  return ARKHAM_ROLES.find((r) => r.name === name)?.id
}

/** La réponse, en grand. Toucher l'écran la masque. */
export function PlayerAnswer({ game, record, onHide }: { game: Game; record: StepRecord; onHide: () => void }) {
  const a = answerFor(game, record)
  return (
    <PlayerScreen label="Réponse du meneur de jeu" onTap={onHide}>
      <p className="font-caps text-sm text-ink-2">{nameOf(game, record.playerId)}</p>
      {a.question && <p className="font-display text-2xl text-ink-1">{a.question}</p>}
      {a.roleId && <RoleToken roleId={a.roleId} size={110} />}
      <p className="parchment font-display w-full px-6 py-6 text-5xl leading-tight">{a.answer}</p>
      <p className="text-xs text-ink-2">Touchez l’écran pour masquer</p>
    </PlayerScreen>
  )
}

function CultMember({ p }: { p: Player }) {
  return (
    <div className="flex items-center gap-3 rounded-[3px] border border-evil/50 bg-evil-bg/60 px-4 py-3 text-left">
      <RoleToken roleId={p.roleId} faction="cultist" size={52} />
      <div>
        <p className="font-display text-2xl">{p.name}</p>
        <p className="text-sm text-ink-1">{getRole(p.roleId)?.name}</p>
      </div>
    </div>
  )
}

/** Nuit 1, réveil 1 : les Servants apprennent qui est leur Grand Prêtre (et se voient entre eux). Toucher masque. */
export function ServantReveal({ game, onHide }: { game: Game; onHide: () => void }) {
  const cult = game.players.filter((p) => p.faction === 'cultist')
  const priest = cult.find((p) => getRole(p.roleId)?.category === 'priest')
  const servants = cult.filter((p) => p !== priest)
  return (
    <PlayerScreen label="Les Servants du Culte" onTap={onHide}>
      <p className="font-caps text-xs text-ink-2">Pour les Servants seuls</p>
      <p className="font-display text-6xl">Vous servez le Culte</p>
      <p className="font-caps text-sm text-ink-2">Votre Grand Prêtre</p>
      {priest && <div className="w-full"><CultMember p={priest} /></div>}
      {servants.length > 1 && (
        <>
          <p className="font-caps text-sm text-ink-2">Les Servants</p>
          <div className="flex w-full flex-col gap-3">{servants.map((c) => <CultMember key={c.id} p={c} />)}</div>
        </>
      )}
      <p className="text-xs text-ink-2">Touchez l’écran pour masquer</p>
    </PlayerScreen>
  )
}

/** Nuit 1, réveil 2 : le Grand Prêtre apprend qui sont ses Servants, puis voit ses bluffs. */
export function PriestReveal({ game, onNext }: { game: Game; onNext: () => void }) {
  const cult = game.players.filter((p) => p.faction === 'cultist')
  const servants = cult.filter((p) => getRole(p.roleId)?.category !== 'priest')
  return (
    <PlayerScreen label="Le Grand Prêtre">
      <p className="font-caps text-xs text-ink-2">Pour le Grand Prêtre seul</p>
      <p className="font-display text-6xl">Tu es le Grand Prêtre</p>
      <p className="font-caps text-sm text-ink-2">{servants.length > 1 ? 'Tes Servants' : 'Ton Servant'}</p>
      <div className="flex w-full flex-col gap-3">{servants.map((c) => <CultMember key={c.id} p={c} />)}</div>
      <Button variant="primary" className="w-full" onClick={onNext}>Suivant : tes bluffs</Button>
    </PlayerScreen>
  )
}

export function BluffReveal({ game, onHide }: { game: Game; onHide: () => void }) {
  return (
    <PlayerScreen label="Bluffs du Grand Prêtre" onTap={onHide}>
      <p className="font-caps text-sm text-ink-2">Pour le Grand Prêtre</p>
      <p className="font-display text-3xl">Ces Investigateurs ne sont pas en jeu</p>
      <div className="flex flex-wrap justify-center gap-4">
        {game.bluffs.map((b) => (
          <div key={b} className="flex flex-col items-center gap-2 rounded-[3px] border border-accent/50 bg-accent/10 px-5 py-4">
            <RoleToken roleId={b} faction="investigator" size={72} />
            <p className="font-display text-xl">{getRole(b)?.name}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-ink-2">Touchez l’écran pour masquer</p>
    </PlayerScreen>
  )
}
