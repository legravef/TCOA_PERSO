import { InteriorIllustration } from '@/ui/components/InteriorIllustration'
import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/ui/components/Button'
import { getRole } from '@/domain/catalog'
import { currentStep, endNight, isMad, nameOf, openDiscussion, previewStep, stepActive, stepSpec, submitStep, type StepInput } from '@/domain/engine'
import type { Game, NightStep, StepRecord } from '@/domain/types'
import { useGameStore } from '@/state/store'
import { ActionBar } from '@/ui/components/common'
import { TargetPicker } from '@/ui/components/CircleTable'
import { EffectsList, reminders } from '@/ui/components/Panels'
import { CircleTable } from '@/ui/components/CircleTable'
import { RoleToken } from '@/ui/components/RoleToken'
import { BluffReveal, HandBack, PriestReveal, ServantReveal, PlayerAnswer, PlayerChoice } from '@/ui/components/PlayerView'

/**
 * La nuit, en double page (direction A · Le Grimoire noir).
 * Page de gauche : le registre de la nuit, réveil par réveil. Page de droite : le réveil en cours,
 * avec qui réveiller (en très grand), ce qu'il faut dire, la décision éventuelle (Folie).
 * Une seule action principale, toujours au même endroit (barre du bas, à droite) : tendre la tablette,
 * montrer la réponse, ou passer au réveil suivant. « Suivant » n'apparaît jamais tant qu'une réponse reste à montrer.
 */

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX']
export const roman = (n: number) => ROMAN[n] ?? String(n)

function Box({ tone = 'default', label, children }: { tone?: 'default' | 'danger' | 'warn' | 'evil'; label?: string; children: ReactNode }) {
  const cls = {
    default: 'border-border bg-surface-2/60',
    danger: 'border-l-[3px] border-danger/80 bg-evil-bg/70',
    warn: 'border-warn/50 bg-warn/10',
    evil: 'border-evil/40 bg-evil-bg/50',
  }[tone]
  const labelCls = { default: 'text-ink-2', danger: 'text-evil', warn: 'text-warn', evil: 'text-evil' }[tone]
  return (
    <div className={`rounded-[3px] border p-4 ${cls}`}>
      {label && <p className={`font-caps mb-2 text-xs ${labelCls}`}>{label}</p>}
      {children}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="font-caps mb-1 text-xs text-ink-2">{label}</p>
      {children}
    </div>
  )
}

/** L'action principale de l'étape, déposée dans la barre du bas (toujours au même endroit). */
function Primary({ slot, onClick, children }: { slot: HTMLElement | null; onClick: () => void; children: ReactNode }) {
  if (!slot) return null
  return createPortal(<Button variant="primary" className="px-7" onClick={onClick}>{children}</Button>, slot)
}

/* ------------------------------ nuit 1 : le Culte se reconnaît ------------------------------ */

function CultMembers({ players }: { players: Game['players'] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {players.map((c) => (
        <span key={c.id} className="flex items-center gap-2 rounded-full border border-evil/30 bg-evil-bg py-1 pl-1 pr-3 text-sm">
          <RoleToken roleId={c.roleId} faction={c.faction} size={30} className="text-xs" />
          {c.name} <span className="font-book italic text-ink-2">{getRole(c.roleId)?.name}</span>
        </span>
      ))}
    </div>
  )
}

/**
 * Nuit 1, comme dans BotC, en deux réveils guidés :
 * 1. les Servants apprennent qui est leur Grand Prêtre, puis se rendorment ;
 * 2. le Grand Prêtre apprend qui sont ses Servants, puis voit ses trois bluffs.
 * Après chaque écran joueur, l'écran tampon : le joueur qui tient encore la tablette ne voit jamais la suite du MJ.
 */
