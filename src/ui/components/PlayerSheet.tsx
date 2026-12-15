import { getRole } from '@/domain/catalog'
import type { Player } from '@/domain/types'
import { useGameStore } from '@/state/store'
import { FactionBadge, Modal, powerLeft } from './common'
import { stateLabels } from './Panels'
import { RoleCard } from './RoleCard'
import { RoleToken } from './RoleToken'

/** Fiche d'un joueur ouverte au clic sur un siège du grimoire. */
export function PlayerSheet({ player, onClose }: { player: Player; onClose: () => void }) {
  const game = useGameStore((s) => s.game)!
  const role = getRole(player.roleId)
  const status = player.alive
    ? 'Vivant'
    : player.deathCause === 'execution'
      ? `Exécuté au jour ${player.deathDay}`
      : `Tué la nuit ${player.deathNight}`
  const states = stateLabels(game, player)
  return (
    <Modal title={player.name} onClose={onClose}>
      <div className="mb-3 flex items-center gap-3">
        <RoleToken roleId={player.roleId} faction={player.faction} dead={!player.alive} size={64} className="text-xl" />
        <div className="space-y-1">
          <FactionBadge faction={player.faction} />
          <p className="text-sm">{status}</p>
          <p className="text-xs text-ink-2">
            {role?.maxUses ? `Usages restants : ${powerLeft(player)} · ` : ''}
            {player.alive ? 'vote fantôme en réserve' : player.ghostVote ? 'vote fantôme DISPONIBLE' : 'vote fantôme utilisé'}
          </p>
          {states.map((s) => <p key={s} className="text-xs font-semibold text-warn">{s}</p>)}
        </div>
      </div>
      {role && <RoleCard role={role} compact showReminder />}
    </Modal>
  )
}
