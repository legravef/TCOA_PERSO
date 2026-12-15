import { InteriorIllustration } from '@/ui/components/InteriorIllustration'
import { PROLOGUE } from '@/ui/lore'
import { useState } from 'react'
import { Button } from '@/ui/components/Button'
import { CATEGORIES, CATEGORY_LABEL, CATEGORY_PLURAL, DISTRIBUTION, PLAYER_COUNTS, PRESETS, ROLES, SCRIPTS, applyVariants, factionOfCategory, getRole, getScript, getVariant, isPlayerCount, presetOf, switchVariants } from '@/domain/catalog'
import {
  absentInvestigators, assignRoles, blankPlayer, checkComposition, countByCategory, randomBluffs, randomComposition,
  setBluffs, setPlayers, setScript, setVariants, startGame, validateSetup,
} from '@/domain/engine'
import type { Player } from '@/domain/types'
import type { ScriptTable } from '@/domain/catalog'
import { useGameStore } from '@/state/store'
import { Card, Chip, FactionBadge, Modal, Ornament, SceneTitle } from '@/ui/components/common'
import { CircleTable, moveItem } from '@/ui/components/CircleTable'
import { RoleCard, TYPE_LABEL } from '@/ui/components/RoleCard'
import { RoleToken } from '@/ui/components/RoleToken'
import { HandBack, HoldButton, PlayerScreen } from '@/ui/components/PlayerView'

type SubStep = 'players' | 'cast' | 'assign' | 'reveal' | 'start'
const STEPS: { id: SubStep; label: string }[] = [
  { id: 'players', label: 'Joueurs' },
  { id: 'cast', label: 'Composition' },
  { id: 'assign', label: 'Attribution' },
  { id: 'reveal', label: 'Révélation' },
  { id: 'start', label: 'Départ' },
]