function CultIntro({ game, slot, onDone }: { game: Game; slot: HTMLElement | null; onDone: () => void }) {
  const [part, setPart] = useState<1 | 2>(1)
  const [view, setView] = useState<'servants' | 'priest' | 'bluffs' | 'handback-servants' | 'handback-priest' | null>(null)
  const cult = game.players.filter((p) => p.faction === 'cultist')
  const priest = cult.filter((p) => getRole(p.roleId)?.category === 'priest')
  const servants = cult.filter((p) => getRole(p.roleId)?.category !== 'priest')
  const names = (ps: Game['players']) => ps.map((p) => p.name).join(', ')
  const plural = servants.length > 1

  if (view === 'servants') return <ServantReveal game={game} onHide={() => setView('handback-servants')} />
  if (view === 'handback-servants') return <HandBack onResume={() => { setView(null); setPart(2) }} />
  if (view === 'priest') return <PriestReveal game={game} onNext={() => setView('bluffs')} />
  if (view === 'bluffs') return <BluffReveal game={game} onHide={() => setView('handback-priest')} />
  if (view === 'handback-priest') return <HandBack onResume={onDone} />

  return (
    <>
      <ol className="flex gap-2 text-xs" aria-label="Déroulé du réveil du Culte">
        {[`I · ${plural ? 'Les Servants' : 'Le Servant'}`, 'II · Le Grand Prêtre'].map((label, i) => (
          <li key={label} className={`font-caps flex-1 border-b-2 px-2 py-1.5 text-center ${i + 1 === part ? 'border-accent text-accent' : i + 1 < part ? 'border-success/60 text-success' : 'border-border text-ink-2'}`}>
            {i + 1 < part ? '✓ ' : ''}{label}
          </li>
        ))}
      </ol>
      {part === 1 ? (
        <>
          <Field label="Réveillez"><p className="font-display text-4xl">{names(servants)}</p></Field>
          <p className="text-ink-1">{plural ? 'Les Servants' : 'Le Servant'}, sans le Grand Prêtre. {plural ? 'Ils apprennent' : 'Il apprend'} qui est leur Grand Prêtre.</p>
          <CultMembers players={servants} />
          <Primary slot={slot} onClick={() => setView('servants')}>Montrer {plural ? 'aux Servants' : 'au Servant'} leur Grand Prêtre</Primary>
        </>
      ) : (
        <>
          <Box tone="evil" label="D’abord"><p>Rendormez {names(servants)}.</p></Box>
          <Field label="Réveillez"><p className="font-display text-4xl">{names(priest)}</p></Field>
          <p className="text-ink-1">Le Grand Prêtre seul. Il apprend qui {plural ? 'sont ses Servants' : 'est son Servant'}, puis découvre ses trois bluffs.</p>
          <CultMembers players={priest} />
          <Box label="Ses trois bluffs · Investigateurs absents">
            <div className="flex flex-wrap justify-center gap-5 pt-1">
              {game.bluffs.map((b) => (
                <div key={b} className="flex w-24 flex-col items-center gap-1.5 text-center">
                  <RoleToken roleId={b} faction="investigator" size={56} />
                  <span className="font-book text-base italic">{getRole(b)?.name}</span>
                </div>
              ))}
            </div>
          </Box>
          <Primary slot={slot} onClick={() => setView('priest')}>Montrer au Grand Prêtre ses Servants, puis ses bluffs</Primary>
          <button type="button" className="quiet-link self-start" onClick={() => setPart(1)}>Revenir au réveil des Servants</button>
        </>
      )}
    </>
  )
}

/* ------------------------------ réveil d'un personnage ------------------------------ */

interface RoleState {
  targets: string[]
  answer: string | null
}

function useRoleStep(game: Game, step: NightStep, st: RoleState) {
  const spec = stepSpec(game, step)
  // Témoin ancré : sans nouvelle cible, il garde son ancre et reçoit quand même sa lecture.
  const keepsAnchor = step.roleId === 'ammi_ancre' && spec.optional && st.targets.length === 0
  const ready = targetsReady(spec.count, st.targets) || keepsAnchor
  const input: StepInput = keepsAnchor ? { targetIds: [], passed: true, answer: st.answer ?? undefined } : { targetIds: st.targets, answer: st.answer ?? undefined }
  const preview = ready ? previewStep(game, step.id, input) : null
  const given = preview ? (st.answer && preview.options.includes(st.answer) ? st.answer : preview.truth) : null
  return { spec, ready, input, preview, given }
}
const targetsReady = (count: number, targets: string[]) => targets.length === count

