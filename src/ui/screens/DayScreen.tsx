import { useState, type ReactNode } from 'react'
import { Button } from '@/ui/components/Button'
import { getRole } from '@/domain/catalog'
import {
  boundTo, canExorcise, executionThreshold, justiceReading, endGameManually, isHypnotised, nameOf, recordDayResult, setGhostVote, startNextNight, useExorcism,
} from '@/domain/engine'
import type { Faction, Game } from '@/domain/types'
import { useGameStore } from '@/state/store'
import { ActionBar, Modal } from '@/ui/components/common'
import { Grimoire } from '@/ui/components/Panels'
import { TargetPicker } from '@/ui/components/CircleTable'
import { RoleToken } from '@/ui/components/RoleToken'
import { InteriorIllustration } from '@/ui/components/InteriorIllustration'
import { AVERTED, roman } from './NightScreen'

/**
 * Le jour (direction A · Le Grimoire noir).
 * La tablette reste longtemps posée ou tenue à la vue de tous : l'écran est une VUE PUBLIQUE.
 * Noms, vivants, morts, votes fantômes, seuil d'exécution ; aucun rôle, aucun camp, aucun effet en cours.
 * Les rôles se consultent volontairement dans le Grimoire. Le verdict est un second temps : on nomme
 * l'exécuté (noms seulement), on lit les conséquences, puis on scelle le verdict.
 * Nominations et votes se font à table, à main levée ; l'app n'enregistre que le résultat.
 */

function Heading({ children }: { children: ReactNode }) {
  return <p className="font-caps mb-3 text-xs text-ink-2">{children}</p>
}

function Proclaim({ game }: { game: Game }) {
  const last = game.nightHistory.at(-1)
  if (!last) return null
  const averted = last.kills.filter((k) => k.outcome !== 'killed' && k.outcome !== 'none')
  const custody = game.custody && game.custody.night === last.night ? nameOf(game, game.custody.playerId) : null
  const deaths = last.deaths.map((id) => nameOf(game, id))
  return (
    <section className="parchment px-6 py-5">
      <p className="font-caps text-xs text-ink-2">À proclamer</p>
      <p className="font-display mt-2 text-4xl leading-tight">
        {deaths.length === 0 ? <>Personne n’est mort <i className="font-book">cette nuit.</i></>
          : deaths.length === 1 ? <>{deaths[0]} n’a pas vu <i className="font-book">le jour se lever.</i></>
          : <>{deaths.join(', ')} n’ont pas vu <i className="font-book">le jour se lever.</i></>}
      </p>
      {custody && <p className="font-display mt-2 text-2xl">{custody} a passé la nuit en garde à vue.</p>}
      <p className="font-book mt-2 text-lg italic text-ink-2">Annoncez {custody ? 'les morts et la garde à vue (sans nommer le Policier)' : 'la mort seulement'}. Ni cause, ni protection.</p>
      {/* Secret du MJ : replié, pour ne jamais être lu à voix haute ni par-dessus l'épaule. */}
      <details className="mt-4 border-t border-border pt-3">
        <summary className="quiet-link cursor-pointer">Résolution de la nuit · secret du MJ</summary>
        {averted.map((k, i) => (
          <p key={i} className="mt-2"><span className="font-semibold">Mort évitée :</span> {nameOf(game, k.victimId ?? k.targetId)}, {AVERTED[k.outcome]}.</p>
        ))}
        <ul className="mt-2 space-y-1 text-ink-1">
          {last.records.map((r) => <li key={r.stepId} className={r.mad ? 'text-warn' : ''}>{r.summary}</li>)}
        </ul>
      </details>
    </section>
  )
}

