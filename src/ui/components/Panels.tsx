import { useState } from 'react'
import { getRole } from '@/domain/catalog'
import { apparentFaction, executionThreshold, isMad } from '@/domain/engine'
import type { Game, Player } from '@/domain/types'
import { useGameStore } from '@/state/store'
import { CircleTable } from './CircleTable'
import { PlayerSheet } from './PlayerSheet'
import { livingCounts } from './common'
import { roleArt } from '@/ui/art'
import { InteriorIllustration } from './InteriorIllustration'

const current = (game: Game, mark: { playerId: string; night: number } | null | undefined, p: Player) =>
  !!mark && mark.playerId === p.id && mark.night === game.nightNumber

/** Effet en cours dont la source est encore en vie (les effets cessent si leur source meurt). */
function live(game: Game, mark: { playerId: string; night: number } | null | undefined, p: Player, roleId: string) {
  return current(game, mark, p) && game.players.some((x) => x.roleId === roleId && x.alive)
}

/** Jeton de rappel, façon grimoire de BotC : l'emblème du rôle qui a agi, et un mot. */
export interface Reminder { roleId: string; label: string; tone: 'good' | 'evil' | 'neutral' }

/** Tous les effets en cours sur un joueur, pour que le MJ suive la partie d'un coup d'œil. */
export function reminders(game: Game, p: Player): Reminder[] {
  const out: Reminder[] = []
  if (!p.alive) return out
  if (import.meta.env.DEV && window.location.search.includes('demoReminders')) {
    return [{ roleId: 'keziah', label: 'Paraît Inv.', tone: 'evil' }, { roleId: 'zann', label: 'Protégé', tone: 'good' }]
  }
  const n = game.night
  if (isMad(game, p.id)) out.push({ roleId: game.folie!.byRoleId, label: 'Folie', tone: 'evil' })
  if (n?.protectedId === p.id) out.push({ roleId: 'zann', label: 'Protégé', tone: 'good' })
  if (current(game, game.custody, p)) out.push({ roleId: 'legrasse', label: 'Garde à vue', tone: 'good' })
  if (n?.danforthPair?.includes(p.id)) out.push({ roleId: 'danforth', label: 'Leurre', tone: 'good' })
  if (live(game, game.cover, p, 'keziah')) out.push({ roleId: 'keziah', label: 'Paraît Inv.', tone: 'evil' })
  if (live(game, game.curse, p, 'olmstead')) out.push({ roleId: 'olmstead', label: 'Paraît Culte', tone: 'neutral' })
  if (live(game, game.disguise, p, 'nyarla')) out.push({ roleId: 'nyarla', label: 'Paraît Culte', tone: 'evil' })
  if (p.roleId === 'nyarla' && game.disguise && game.disguise.night === game.nightNumber) out.push({ roleId: 'nyarla', label: 'Paraît Inv.', tone: 'evil' })
  if (live(game, game.hypnosis, p, 'asenath')) out.push({ roleId: 'asenath', label: 'Hypnotisé', tone: 'evil' })
  if (live(game, game.bond, p, 'derby')) out.push({ roleId: 'derby', label: 'Lié', tone: 'neutral' })
  if (game.anchor?.targetId === p.id && game.players.some((x) => x.roleId === 'ammi_ancre' && x.alive)) out.push({ roleId: 'ammi_ancre', label: 'Ancre', tone: 'good' })
  if (live(game, game.justice, p, 'justicier')) out.push({ roleId: 'justicier', label: 'Désigné', tone: 'good' })
  return out
}