/** Ce que le joueur choisit lui-même sur la tablette (tout le monde sauf l'Archiviste, à qui le MJ désigne). */
const picksOnTablet = (step: NightStep, spec: ReturnType<typeof stepSpec>) => !spec.privateChoice && spec.count > 0 && step.roleId !== 'angell'

/**
 * L'action principale attendue pour un réveil de personnage :
 * - « tendre » : le joueur doit prendre la tablette (écran privé, ou choix du joueur) ;
 * - « montrer » : une réponse est prête et n'a pas encore été montrée ;
 * - null : rien à montrer, on peut passer au réveil suivant.
 */
function pendingAction(game: Game, step: NightStep, st: RoleState, privateDone: boolean): 'tendre' | 'montrer' | null {
  const { spec, given } = useRoleStep(game, step, st)
  const playerPicks = picksOnTablet(step, spec)
  if (spec.privateChoice) return privateDone ? null : 'tendre'
  if (given !== null && !(playerPicks && privateDone)) return 'montrer'
  if (playerPicks && !privateDone) return 'tendre'
  return null
}

function RoleBody({ game, step, st, setSt, slot, onReveal, onAdvance, privateDone, setPrivateDone }: {
  game: Game
  step: NightStep
  st: RoleState
  setSt: (s: RoleState) => void
  slot: HTMLElement | null
  onReveal: (rec: StepRecord) => void
  /** Passe au réveil suivant (après l'écran privé). */
  onAdvance: () => void
  privateDone: boolean
  setPrivateDone: (v: boolean) => void
}) {
  const player = game.players.find((p) => p.id === step.playerId)!
  const role = getRole(player.roleId)!
  const { spec, preview, given } = useRoleStep(game, step, st)
  const [overlay, setOverlay] = useState<'choice' | 'answer' | 'handback' | null>(() => (import.meta.env.DEV && new URLSearchParams(window.location.search).get('view') === 'choice' ? 'choice' : null))
  const [showRole, setShowRole] = useState(false)
  const isPrivate = !!spec.privateChoice
  const playerPicks = picksOnTablet(step, spec)
  // Folie : connue avant de tendre la tablette (le Corrupteur agit plus tôt). Le MJ décide d'avance de la réponse,
  // pour que le joueur la voie aussitôt son choix confirmé : la séquence reste la même, fou ou non.
  const mad = isMad(game, player.id)
  const [lie, setLie] = useState(true)
  const [answered, setAnswered] = useState<StepRecord | null>(null)
  const pending = pendingAction(game, step, st, privateDone)

  /** Le joueur a confirmé (ou passé) : on calcule la réponse et on la lui montre sur-le-champ. */
  function finish(targets: string[], passed: boolean) {
    setPrivateDone(true)
    const input: StepInput = passed ? { targetIds: [], passed: true } : { targetIds: targets }
    const ready = passed ? step.roleId === 'ammi_ancre' : targets.length === spec.count
    const pv = ready ? previewStep(game, step.id, input) : null
    let answer: string | null = pv?.truth ?? null
    if (pv && pv.options.length) {
      const truths = pv.truths ?? (pv.truth !== null ? [pv.truth] : [])
      const lies = pv.options.filter((o) => !truths.includes(o))
      const pool = pv.mad && lie && lies.length ? lies : truths.length ? truths : pv.options
      answer = pool[Math.floor(Math.random() * pool.length)] ?? answer
    }
    setSt({ targets: passed ? [] : targets, answer })
    if (answer === null) { setOverlay('handback'); return }
    setAnswered({
      stepId: step.id, kind: step.kind, playerId: player.id, roleId: player.roleId, passed, targetIds: passed ? [] : targets,
      truth: pv?.truth ?? null, given: answer, mad: !!pv?.mad, summary: '',
    })
    setOverlay('answer')
  }

  if (overlay === 'choice') {
    return (
      <PlayerChoice player={player} prompt={spec.prompt} candidates={spec.candidates} players={game.players} value={st.targets} max={spec.count}
        onChange={(ids) => setSt({ ...st, targets: ids, answer: null })}
        onConfirm={() => (isPrivate ? (setPrivateDone(true), setOverlay('handback')) : finish(st.targets, false))}
        onPass={spec.optional ? () => (isPrivate ? (setSt({ ...st, targets: [], answer: null }), setPrivateDone(true), setOverlay('handback')) : finish([], true)) : undefined} />
    )
  }
  if (overlay === 'answer' && answered) return <PlayerAnswer game={game} record={answered} onHide={() => setOverlay('handback')} />
  // Tablette rendue (appui maintenu du MJ) : on passe au réveil suivant.
  if (overlay === 'handback') return <HandBack onResume={() => { setOverlay(null); onAdvance() }} />

  const revealRecord = (): StepRecord => ({
    stepId: step.id, kind: step.kind, playerId: player.id, roleId: player.roleId, passed: false, targetIds: st.targets,
    truth: preview?.truth ?? null, given, mad: !!preview?.mad, summary: '',
  })

  return (
    <>
      <div>
        <button type="button" className="quiet-link" onClick={() => setShowRole((v) => !v)}>
          {showRole ? 'Refermer le pouvoir' : 'Relire le pouvoir'}
        </button>
        {showRole && (
          <div className="mt-2 max-w-2xl text-ink-1">
            <p>{role.description}</p>
            {role.reminder && <p className="mt-1 text-sm italic text-ink-2">MJ : {role.reminder}</p>}
          </div>
        )}
      </div>

      {isPrivate ? (
        <Box tone="evil" label="Écran privé du joueur">
          {!privateDone ? (
            <p>{player.name} choisit lui-même sa cible, sur la tablette, sans que vous la voyiez.</p>
          ) : (
            <>
              <p className="font-caps text-xs text-ink-2">Choix reçu · MJ uniquement</p>
              <p className="font-display mt-1 text-3xl">
                {spec.action ?? 'Cible'} : {st.targets.map((t) => nameOf(game, t)).join(', ') || '—'}
              </p>
              <button type="button" className="quiet-link mt-2" onClick={() => { setPrivateDone(false); setSt({ ...st, targets: [], answer: null }) }}>Faire choisir à nouveau</button>
            </>
          )}
        </Box>
      ) : playerPicks ? (
        <div className="flex flex-col gap-4">
          {!privateDone ? (
            <>
              {mad && (
                <Box tone="danger" label="Frappé de Folie · à décider avant de tendre la tablette">
                  <p>S’il reçoit une information, laquelle lira-t-il ?</p>
                  <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Réponse en cas de Folie">
                    {[{ v: true, l: 'Une réponse fausse, au hasard' }, { v: false, l: 'La vraie réponse' }].map((o) => (
                      <button key={o.l} type="button" role="radio" aria-checked={lie === o.v} onClick={() => setLie(o.v)}
                        className={`choice ${lie === o.v ? 'choice-on' : ''}`}>{o.l}</button>
                    ))}
                  </div>
                </Box>
              )}
              <p className="text-ink-2">{player.name} touche {spec.count > 1 ? 'ses cibles' : 'sa cible'} sur la tablette, lit sa réponse, puis vous la rend.</p>
              <details>
                <summary className="quiet-link cursor-pointer">Il préfère montrer du doigt ? Désignez vous-même {spec.count > 1 ? 'les cibles' : 'la cible'}</summary>
                <div className="mt-3">
                  <TargetPicker candidates={spec.candidates} value={st.targets} max={spec.count} highlightIds={[player.id]} className={NIGHT_TABLE} onChange={(ids) => setSt({ ...st, targets: ids, answer: null })}>
                    <span>{role.name}</span>
                  </TargetPicker>
                </div>
              </details>
            </>
          ) : (
            <Box label="Choix reçu · MJ uniquement">
              <p className="font-display text-3xl">{st.targets.map((t) => nameOf(game, t)).join(', ') || 'Ne fait rien'}</p>
              {st.answer !== null && <p className="mt-1 text-ink-1">Réponse montrée : <span className="font-semibold">{st.answer}</span></p>}
              <button type="button" className="quiet-link mt-2" onClick={() => { setPrivateDone(false); setSt({ ...st, targets: [], answer: null }) }}>Faire choisir à nouveau</button>
            </Box>
          )}
        </div>
      ) : spec.count > 0 ? (
        <Field label={spec.count > 1 ? `Cibles désignées par le joueur · ${st.targets.length} sur ${spec.count}` : 'Cible désignée par le joueur'}>
          <TargetPicker candidates={spec.candidates} value={st.targets} max={spec.count} highlightIds={[player.id]} className={NIGHT_TABLE} onChange={(ids) => setSt({ ...st, targets: ids, answer: null })}>
            <span>{role.name}</span>
          </TargetPicker>
        </Field>
      ) : (
        <div>
          <CircleTable players={game.players} highlightIds={[player.id]} className={NIGHT_TABLE} remindersFor={(p) => reminders(game, p)} />
          <EffectsList game={game} />
        </div>
      )}

      {preview && preview.mad && (
        <Box tone="danger" label="Frappé de Folie · réponse libre au choix du MJ">
          {preview.notes.filter((n) => !n.startsWith('Frappé')).map((n) => <p key={n} className="text-ink-1">{n}</p>)}
          {preview.truth === null && <p>Son pouvoir échoue en silence.</p>}
          {given !== null && <p className="font-display my-2 text-center text-4xl">{given}</p>}
          {preview.options.length > 0 && (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Réponse donnée">
              {preview.options.map((o) => (
                <button key={o} type="button" role="radio" aria-checked={given === o} onClick={() => setSt({ ...st, answer: o })}
                  className={`choice ${given === o ? 'choice-on' : ''}`}>
                  {o}{o === preview.truth ? ' · vrai' : ''}
                </button>
              ))}
            </div>
          )}
        </Box>
      )}
      {preview && !preview.mad && (given !== null || preview.notes.length > 0) && (
        <Box label={given !== null ? 'Information privée à donner' : 'Effet'}>
          {preview.notes.map((n) => <p key={n} className="text-ink-1">{n}</p>)}
          {given !== null && (
            preview.options.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Réponse donnée">
                {preview.options.map((o) => (
                  <button key={o} type="button" role="radio" aria-checked={given === o} onClick={() => setSt({ ...st, answer: o })}
                    className={`choice ${given === o ? 'choice-on' : ''}`}>{o}</button>
                ))}
              </div>
            ) : <p className="font-display mt-1 text-4xl">{given}</p>
          )}
        </Box>
      )}

      {pending === 'tendre' && <Primary slot={slot} onClick={() => setOverlay('choice')}>Tendre la tablette à {player.name}</Primary>}
      {pending === 'montrer' && <Primary slot={slot} onClick={() => onReveal(revealRecord())}>Montrer la réponse à {player.name}</Primary>}
    </>
  )
}