function shuffled<T>(list: T[]): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/* ---------- 1 · joueurs ---------- */
function PlayersStep({ onNext }: { onNext: () => void }) {
  const game = useGameStore((s) => s.game)!
  const apply = useGameStore((s) => s.apply)
  const [count, setCount] = useState<number>(isPlayerCount(game.players.length) ? game.players.length : 7)
  const [names, setNames] = useState<string[]>(() => Array.from({ length: PLAYER_COUNTS.at(-1)! }, (_, i) => game.players[i]?.name ?? ''))
  const [picked, setPicked] = useState<number | null>(null)
  const shown = names.slice(0, count)
  // Les sièges gardent leur identité (s0, s1…) quand on les déplace : le glisser reste fluide.
  const [ids, setIds] = useState<string[]>(() => names.map((_, i) => `s${i}`))
  const seats = shown.map((n, i) => blankPlayer(n.trim() || `Joueur ${i + 1}`, i, ids[i]!))
  function reorder(from: number, to: number) {
    setPicked(null)
    setNames([...moveItem(shown, from, to), ...names.slice(count)])
    setIds([...moveItem(ids.slice(0, count), from, to), ...ids.slice(count)])
  }
  function swap(i: number) {
    if (picked === null) { setPicked(i); return }
    if (picked !== i) {
      const sw = <T,>(l: T[]) => l.map((x, k) => (k === i ? l[picked]! : k === picked ? l[i]! : x))
      setNames(sw(names))
      setIds(sw(ids))
    }
    setPicked(null)
  }
  return (
    <Card title="Qui s'assoit à la table ?">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-ink-2">Nombre de joueurs (hors MJ) :</span>
        {PLAYER_COUNTS.map((n) => (
          <Button key={n} variant={count === n ? 'primary' : 'secondary'} className="px-3 py-1.5 text-sm" aria-pressed={count === n} onClick={() => { setCount(n); setPicked(null) }}>{n}</Button>
        ))}
      </div>
      <p className="mb-3 text-sm text-ink-2">
        Saisissez les noms, puis placez chacun comme à la vraie table : les voisins comptent (Témoin).
        Glissez un joueur vers une autre place, ou touchez deux joueurs pour les échanger.
      </p>
      <CircleTable players={seats} showRoles={false} className="mb-4 max-w-[340px]"
        selectedIds={picked === null ? [] : [ids[picked]!]} onReorder={reorder} onSeatClick={(p) => swap(ids.indexOf(p.id))}>
        <span className="font-display text-2xl text-ink-1">{seats.length} places</span>
      </CircleTable>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {shown.map((n, i) => (
          <input key={i} value={n} placeholder={`Joueur ${i + 1}`} className="field" aria-label={`Nom du joueur ${i + 1}`}
            onChange={(e) => setNames(names.map((x, k) => (k === i ? e.target.value : x)))} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setNames(names.map((n, i) => n.trim() || `Joueur ${i + 1}`))}>Compléter les vides</Button>
        <Button variant="primary" className="ml-auto" onClick={() => { if (apply((g) => setPlayers(g, shown))) onNext() }}>
          Valider les {count} joueurs →
        </Button>
      </div>
    </Card>
  )
}

/** La table toute faite qui correspond exactement à cette composition, s'il y en a une. */
function tableOf(cast: string[], players: number, scriptId: string | null | undefined, variants: readonly string[]) {
  const key = [...cast].sort().join()
  return getScript(scriptId)?.tables?.find((t) => t.players === players && [...applyVariants(t.roles, variants)].sort().join() === key)
}

/** Carte d'une table toute faite : nom, nombre de joueurs conseillé, description. */
function TableCard({ table, on, muted = false, onPick }: { table: ScriptTable; on: boolean; muted?: boolean; onPick: () => void }) {
  const [lo, hi] = table.ideal ?? [table.players, table.players]
  return (
    <button type="button" aria-pressed={on} onClick={onPick}
      className={`rounded-[3px] border p-2.5 text-left transition ${on ? 'border-accent bg-accent/15 ring-1 ring-accent' : `border-border bg-surface-2 hover:border-accent/60 ${muted ? 'opacity-75' : ''}`}`}>
      <span className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="font-display text-lg">{table.label}</span>
        <span className="font-caps text-xs text-accent">{lo === hi ? `${lo} joueurs` : `${lo} à ${hi} joueurs`}</span>
      </span>
      {table.note && <span className="mt-0.5 block text-xs text-ink-2">{table.note}</span>}
    </button>
  )
}

/* ---------- 2 · composition ---------- */
/** Choix du script : liste fermée de personnages connue des joueurs. Seuls les scripts jouables se choisissent. */
function ScriptPicker({ setCast }: { setCast: (c: string[]) => void }) {
  const apply = useGameStore((s) => s.apply)
  const [peek, setPeek] = useState<string | null>(null)
  const peeked = getScript(peek)
  function pick(id: string) {
    setCast([])
    apply((g) => setScript(g, id))
  }
  return (
    <Card title="Quel scénario ?">
      <p className="mb-3 text-sm text-ink-2">
        Un scénario est la liste des 22 personnages possibles. Les joueurs la connaissent ; vous tirez la table dedans, et les bluffs du Grand Prêtre en viennent.
      </p>
      <div className="flex flex-col gap-2">
        {SCRIPTS.map((s) => (
          <div key={s.id} className={`rounded-[3px] border p-3 ${s.playable ? 'border-border bg-surface-2' : 'border-border/50 bg-surface-2/40'}`}>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className={`font-display text-xl ${s.playable ? '' : 'text-ink-2'}`}>{s.label}</span>
              <span className="text-xs italic text-ink-2">{s.english}</span>
              <span className="text-xs text-ink-2">· niveau {s.level}/5 · « {s.question} »</span>
            </div>
            <p className="text-sm text-ink-1">{s.blurb}</p>
            <div className="mt-2 flex gap-2">
              {s.playable
                ? <Button variant="primary" className="px-3 py-1.5 text-sm" onClick={() => pick(s.id)}>Jouer ce scénario</Button>
                : <Chip>En conception</Chip>}
              <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setPeek(s.id)}>Voir les 22 personnages</Button>
            </div>
          </div>
        ))}
      </div>
      {peeked && <ScriptList roleIds={peeked.roles} title={peeked.label} onClose={() => setPeek(null)} />}
    </Card>
  )
}

/** La liste du script, à montrer aux joueurs avant la partie. */
function ScriptList({ roleIds, title, onClose }: { roleIds: string[]; title: string; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      {CATEGORIES.map((cat) => {
        const roles = ROLES.filter((r) => r.category === cat && roleIds.includes(r.id))
        return roles.length === 0 ? null : (
          <div key={cat} className="mb-3">
            <Ornament>{CATEGORY_PLURAL[cat]}</Ornament>
            <ul className="mt-2 space-y-2">
              {roles.map((r) => (
                <li key={r.id} className="flex items-start gap-2 text-sm">
                  <RoleToken roleId={r.id} faction={factionOfCategory(r.category)} size={36} className="shrink-0 text-sm" />
                  <span><span className="font-semibold">{r.name}</span> <span className="text-ink-2">· {r.character}{r.status === 'candidate' ? ' · candidat' : ''}</span><br />{r.description}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </Modal>
  )
}

function CastStep({ cast, setCast, onNext }: { cast: string[]; setCast: (c: string[]) => void; onNext: () => void }) {
  const game = useGameStore((s) => s.game!)
  const apply = useGameStore((s) => s.apply)
  const [showList, setShowList] = useState(false)
  const players = game.players.length
  const script = getScript(game.scriptId)
  const free = !script
  const counts = countByCategory(cast)
  const variants = game.variants ?? []
  const check = checkComposition(cast, players, game.scriptId, variants)
  const dist = DISTRIBUTION[players] ?? []
  const target = dist.find((d) => d.marked === counts.marked) ?? dist[0]
  function toggle(id: string) {
    setCast(cast.includes(id) ? cast.filter((c) => c !== id) : [...cast, id])
  }
  if (!game.scriptId) return <ScriptPicker setCast={setCast} />
  const listIds = script ? applyVariants(script.roles, variants) : ROLES.filter((r) => r.status === 'reference').map((r) => r.id)
  const preset = presetOf(variants)
  const tables = (script?.tables ?? []).filter((c) => c.players === players)
  const fits = (c: ScriptTable) => !!c.ideal && c.ideal[0] <= players && players <= c.ideal[1]
  const advisedTables = tables.filter(fits)
  const otherTables = tables.filter((c) => !fits(c))
  const current = tableOf(cast, players, game.scriptId, variants)?.label
  return (
    <Card title="Quels personnages sont en jeu ?">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Chip tone={free ? 'default' : 'gold'}>{free ? 'Sans scénario' : `${script?.label} · ${listIds.length} personnages`}</Chip>
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => setShowList(true)}>Liste à montrer aux joueurs</Button>
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => { setCast([]); apply((g) => setScript(g, null)) }}>Changer de scénario</Button>
      </div>
      {script?.playable && (
        <div className="mb-3 flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-caps text-xs text-ink-2">Règles</span>
            {PRESETS.map((p) => (
              <button key={p.id} type="button" aria-pressed={preset?.id === p.id}
                className={`rounded-sm border px-2 py-1 text-xs ${preset?.id === p.id ? 'border-accent bg-accent/10 text-accent' : 'border-border text-ink-2'}`}
                onClick={() => { setCast(switchVariants(cast, variants, p.variants)); apply((g) => setVariants(g, p.variants)) }}>
                {p.label}
              </button>
            ))}
          </div>
          {variants.length > 0 && (
            <p className="text-xs text-warn">Variante expérimentale : {variants.map((v) => getVariant(v)?.summary).join(' ')} Annoncez-la aux joueurs et montrez-leur la liste exacte.</p>
          )}
        </div>
      )}
      {showList && <ScriptList roleIds={listIds} title={free ? 'Rôles jouables' : script!.label} onClose={() => setShowList(false)} />}
      <p className="mb-3 text-sm text-ink-2">
        {players} personnages parmi les {listIds.length} du scénario. Les autres restent secrets : le Grand Prêtre en reçoit trois comme bluffs.
      </p>
      {tables.length > 0 && (
        <>
          <Ornament>Tables toutes faites</Ornament>
          <p className="mb-2 mt-2 text-xs text-ink-2">Un toucher remplit la composition ; vous pouvez ensuite la retoucher. Les bluffs conseillés sont proposés au départ.</p>
          <p className="font-caps mb-1.5 text-xs text-accent">Conseillées à {players} joueurs</p>
          <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {advisedTables.map((c) => <TableCard key={c.label} table={c} on={current === c.label} onPick={() => setCast(applyVariants(c.roles, variants))} />)}
          </div>
          {otherTables.length > 0 && (
            <details className="mb-3">
              <summary className="font-caps cursor-pointer text-xs text-ink-2">Autres tables, jouables à {players} joueurs mais pensées pour une autre taille ({otherTables.length})</summary>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {otherTables.map((c) => <TableCard key={c.label} table={c} on={current === c.label} muted onPick={() => setCast(applyVariants(c.roles, variants))} />)}
              </div>
            </details>
          )}
        </>
      )}
      <p className="mb-3 rounded-[3px] border border-warn/40 bg-warn/10 p-2 text-sm text-warn">
        Catalogue V1 : ces tables respectent les garde-fous et ont été passées au simulateur, mais aucune n’a encore été validée en vraie partie.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => setCast(randomComposition(players, Math.random, game.scriptId, variants))}>Au hasard</Button>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {target && CATEGORIES.filter((k) => dist.some((d) => d[k] > 0)).map((k) => (
          <Chip key={k} tone={counts[k] === target[k] ? 'gold' : 'default'}>{CATEGORY_PLURAL[k]} {counts[k]}/{target[k]}</Chip>
        ))}
      </div>
      {CATEGORIES.map((cat) => (
        <div key={cat} className="mb-3">
          <Ornament>{CATEGORY_PLURAL[cat]}</Ornament>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {ROLES.filter((r) => r.category === cat && listIds.includes(r.id)).map((r) => {
              const on = cast.includes(r.id)
              return (
                <button key={r.id} type="button" aria-pressed={on} onClick={() => toggle(r.id)} title={r.description}
                  className={`flex flex-col items-center gap-1 rounded-[3px] border p-2 text-center transition ${on ? 'border-accent bg-accent/15 ring-1 ring-accent' : 'border-border bg-surface-2 opacity-70 hover:opacity-100'}`}>
                  <RoleToken roleId={r.id} faction={factionOfCategory(r.category)} size={48} className="text-base" />
                  <span className="text-xs leading-tight">{r.name}</span>
                  <span className="text-[11px] text-ink-2">{TYPE_LABEL[r.type]}</span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
      {check.errors.length > 0 && cast.length === players && <ul className="mb-2 list-disc pl-5 text-sm text-danger">{check.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      {check.warnings.length > 0 && <ul className="mb-3 list-disc pl-5 text-sm text-warn">{check.warnings.map((e) => <li key={e}>{e}</li>)}</ul>}
      <Button variant="primary" className="sticky-cta w-full" disabled={check.errors.length > 0} onClick={onNext}>Attribuer les personnages →</Button>
    </Card>
  )
}

/* ---------- 3 · attribution ---------- */
function AssignStep({ cast, onNext }: { cast: string[]; onNext: () => void }) {
  const game = useGameStore((s) => s.game)!
  const apply = useGameStore((s) => s.apply)
  const [revealed, setRevealed] = useState(false)
  const [seat, setSeat] = useState<Player | null>(null)
  const taken = new Set(game.players.map((p) => p.roleId).filter(Boolean))
  const assigned = game.players.filter((p) => p.roleId && cast.includes(p.roleId)).length
  const available = cast.filter((id) => !taken.has(id) || id === seat?.roleId)

  function randomize() {
    const roles = shuffled(cast)
    apply((g) => assignRoles(g, Object.fromEntries(g.players.map((p, i) => [p.id, roles[i]!]))))
  }

  return (
    <Card title="À qui revient chaque personnage ?">
      <p className="mb-3 text-sm text-ink-2">Tirage au hasard, ou touchez un siège pour attribuer à la main. {assigned}/{game.players.length} attribués.</p>
      <div className="mb-3 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={randomize}>Attribution aléatoire</Button>
        <Button variant="ghost" onClick={() => setRevealed((v) => !v)}>{revealed ? 'Masquer les rôles' : 'Afficher les rôles'}</Button>
      </div>
      <CircleTable players={game.players} showRoles={revealed} isSelectable={() => true} onSeatClick={(p) => setSeat(p)}
        badgesFor={(p) => (p.roleId ? [{ text: '✓', tone: 'good' }] : [])}>
        <p className="text-xs text-ink-2">{assigned}/{game.players.length}</p>
      </CircleTable>
      {seat && (
        <Modal title={`Personnage de ${seat.name}`} onClose={() => setSeat(null)}>
          <div className="grid grid-cols-3 gap-2">
            {available.map((id) => {
              const r = getRole(id)!
              return (
                <button key={id} type="button" onClick={() => { apply((g) => assignRoles(g, { [seat.id]: id })); setSeat(null) }}
                  className="flex flex-col items-center gap-1 rounded-[3px] border border-border bg-surface-2 p-2 text-center hover:border-accent">
                  <RoleToken roleId={id} faction={factionOfCategory(r.category)} size={48} className="text-base" />
                  <span className="text-xs leading-tight">{r.name}</span>
                </button>
              )
            })}
          </div>
          {seat.roleId && (
            <Button variant="ghost" className="mt-3 w-full" onClick={() => { apply((g) => assignRoles(g, { [seat.id]: null })); setSeat(null) }}>Retirer l’attribution</Button>
          )}
        </Modal>
      )}
      <Button variant="primary" className="sticky-cta mt-3 w-full" disabled={assigned !== game.players.length} onClick={onNext}>Continuer →</Button>
    </Card>
  )
}

/* ---------- 4 · révélation individuelle ---------- */
/**
 * La tablette circule de joueur en joueur : tout se passe dans un écran joueur plein écran (portail),
 * sans aucune commande du MJ (onglets, Annuler, Menu, « Passer »). Le choix de passer l'étape se fait
 * avant de tendre la tablette. À la fin, l'écran tampon attend l'appui maintenu du MJ.
 */
function RevealStep({ onNext }: { onNext: () => void }) {
  const game = useGameStore((s) => s.game)!
  const [running, setRunning] = useState(false)
  const [i, setI] = useState(0)
  const [shown, setShown] = useState(false)
  const n = game.players.length

  if (!running) {
    return (
      <Card title="Révélation des rôles">
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <span className="seal-mono h-20 w-20 text-5xl" aria-hidden="true">A</span>
          <p className="text-ink-1">La tablette va passer de main en main, dans l’ordre des places. Chaque joueur voit son rôle sur un écran plein, sans vos commandes, puis la tend au suivant.</p>
          <p className="text-sm text-ink-2">Le dernier joueur vous la rend : maintenez le bouton « MJ » pour reprendre la main.</p>
          <Button variant="primary" className="mt-2 w-full" onClick={() => { setI(0); setShown(false); setRunning(true) }}>
            Tendre la tablette à {game.players[0]?.name}
          </Button>
          <Button variant="ghost" className="w-full" onClick={onNext}>Je montre les cartes moi-même : passer cette étape</Button>
        </div>
      </Card>
    )
  }

  const p = game.players[i]
  if (!p) return <HandBack onResume={() => { setRunning(false); onNext() }} />
  const role = getRole(p.roleId)!
  const nextName = game.players[i + 1]?.name
  return (
    <PlayerScreen label={`Révélation · ${p.name}`}>
      <p className="font-caps text-sm text-ink-2">Révélation secrète · {i + 1} / {n}</p>
      {!shown ? (
        <>
          <span className="seal-mono h-28 w-28 text-6xl" aria-hidden="true">A</span>
          <p className="text-lg text-ink-1">Tablette pour</p>
          <p className="font-display text-6xl">{p.name}</p>
          <Button variant="primary" className="mt-4 w-full" onClick={() => setShown(true)}>Je suis {p.name} · révéler mon rôle</Button>
          <HoldButton className="mt-10" label="MJ · maintenir pour interrompre" onDone={() => setRunning(false)} />
        </>
      ) : (
        <>
          <div className="w-full text-left"><RoleCard role={role} /></div>
          <p className="flex items-center gap-2">
            <FactionBadge faction={p.faction} />
            {CATEGORY_LABEL[role.category] !== (p.faction === 'cultist' ? 'Cultiste' : 'Investigateur') && <span className="text-xs text-ink-2">· {CATEGORY_LABEL[role.category]}</span>}
          </p>
          {role.category !== 'investigator' && role.category !== 'marked' && (
            <p className="text-ink-1">Tu découvriras tes alliés pendant la première nuit.</p>
          )}
          <Button variant="primary" className="w-full" onClick={() => { setShown(false); setI(i + 1) }}>
            {nextName ? `J’ai lu · masquer et passer à ${nextName}` : 'J’ai lu · masquer'}
          </Button>
        </>
      )}
    </PlayerScreen>
  )
}

/* ---------- 5 · départ ---------- */
function StartStep() {
  const game = useGameStore((s) => s.game)!
  const apply = useGameStore((s) => s.apply)
  const absent = absentInvestigators(game)
  const bluffs = game.bluffs.filter((b) => absent.includes(b))
  const errors = validateSetup({ ...game, bluffs })
  const variants = game.variants ?? []
  const table = tableOf(game.players.map((p) => p.roleId ?? ''), game.players.length, game.scriptId, variants)
  const advised = table?.bluffs ? applyVariants(table.bluffs, variants).filter((b) => absent.includes(b)) : []
  const prologue = PROLOGUE[game.scriptId ?? 'arkham']
  function toggle(id: string) {
    const next = bluffs.includes(id) ? bluffs.filter((b) => b !== id) : [...bluffs, id].slice(-3)
    apply((g) => setBluffs(g, next))
  }
  return (
    <Card title="Tout est prêt ?">
      <p className="mb-2 text-sm">Bluffs du Grand Prêtre : trois Investigateurs absents. Touchez pour choisir, ou tirez-les au sort.</p>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {absent.map((id) => (
          <button key={id} type="button" aria-pressed={bluffs.includes(id)} onClick={() => toggle(id)}
            className={`rounded-sm border px-2 py-1 text-sm ${bluffs.includes(id) ? 'border-accent bg-accent/20 text-accent' : 'border-border text-ink-1'}`}>
            {getRole(id)?.name}
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {advised.length === 3 && (
          <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => apply((g) => setBluffs(g, advised))}>Bluffs conseillés (« {table!.label} »)</Button>
        )}
        <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => apply((g) => setBluffs(g, randomBluffs(g)))}>Tirer 3 bluffs au sort</Button>
      </div>
      {bluffs.length !== 3 && <p className="mb-2 text-xs text-ink-2">{advised.length === 3 ? 'Sans choix, les bluffs conseillés par la table seront donnés.' : 'Sans choix, trois bluffs seront tirés au sort au départ.'}</p>}
      {errors.length > 0 && <ul className="mb-3 list-disc pl-5 text-sm text-warn">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      {prologue && (
        <section className="mb-4 mt-2 border-t border-border pt-4" aria-label="Prologue">
          <p className="font-caps text-xs text-ink-2">Prologue · à lire à voix haute</p>
          <p className="font-display mt-2 text-2xl">{prologue[0]}</p>
          {prologue.slice(1).map((t) => <p key={t} className="font-book mt-2 text-lg italic leading-snug text-ink-1">{t}</p>)}
        </section>
      )}
      <Button variant="primary" className="sticky-cta w-full" disabled={errors.length > 0} onClick={() => apply((g) => startGame(bluffs.length === 3 ? g : { ...g, bluffs: advised.length === 3 ? advised : [] }))}>
        Éteindre les lumières : commencer la nuit 1
      </Button>
    </Card>
  )
}

export function SetupScreen() {
  const game = useGameStore((s) => s.game)!
  const ready = isPlayerCount(game.players.length)
  const [step, setStep] = useState<SubStep>(ready ? 'cast' : 'players')
  const [cast, setCast] = useState<string[]>(() => game.players.map((p) => p.roleId).filter((r): r is string => !!r))
  const castOk = ready && !!game.scriptId && checkComposition(cast, game.players.length, game.scriptId, game.variants).errors.length === 0
  const assignedAll = ready && game.players.every((p) => p.roleId && cast.includes(p.roleId))
  const reachable: Record<SubStep, boolean> = { players: true, cast: ready, assign: castOk, reveal: assignedAll, start: assignedAll }
  return (
    <div className={`mx-auto flex max-w-2xl flex-col gap-4 ${step === 'cast' ? 'lg:max-w-5xl' : ''}`}>
      <div className="chapter-opening"><InteriorIllustration subject="register" /><SceneTitle icon="role-revele" title="Préparer la partie" hint="De sept à douze joueurs. Un Grand Prêtre, ses Servants, et des Investigateurs qui ignorent tout." /></div>
      <nav className="flex flex-wrap gap-1" aria-label="Étapes de préparation">
        {STEPS.map((s, i) => (
          <button key={s.id} type="button" disabled={!reachable[s.id]} onClick={() => setStep(s.id)} aria-current={step === s.id}
            className={`font-caps flex-1 border-b-2 px-1 py-2 text-xs transition disabled:opacity-30 ${step === s.id ? 'border-accent text-accent' : 'border-border text-ink-1'}`}>
            {i + 1}. {s.label}
          </button>
        ))}
      </nav>
      {step === 'players' && <PlayersStep onNext={() => setStep('cast')} />}
      {step === 'cast' && <CastStep cast={cast} setCast={setCast} onNext={() => setStep('assign')} />}
      {step === 'assign' && <AssignStep cast={cast} onNext={() => setStep('reveal')} />}
      {step === 'reveal' && <RevealStep onNext={() => setStep('start')} />}
      {step === 'start' && <StartStep />}
    </div>
  )
}