/** Liste lisible des effets en cours, sous la table (les pastilles n'ont pas la place d'un texte). */
export function EffectsList({ game }: { game: Game }) {
  const rows = game.players.flatMap((p) => reminders(game, p).map((r) => ({ p, r })))
  if (!rows.length) return null
  return (
    <div className="mt-2 rounded-[3px] border border-border bg-surface-2/60 p-2.5">
      <p className="font-caps mb-1.5 text-xs text-ink-2">Effets en cours · MJ uniquement</p>
      <ul className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        {rows.map(({ p, r }, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="reminder-chip" data-tone={r.tone}>{roleArt(r.roleId) && <img src={roleArt(r.roleId)} alt="" />}</span>
            <span><span className="font-semibold">{p.name}</span> · {r.label} <span className="text-ink-2">({getRole(r.roleId)?.name})</span></span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function stateLabels(game: Game, p: Player): string[] {
  const out: string[] = []
  if (!p.alive) return out
  if (isMad(game, p.id)) out.push('Frappé de Folie jusqu’à la nuit suivante')
  if (game.night?.protectedId === p.id) out.push('Protégé par le Veilleur cette nuit')
  if (current(game, game.custody, p)) out.push(`En garde à vue (nuit ${game.custody!.night})`)
  const seen = apparentFaction(game, p.id)
  if (seen !== p.faction) out.push(`Apparaît ${seen === 'cultist' ? 'membre du Culte' : 'Investigateur'} aux détections de camp`)
  // La Sorcière peut choisir un Investigateur : sans effet visible, mais le MJ doit voir son choix comme sur la table.
  else if (live(game, game.cover, p, 'keziah')) out.push('Choisi par la Sorcière : sans effet, il apparaît déjà Investigateur')
  if (current(game, game.hypnosis, p)) out.push('Hypnotisé : survivrait à son exécution demain')
  if (current(game, game.bond, p)) out.push('Le Lié mourra avec lui s’il est exécuté demain')
  if (game.night?.danforthPair?.includes(p.id)) out.push('Couplé par le Leurre : un meurtre visant l’un frappe l’autre')
  if (game.anchor?.targetId === p.id) out.push('Place observée par le Témoin ancré')
  if (current(game, game.justice, p)) out.push('Désigné par le Justicier')
  return out
}

/** Le grimoire : la table complète, rôles et états visibles (MJ uniquement). Clic sur un siège = fiche. */
export function Grimoire({ showRoles = true, illustrated = false }: { showRoles?: boolean; illustrated?: boolean }) {
  const game = useGameStore((s) => s.game)!
  const [open, setOpen] = useState<Player | null>(null)
  const c = livingCounts(game)
  const living = game.players.filter((p) => p.alive).length
  const current = open ? game.players.find((p) => p.id === open.id) ?? null : null
  return (
    <>
      <CircleTable players={game.players} showRoles={showRoles} onSeatClick={showRoles ? setOpen : undefined} isSelectable={() => showRoles} remindersFor={(p) => (showRoles ? reminders(game, p) : [])}>
        {showRoles ? (
          <p className="font-caps mt-[1cqw] text-[max(11px,2.6cqw)] text-ink-1">
            <span className="text-good">{c.investigators} Inv.</span> · <span className="text-evil">{c.cultists} Culte</span>
          </p>
        ) : (
          // Vue publique : seulement ce que la table sait déjà (vivants, seuil d'exécution). Aucun camp.
          <div className="text-center not-italic">
            {illustrated && <InteriorIllustration subject="skyline" />}
            <p className="font-display text-[max(30px,8cqw)] leading-none text-ink-0">{living} <span className="font-book text-[0.55em] italic">vivants</span></p>
            <p className="font-book mt-[1.2cqw] text-[max(14px,3.1cqw)] italic text-ink-1">il faut {executionThreshold(living)} voix pour exécuter</p>
          </div>
        )}
      </CircleTable>
      {showRoles && <EffectsList game={game} />}
      {current && <PlayerSheet player={current} onClose={() => setOpen(null)} />}
    </>
  )
}

function status(p: Player): string {
  if (p.alive) return 'Vivant'
  if (p.deathCause === 'execution') return `Exécuté (J${p.deathDay})`
  if (p.deathCause === 'exorcisme') return `Exorcisé (J${p.deathDay})`
  if (p.deathCause === 'lien') return `Mort avec son lien (J${p.deathDay})`
  return `Tué (N${p.deathNight})`
}

export function PlayersPanel() {
  const game = useGameStore((s) => s.game)!
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="font-caps text-xs text-ink-2">
          <tr><th className="py-1 pr-3">Joueur</th><th className="pr-3">Personnage</th><th className="pr-3">Statut</th><th className="pr-3">États</th><th>Vote fantôme</th></tr>
        </thead>
        <tbody>
          {game.players.map((p) => (
            <tr key={p.id} className={`border-t border-border ${p.alive ? '' : 'text-ink-2'}`}>
              <td className="py-1.5 pr-3 font-medium">{p.name}</td>
              <td className={`pr-3 ${p.faction === 'cultist' ? 'text-evil' : 'text-good'}`}>{getRole(p.roleId)?.name ?? '—'}</td>
              <td className="pr-3">{status(p)}</td>
              <td className="pr-3 text-xs">{stateLabels(game, p).join(' · ') || '—'}</td>
              <td>{p.alive ? '—' : p.ghostVote ? 'DISPONIBLE' : 'utilisé'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function JournalPanel() {
  const game = useGameStore((s) => s.game)!
  return (
    <ol className="divide-y divide-border/50 text-sm">
      {game.log.length === 0 && <li className="text-ink-2">Journal vide.</li>}
      {game.log.map((l) => (
        <li key={l.id} className="py-1">
          <span className="text-ink-2">[N{l.night}/J{l.day}]</span> {l.text}
        </li>
      ))}
    </ol>
  )
}