/** Sur tablette à l'horizontale, la table tient sous l'en-tête du réveil, sans faire défiler la page. */
const NIGHT_TABLE = 'lg:max-w-[min(640px,max(340px,calc(100svh-25rem)))]'

/* ------------------------------ résumé de nuit ------------------------------ */

/** Pourquoi un meurtre n'a pas abouti (secret du MJ). */
export const AVERTED: Record<string, string> = {
  protected: 'protégé par le Veilleur', custody: 'en garde à vue', failed: 'meurtre échoué (Grand Prêtre frappé de Folie, variante)',
}

function NightSummary({ game, onBack, onDay }: { game: Game; onBack: () => void; onDay: () => void }) {
  const n = game.night!
  const custody = game.custody && game.custody.night === n.night ? nameOf(game, game.custody.playerId) : null
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 pb-28">
      <div>
        <p className="font-caps text-xs text-ink-2">Avant l’aube · MJ</p>
        <h1 className="font-display text-5xl">Résumé de la nuit</h1>
        <p className="text-ink-2">Vérifiez cette résolution avant de réveiller le village.</p>
      </div>
      <section className="parchment px-6 py-5">
        <p className="font-caps text-xs text-ink-2">À annoncer à l’aube</p>
        <p className="font-display mt-2 text-4xl leading-tight">
          {n.deaths.length ? `Mort${n.deaths.length > 1 ? 's' : ''} cette nuit : ${n.deaths.map((id) => nameOf(game, id)).join(', ')}.` : 'Personne n’est mort cette nuit.'}
        </p>
        {custody && <p className="font-display mt-1 text-2xl">{custody} a passé la nuit en garde à vue.</p>}
        <p className="font-book mt-2 text-lg italic text-ink-2">Annoncez uniquement les morts{custody ? ' et la garde à vue (sans nommer le Policier)' : ''}. Ni cause, ni protection.</p>
      </section>
      <details className="panel bg-surface-1/90 p-4" open>
        <summary className="font-caps cursor-pointer text-xs text-ink-2">Résolution privée · MJ uniquement</summary>
        {n.kills.filter((k) => k.outcome !== 'killed' && k.outcome !== 'none').map((k, i) => (
          <p key={i} className="mt-3 rounded-[3px] border border-warn/40 bg-warn/10 px-3 py-2">
            <span className="font-semibold">Mort évitée :</span> {nameOf(game, k.victimId ?? k.targetId)}, {AVERTED[k.outcome]}.
          </p>
        ))}
        <ol className="mt-3 space-y-1.5">
          {n.records.map((r) => (
            <li key={r.stepId} className={`rounded-[3px] bg-surface-2/70 px-3 py-1.5 ${r.mad ? 'text-warn' : ''}`}>{r.summary}</li>
          ))}
          {n.records.length === 0 && <li className="text-ink-2">Aucun réveil cette nuit.</li>}
        </ol>
        {n.records.some((r) => r.mad) && <p className="mt-2 text-sm text-warn">En ocre : information faussée par la Folie.</p>}
      </details>
      <p className="text-ink-2">À ne pas annoncer : les protections, la Folie, les cibles choisies et les raisons d’une survie.</p>
      <ActionBar>
        <Button variant="ghost" onClick={onBack}>Retour à la nuit</Button>
        <Button variant="primary" className="ml-auto px-7" onClick={onDay}>Passer au jour</Button>
      </ActionBar>
    </div>
  )
}