/** Exorcisme public, dans une fenêtre guidée : 1) qui le tente, 2) qui il désigne. Noms seulement. */
function ExorcismModal({ game, onClose }: { game: Game; onClose: () => void }) {
  const apply = useGameStore((s) => s.apply)
  const [claimant, setClaimant] = useState<string | null>(null)
  const [target, setTarget] = useState<string[]>([])
  const living = game.players.filter((p) => p.alive)
  const exorcist = game.players.find((p) => p.roleId === 'merian')
  const real = claimant ? canExorcise(game, claimant) : false
  const step = claimant ? 2 : 1
  return (
    <Modal title="Une tentative d’exorcisme" onClose={onClose}>
      <p className="mb-3 text-sm text-ink-2">
        Protocole identique pour tous : seul le vrai Exorciste{exorcist ? ` (${exorcist.name})` : ''}, avec son usage, tue un Servant.
        Sinon, rien ne se passe, et personne ne sait si c’était un échec ou un bluff.
      </p>
      <ol className="mb-3 flex gap-2 text-xs">
        {['I · Qui le tente ?', 'II · Qui désigne-t-il ?'].map((l, i) => (
          <li key={l} className={`font-caps flex-1 border-b-2 px-2 py-1.5 text-center ${i + 1 === step ? 'border-accent text-accent' : i + 1 < step ? 'border-success/60 text-success' : 'border-border text-ink-2'}`}>
            {i + 1 < step ? '✓ ' : ''}{l}
          </li>
        ))}
      </ol>
      {step === 1 ? (
        <TargetPicker candidates={living} value={[]} max={1} showRole={false} onChange={(ids) => { setClaimant(ids[0] ?? null); setTarget([]) }}>
          <span>Qui tente ?</span>
        </TargetPicker>
      ) : (
        <>
          <TargetPicker candidates={living.filter((p) => p.id !== claimant)} value={target} max={1} showRole={false} highlightIds={[claimant!]} onChange={setTarget}>
            <span>{nameOf(game, claimant!)} désigne…</span>
          </TargetPicker>
          <details className="mt-3 rounded-[3px] border border-border p-3">
            <summary className="quiet-link cursor-pointer">Verdict · MJ uniquement</summary>
            <p className="mt-2">{real ? 'C’est le vrai Exorciste, avec son usage. Si la cible est un Servant, il meurt.' : 'Ce joueur ne peut pas exorciser : rien ne se passera.'}</p>
          </details>
          <div className="mt-4 flex items-center gap-3">
            <button type="button" className="quiet-link" onClick={() => { setClaimant(null); setTarget([]) }}>Changer</button>
            <Button variant="primary" className="ml-auto px-6" disabled={target.length !== 1}
              onClick={() => { if (apply((g) => useExorcism(g, claimant!, target[0]!))) onClose() }}>
              Consigner l’exorcisme
            </Button>
          </div>
        </>
      )}
    </Modal>
  )
}

function DuringDay({ game }: { game: Game }) {
  const apply = useGameStore((s) => s.apply)
  const [exorcism, setExorcism] = useState(false)
  const fanatic = game.players.find((p) => p.roleId === 'munoz' && p.alive)
  const today = game.dayPowers.filter((d) => d.day === game.dayNumber)
  const dead = game.players.filter((p) => !p.alive)
  return (
    <section>
      <Heading>Au fil du jour</Heading>
      <div className="flex flex-col items-start gap-3">
        <button type="button" className="quiet-link !not-italic !text-xl !text-ink-0" onClick={() => setExorcism(true)}>Une tentative d’exorcisme</button>
        {dead.map((p) => (
          <button key={p.id} type="button" aria-pressed={!p.ghostVote} onClick={() => apply((g) => setGhostVote(g, p.id, !p.ghostVote))}
            className={`quiet-link !not-italic !text-xl ${p.ghostVote ? '!text-ink-0' : '!text-ink-2 line-through'}`}>
            {p.name} vote depuis l’au-delà{p.ghostVote ? '' : ' · déjà fait'}
          </button>
        ))}
        {(today.length > 0 || fanatic) && (
          // Rappels du MJ : ils nomment des rôles, donc repliés par défaut (la tablette est à la vue de tous).
          <details className="mt-1 w-full rounded-[3px] border border-border p-3">
            <summary className="quiet-link cursor-pointer">Rappels du MJ · secret · {today.length + (fanatic ? 1 : 0)}</summary>
            {today.map((d) => <p key={d.summary} className="mt-2 text-success">{d.summary}</p>)}
            {fanatic && <p className="mt-2"><span className="font-semibold">Fanatique :</span> {fanatic.name} doit nommer un joueur aujourd’hui s’il en a la possibilité. Retenez qui : il pourra apprendre son camp cette nuit.</p>}
          </details>
        )}
      </div>
      {exorcism && <ExorcismModal game={game} onClose={() => setExorcism(false)} />}
    </section>
  )
}

function ManualEnd({ onClose }: { onClose: () => void }) {
  const apply = useGameStore((s) => s.apply)
  const [winner, setWinner] = useState<Faction>('investigator')
  const [reason, setReason] = useState('')
  return (
    <Modal title="Refermer le livre" onClose={onClose}>
      <p className="mb-4 text-ink-1">Terminer la partie maintenant, sans attendre une condition de victoire ?</p>
      <div className="mb-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Camp vainqueur">
        {([['investigator', 'Les Investigateurs gagnent'], ['cultist', 'Le Culte gagne']] as const).map(([f, l]) => (
          <button key={f} type="button" role="radio" aria-checked={winner === f} onClick={() => setWinner(f)} className={`choice ${winner === f ? 'choice-on' : ''}`}>{l}</button>
        ))}
      </div>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Raison (facultative)" className="field mb-5 w-full" />
      <div className="flex items-center gap-3">
        <button type="button" className="quiet-link" onClick={onClose}>Revenir au jour</button>
        <Button variant="danger" className="ml-auto px-6" onClick={() => apply((g) => endGameManually(g, winner, reason.trim()))}>Terminer la partie</Button>
      </div>
    </Modal>
  )
}