/* ------------------------------ registre de la nuit ------------------------------ */

function Register({ game, steps, index, onBack }: { game: Game; steps: NightStep[]; index: number; onBack: () => void }) {
  const alive = game.players.filter((p) => p.alive).length
  return (
    <aside className="register hidden lg:flex" aria-label="Registre de la nuit">
      <div className="flex items-baseline justify-between">
        <span className="font-caps text-xs text-ink-2">Nuit {game.night!.night}</span>
        <span className="font-book italic text-ink-2">{alive} vivants</span>
      </div>
      <ol className="mt-4 flex flex-col">
        {steps.map((s, i) => {
          const name = s.playerId ? nameOf(game, s.playerId) : ''
          const what = s.kind === 'cult_intro' ? 'le Culte se reconnaît' : s.kind === 'vow_wake' ? 'le Voué a désigné' : s.kind === 'retry' ? 'second choix'
            : s.kind === 'disguise' ? 'second déguisement' : (getRole(s.roleId)?.name ?? '').toLowerCase()
          const state = i < index ? 'done' : i === index ? 'cur' : 'todo'
          return (
            <li key={s.id} className={`register-line register-${state}`} aria-current={state === 'cur' ? 'step' : undefined}>
              <span className="register-n">{roman(i + 1)}</span>
              <span>{name ? <>{name}, <i>{what}</i></> : <i>{what.charAt(0).toUpperCase() + what.slice(1)}</i>}{state === 'done' && <span className="register-tick"> ✓</span>}</span>
            </li>
          )
        })}
      </ol>
      <InteriorIllustration subject="lantern" />
      <button type="button" className="quiet-link self-start pt-4" disabled={index === 0} onClick={onBack}>Revenir à la page précédente</button>
    </aside>
  )
}

/* ------------------------------ écran ------------------------------ */

const EMPTY: RoleState = { targets: [], answer: null }

export function NightScreen({ onOpenGrimoire }: { onOpenGrimoire: () => void }) {
  const game = useGameStore((s) => s.game)!
  const apply = useGameStore((s) => s.apply)
  const undo = useGameStore((s) => s.undo)
  const night = game.night!
  const step = currentStep(game)
  const visible = night.steps.filter((s) => stepActive(game, s) || night.records.some((r) => r.stepId === s.id))
  const index = step ? visible.findIndex((s) => s.id === step.id) : visible.length
  const [st, setSt] = useState<RoleState>(EMPTY)
  const [privateDone, setPrivateDone] = useState(false)
  const [shown, setShown] = useState<StepRecord | null>(null)
  const [handback, setHandback] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [confirmSkip, setConfirmSkip] = useState(false)
  const [slot, setSlot] = useState<HTMLElement | null>(null)

  function reset() {
    setSt(EMPTY)
    setPrivateDone(false)
    setConfirmSkip(false)
  }
  function previous() {
    if (night.records.length) undo()
    reset()
  }
  function cancelNight() {
    // Revient à l'état d'avant le premier réveil de la nuit.
    for (let i = useGameStore.getState().game!.night!.records.length; i > 0; i--) useGameStore.getState().undo()
    reset()
    setConfirmCancel(false)
  }

  if (!step) {
    return (
      <NightSummary game={game} onBack={previous}
        onDay={() => apply((g) => { const d = endNight(g); return d.phase === 'DAWN' ? openDiscussion(d) : d })} />
    )
  }

  const player = step.playerId ? game.players.find((p) => p.id === step.playerId) : undefined
  const role = getRole(step.roleId)
  const isRole = step.kind !== 'cult_intro' && !!player
  const spec = isRole ? stepSpec(game, step) : null
  const isPrivate = !!spec?.privateChoice
  // Un pouvoir obligatoire attend ses cibles (choisies par le joueur ou touchées par le MJ).
  const missingTargets = !!spec && spec.count > 0 && !spec.optional && !targetsReady(spec.count, st.targets)
  const canAdvance = (!isPrivate || privateDone) && !missingTargets
  const pending = step.kind === 'cult_intro' ? 'montrer' : isRole ? pendingAction(game, step, st, privateDone) : null
  const playerPicks = !!spec && picksOnTablet(step, spec)

  function next(passed = false) {
    let input: StepInput = { targetIds: [] }
    if (isRole && spec) {
      const complete = targetsReady(spec.count, st.targets)
      input = passed || (spec.count > 0 && !complete)
        ? { targetIds: [], passed: true, answer: step?.roleId === 'ammi_ancre' ? st.answer ?? undefined : undefined }
        : { targetIds: st.targets, answer: st.answer ?? undefined }
    }
    if (apply((g) => submitStep(g, step!.id, input))) reset()
  }

  // La réponse masquée : écran tampon (le joueur tient encore la tablette), puis réveil suivant quand le MJ reprend la main.
  if (shown) return <PlayerAnswer game={game} record={shown} onHide={() => { setShown(null); setHandback(true) }} />
  if (handback) return <HandBack onResume={() => { setHandback(false); next() }} />

  const wake = step.kind === 'cult_intro' ? null : player?.name
  const subtitle = !role ? '' : step.kind === 'vow_wake' ? `${role.name} · le Voué a désigné`
    : step.kind === 'retry' ? `${role.name} · second choix` : step.kind === 'disguise' ? `${role.name} · second déguisement`
    : `${role.name} · ${role.character}`
  const prompt = spec?.prompt ?? ''
  const isInstruction = prompt.startsWith('Réveillez')
  const last = index === visible.length - 1

  // Action secondaire, discrète, à gauche de l'action principale (jamais au même endroit qu'elle).
  let skip: ReactNode = null
  if (isPrivate && !privateDone) {
    skip = <Button variant="ghost" onClick={() => next(true)}>Ne fait rien</Button>
  } else if (pending === 'tendre' && playerPicks && spec?.optional) {
    skip = <Button variant="ghost" onClick={() => next(true)}>Ne fait rien cette nuit</Button>
  } else if (pending === 'montrer') {
    skip = (
      <Button variant={confirmSkip ? 'danger' : 'ghost'} onBlur={() => setConfirmSkip(false)}
        onClick={() => (confirmSkip ? next() : setConfirmSkip(true))}>
        {confirmSkip ? 'Confirmer : valider sans montrer' : 'Valider sans montrer'}
      </Button>
    )
  }

  return (
    <div className="mx-auto w-full max-w-6xl pb-28">
      {/* Petits écrans : la progression remplace le registre. */}
      <nav className="mb-3 flex items-center gap-1.5 lg:hidden" aria-label={`Progression : réveil ${index + 1} sur ${visible.length}`}>
        {visible.map((s, i) => (
          <span key={s.id} className={`h-1 flex-1 rounded-full ${i < index ? 'bg-success/70' : i === index ? 'bg-accent' : 'bg-surface-3'}`} />
        ))}
      </nav>
      <div className="book lg:grid lg:grid-cols-[290px_1fr]">
        <Register game={game} steps={visible} index={index} onBack={previous} />
        <section key={step.id} className="page-turn flex flex-col gap-6 p-6 lg:px-12 lg:py-9">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <span className="font-caps text-xs text-ink-2">Nuit {night.night} · réveil {roman(index + 1)} sur {roman(visible.length)}</span>
            <span className="flex gap-6">
              <button type="button" className="quiet-link" onClick={onOpenGrimoire}>Le grimoire</button>
              <button type="button" className={`quiet-link ${confirmCancel ? '!text-evil' : ''}`} disabled={!night.records.length && !confirmCancel}
                onClick={() => (confirmCancel ? cancelNight() : setConfirmCancel(true))} onBlur={() => setConfirmCancel(false)}>
                {confirmCancel ? 'Confirmer : annuler toute la nuit ?' : 'Annuler la nuit'}
              </button>
            </span>
          </div>

          <header className="flex items-center gap-6">
            {step.kind === 'cult_intro'
              ? <RoleToken roleId={game.players.find((p) => p.faction === 'cultist' && getRole(p.roleId)?.category === 'priest')?.roleId ?? null} faction="cultist" size={104} />
              : <RoleToken roleId={player?.roleId ?? null} faction={player?.faction ?? 'cultist'} size={104} />}
            <div className="min-w-0">
              {wake ? (
                <>
                  <p className="font-caps text-xs text-ink-2">Réveillez</p>
                  <h1 className="font-display text-7xl leading-[0.95]">{wake}</h1>
                  <p className="font-book mt-1 text-2xl italic text-ink-1">{subtitle}</p>
                </>
              ) : (
                <>
                  <p className="font-caps text-xs text-ink-2">Première nuit</p>
                  <h1 className="font-display text-6xl leading-[0.95]">Le Culte se reconnaît</h1>
                </>
              )}
            </div>
          </header>

          {prompt && (isInstruction
            ? <p className="max-w-3xl text-lg text-ink-1">{prompt}</p>
            : <p className="font-book max-w-3xl text-3xl italic leading-snug">« {prompt} »</p>)}

          {step.kind === 'cult_intro' && <CultIntro game={game} slot={slot} onDone={() => next()} />}
          {isRole && <RoleBody game={game} step={step} st={st} setSt={setSt} slot={slot} onReveal={setShown} onAdvance={() => next()} privateDone={privateDone} setPrivateDone={setPrivateDone} />}
        </section>
      </div>

      <ActionBar wide>
        <Button variant="ghost" className="lg:hidden" disabled={index === 0} onClick={previous}>Précédent</Button>
        {skip}
        <div className="ml-auto flex items-center gap-2">
          <div ref={setSlot} className="contents" />
          {!pending && (
            <Button variant="primary" className="px-7" disabled={!canAdvance} onClick={() => next()}>
              {last ? 'Terminer la nuit' : 'Réveil suivant'}
            </Button>
          )}
        </div>
      </ActionBar>
    </div>
  )
}