/** Une ligne d'ambiance par crépuscule, toujours la même pour un jour donné. */
const DUSK_LINES = [
  'Les cloches de l’église sonnent le couvre-feu. Un à un, les volets se ferment le long de la Miskatonic.',
  'Le brouillard remonte de la rivière et noie les toits penchés de French Hill.',
  'Les réverbères de College Street vacillent. Quelque part, une porte grince sur un escalier qui descend trop loin.',
  'La bibliothèque de l’université éteint ses lampes. Ce qui dort dans ses vieux livres, lui, ne dort pas.',
  'Un vent froid traverse le vieux cimetière. Sur la colline, quelqu’un a rallumé une lanterne qui n’éclaire rien.',
]

/**
 * Le crépuscule : le verdict est scellé et aucune victoire n'est tombée. Le MJ annonce que la partie
 * continue, puis fait tomber la nuit. Vue publique : aucun rôle, aucun camp.
 */
function Dusk({ game, onNight }: { game: Game; onNight: () => void }) {
  const next = roman(game.dayNumber + 1)
  const line = DUSK_LINES[(game.dayNumber - 1 + DUSK_LINES.length) % DUSK_LINES.length]
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col pb-28">
      <p className="font-caps text-xs text-ink-2">Le crépuscule du jour {roman(game.dayNumber)}</p>
      <h1 className="font-display mt-3 text-6xl leading-[1.02]">La partie continue</h1>
      <div className="panel mt-8 bg-surface-1/90 p-6">
        <p className="font-caps text-xs text-ink-2">À proclamer</p>
        <p className="font-book mt-2 text-2xl italic leading-snug">« Rien n’est encore joué : le Culte rôde toujours parmi vous. {line} Fermez tous les yeux : la nuit {next} tombe sur Arkham. »</p>
      </div>
      <InteriorIllustration subject="skyline" className="mt-12 left-0! transform-none! w-full! h-[230px]!" />
      <ActionBar><Button variant="primary" className="ml-auto px-7" onClick={onNight}>Faire tomber la nuit {next}</Button></ActionBar>
    </div>
  )
}

/** Le verdict : noms seulement ; les conséquences (secrètes) n'apparaissent qu'une fois l'exécuté nommé. */
function Verdict({ game, onBack }: { game: Game; onBack: () => void }) {
  const apply = useGameStore((s) => s.apply)
  const [choice, setChoice] = useState<string | 'none' | null>(null)
  const living = game.players.filter((p) => p.alive)
  const executed = choice && choice !== 'none' ? game.players.find((p) => p.id === choice) : undefined
  const hypnotised = executed && isHypnotised(game, executed.id) ? executed : undefined
  const bound = executed && !hypnotised ? boundTo(game, executed.id) : null
  const justice = executed && !hypnotised ? justiceReading(game, executed.id) : null
  const role = executed ? getRole(executed.roleId) : undefined

  function seal() {
    const id = executed?.id ?? null
    // Pas de victoire : on passe par le crépuscule (EXECUTION_RESOLUTION) avant d'ouvrir la nuit.
    apply((g) => recordDayResult(g, id))
  }

  // Formulations sans accord de genre : le village agit, la personne est nommée.
  const proclaim = !choice ? null : choice === 'none' ? 'Le village n’exécute personne aujourd’hui.'
    : hypnotised ? 'L’exécution échoue.' : bound ? `Le village exécute ${executed!.name}. ${nameOf(game, bound)} meurt aussi.` : `Le village exécute ${executed!.name}.`

  return (
    <div className="mx-auto w-full max-w-6xl pb-28 lg:grid lg:grid-cols-[1fr_440px] lg:gap-14">
      <section>
        <p className="font-caps text-xs text-ink-2">Le verdict du jour {roman(game.dayNumber)}</p>
        <h1 className="font-display mt-3 text-6xl leading-[1.02]">Qui le village <i className="font-book">a-t-il condamné ?</i></h1>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {living.map((p) => (
            <button key={p.id} type="button" aria-label={`Exécuter ${p.name}`} aria-pressed={choice === p.id} onClick={() => setChoice(choice === p.id ? null : p.id)}
              className={`name-pill ${choice === p.id ? 'name-pill-on' : ''}`}>{p.name}</button>
          ))}
        </div>
        <button type="button" aria-pressed={choice === 'none'} onClick={() => setChoice(choice === 'none' ? null : 'none')}
          className={`quiet-link mt-6 !not-italic !text-xl ${choice === 'none' ? '!text-accent' : ''}`}>Personne n’a été condamné</button>
        <p className="font-book mt-3 text-lg italic text-ink-2">Il fallait {executionThreshold(living.length)} voix sur {living.length} vivants. En cas d’égalité, personne.</p>
      </section>

      <aside className="mt-8 lg:mt-0">
        <div className="panel flex min-h-[22rem] flex-col gap-4 bg-surface-1/90 p-6">
          {!choice && <p className="font-book my-auto text-center text-xl italic text-ink-2">Touchez le nom du condamné,<br />ou « Personne ».</p>}
          {executed && role && (
            <>
              <div className="flex items-center gap-4">
                <RoleToken roleId={executed.roleId} faction={executed.faction} size={76} />
                <div>
                  <p className="font-display text-4xl leading-none">{executed.name}</p>
                  <p className={`font-book mt-1 text-xl italic ${executed.faction === 'cultist' ? 'text-evil' : 'text-good'}`}>{role.name} · {executed.faction === 'cultist' ? 'du Culte' : 'Investigateur'}</p>
                </div>
              </div>
              <p className="font-caps text-xs text-ink-2">Conséquences · MJ uniquement</p>
              {hypnotised && <p className="text-warn">Hypnotisé : {hypnotised.name} survit. Annoncez seulement que l’exécution échoue. Les nominations du jour sont closes.</p>}
              {justice && (
                <div>
                  <p>Justicier : avant sa mort, dites en privé à {executed.name} : <span className="font-semibold">{justice.targetName} est {justice.role}</span>.</p>
                  {justice.mad && <p className="mt-1 text-sm text-warn">Frappé de Folie : vous pouvez annoncer un autre rôle, plausible.</p>}
                </div>
              )}
              {bound && <p className="text-evil">Lié : {nameOf(game, bound)} meurt aussi. Annoncez les deux morts.</p>}
              {!hypnotised && !justice && !bound && <p className="text-ink-1">Aucun lien, aucune hypnose, aucun Justicier.</p>}
            </>
          )}
          {proclaim && (
            <div className="mt-auto">
              <p className="font-caps text-xs text-ink-2">À proclamer</p>
              <p className="font-book mt-1 text-2xl italic">« {proclaim} »</p>
            </div>
          )}
        </div>
      </aside>

      <ActionBar wide>
        <Button variant="ghost" onClick={onBack}>Revenir au jour</Button>
        <Button variant="primary" className="ml-auto px-7" disabled={!choice} onClick={seal}>
          {!choice ? 'Sceller le verdict' : choice === 'none' ? 'Sceller le verdict : aucune exécution' : `Sceller le verdict : exécuter ${executed!.name}`}
        </Button>
      </ActionBar>
    </div>
  )
}

export function DayScreen({ onOpenGrimoire }: { onOpenGrimoire: () => void }) {
  const game = useGameStore((s) => s.game)!
  const apply = useGameStore((s) => s.apply)
  const [verdict, setVerdict] = useState(false)
  const [manualEnd, setManualEnd] = useState(false)

  if (game.phase === 'EXECUTION_RESOLUTION') return <Dusk game={game} onNight={() => apply((g) => startNextNight(g))} />

  if (verdict) return <Verdict game={game} onBack={() => setVerdict(false)} />

  return (
    <div className="mx-auto w-full max-w-6xl pb-28 lg:grid lg:grid-cols-[1fr_440px] lg:gap-12">
      <section>
        <Grimoire showRoles={false} illustrated />
        <p className="font-book mt-2 text-center italic text-ink-2">Vue publique : aucun rôle ni camp. Elle peut rester posée sur la table.</p>
      </section>

      <aside className="mt-6 flex flex-col gap-8 lg:mt-2">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-display text-5xl leading-none">Jour {roman(game.dayNumber)}</h1>
          <span className="flex gap-5">
            <button type="button" className="quiet-link" onClick={onOpenGrimoire}>Le grimoire</button>
            <button type="button" className="quiet-link" onClick={() => setManualEnd(true)}>Terminer la partie</button>
          </span>
        </div>
        <Proclaim game={game} />
        <DuringDay game={game} />
        <p className="font-book text-lg italic text-ink-2">Menez les nominations et le vote à table, à main levée : l’app n’a besoin que du résultat.</p>
      </aside>

      {manualEnd && <ManualEnd onClose={() => setManualEnd(false)} />}

      <ActionBar wide>
        <Button variant="primary" className="ml-auto px-8" onClick={() => setVerdict(true)}>Le jour s’achève</Button>
      </ActionBar>
    </div>
  )
}
