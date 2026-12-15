import { InteriorIllustration } from '@/ui/components/InteriorIllustration'
import { useState } from 'react'
import { debriefMarkdown, playtestReport } from '@/domain/playtest'
import { Button } from '@/ui/components/Button'
import { confirmVictory, dismissVictory, nameOf, startNextNight } from '@/domain/engine'
import { getRole } from '@/domain/catalog'
import { RoleToken } from '@/ui/components/RoleToken'
import { useGameStore } from '@/state/store'
import { ActionBar, Card, Ornament } from '@/ui/components/common'
import { roman } from '@/ui/screens/NightScreen'
import { PRIEST_LINE, epilogue } from '@/ui/lore'
import { Grimoire, JournalPanel, PlayersPanel } from '@/ui/components/Panels'

/** Bilan : chaque nuit et chaque pouvoir de jour, avec les réponses fausses et leur cause. */
function Recap() {
  const game = useGameStore((s) => s.game)!
  const days = Math.max(game.dayNumber, game.nightHistory.length)
  return (
    <div className="space-y-3">
      {Array.from({ length: days }, (_, i) => i + 1).map((n) => {
        const night = game.nightHistory.find((h) => h.night === n)
        const powers = game.dayPowers.filter((d) => d.day === n)
        return (
          <Card key={n} title={`Nuit ${n}${powers.length ? ` et jour ${n}` : ''}`}>
            <ol className="space-y-1 text-sm">
              {night?.records.map((r) => (
                <li key={r.stepId} className={r.mad ? 'text-warn' : ''}>
                  {r.summary}
                  {r.mad && r.truth !== null && (r.given !== r.truth
                    ? <span className="font-semibold"> · FAUX (Folie)</span>
                    : <span className="italic"> · sous Folie, réponse vraie</span>)}
                </li>
              ))}
              {night && <li className="font-semibold">Au matin : {night.deaths.length ? night.deaths.map((id) => nameOf(game, id)).join(', ') + ' mort' : 'personne n’est mort'}.</li>}
              {powers.map((d) => <li key={d.summary} className={d.mad ? 'text-warn' : ''}>{d.summary}</li>)}
            </ol>
          </Card>
        )
      })}
    </div>
  )
}

export function EndScreen({ onHome }: { onHome: () => void }) {
  const game = useGameStore((s) => s.game)!
  const exportGame = useGameStore((s) => s.exportGame)
  const win = game.win!
  const good = win.winner === 'investigator'
  const priest = game.players.find((p) => getRole(p.roleId)?.category === 'priest')
  // Fin décidée à la main par le MJ : pas d'épilogue, la cause réelle n'est pas connue.
  const story = win.from === 'manual' ? [] : epilogue(game.scriptId ?? 'arkham', win.winner, priest?.name ?? 'le Grand Prêtre')
  const priestLine = priest?.roleId && win.from !== 'manual' ? PRIEST_LINE[priest.roleId] : undefined

  const [notes, setNotes] = useState('')
  function save(content: string, name: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    URL.revokeObjectURL(url)
  }
  function download() {
    const json = exportGame()
    if (json) save(json, `arkham-${game.id}.json`, 'application/json')
  }
  const stamp = game.createdAt.slice(0, 10)

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 pb-24">
      <section className="screen-enter parchment flex flex-col items-center gap-3 px-8 py-10 text-center">
        <InteriorIllustration subject="register" className="chapter-closing" />
        <p className="font-caps text-sm text-ink-2">Le livre se referme · {game.dayNumber > 0 ? `jour ${roman(game.dayNumber)}` : `nuit ${roman(game.nightNumber)}`}</p>
        <h1 className={`font-display text-6xl leading-tight ${good ? 'text-good' : 'text-evil'}`}>{good ? 'Victoire des Investigateurs' : 'Victoire du Culte'}</h1>
        {!(good && story.length > 0) && <p className="max-w-md font-book text-xl italic text-ink-1">{win.reason}</p>}
        {story.length > 0 && (
          <div className="mt-4 max-w-lg border-t border-border pt-4">
            <p className="font-caps text-xs text-ink-2">Épilogue · à lire à voix haute</p>
            {story.map((t) => <p key={t} className="font-book mt-2 text-lg italic leading-snug">{t}</p>)}
          </div>
        )}
      </section>

      <Ornament>Les masques tombent</Ornament>
      <Grimoire />
      {priestLine && (
        <p className="-mt-2 text-center font-book text-lg italic text-ink-1">
          <span className="font-caps not-italic text-xs text-ink-2">Pour finir, après la révélation · </span>« {priestLine} »
        </p>
      )}
      <PlayersPanel />
      <Ornament>Ce qui s’est vraiment passé</Ornament>
      <Recap />
      <details className="panel bg-surface-1/70 p-4">
        <summary className="font-caps relative z-10 cursor-pointer text-accent">Journal complet du MJ</summary>
        <div className="mt-3"><JournalPanel /></div>
      </details>
      <section className="panel flex flex-col gap-2 bg-surface-1/70 p-4">
        <p className="font-caps text-xs text-accent">Playtest · facultatif</p>
        <p className="text-sm text-ink-2">Données anonymisées (sièges S1, S2…, jamais les noms), gardées sur cet appareil, et fiche de débrief de 5 minutes.</p>
        <details>
          <summary className="cursor-pointer text-sm text-ink-1">Ajouter des notes (incidents, moments clés)</summary>
          <textarea className="mt-2 w-full rounded-[3px] border border-border bg-surface-2/60 p-2 text-sm" rows={3} value={notes}
            onChange={(e) => setNotes(e.target.value)} placeholder="Facultatif" aria-label="Notes du MJ pour le playtest" />
        </details>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => save(JSON.stringify(playtestReport(game, notes), null, 2), `arkham-playtest-${stamp}.json`, 'application/json')}>Données de playtest</Button>
          <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => save(debriefMarkdown(playtestReport(game, notes)), `arkham-debrief-${stamp}.md`, 'text/markdown')}>Fiche de débrief</Button>
        </div>
      </section>
      <ActionBar>
        <Button variant="secondary" onClick={download}>Exporter</Button>
        <Button variant="primary" className="flex-1" onClick={onHome}>Retour à l'accueil</Button>
      </ActionBar>
    </div>
  )
}

/** Victoire détectée, comme dans l'app BotC : le MJ confirme la fin, ou poursuit la partie. */
export function VictoryCheck() {
  const game = useGameStore((s) => s.game)!
  const apply = useGameStore((s) => s.apply)
  const win = game.win!
  const executed = win.from === 'execution' && game.lastExecutedId ? game.players.find((p) => p.id === game.lastExecutedId) : undefined
  const deaths = win.from === 'dawn' ? game.nightHistory.at(-1)?.deaths ?? [] : []
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5 pb-24">
      <header>
        <p className="font-caps text-sm text-ink-2">{win.from === 'dawn' ? 'Le jour se lève' : 'Le verdict est tombé'}</p>
        <h1 className="font-display text-5xl">Jour {roman(game.dayNumber)}</h1>
      </header>
      {executed && (
        <section className="panel flex items-center gap-4 bg-surface-1/90 p-5">
          <RoleToken roleId={executed.roleId} faction={executed.faction} size={64} />
          <div>
            <p className="font-display text-2xl">Le village exécute {executed.name}.</p>
            <p className="font-book italic text-ink-2">Pour le MJ seul : {getRole(executed.roleId)?.name ?? '—'}</p>
          </div>
        </section>
      )}
      {win.from === 'dawn' && (
        <section className="parchment px-5 py-4 text-center">
          <p className="font-caps text-xs text-ink-2">À annoncer</p>
          <p className="font-display text-2xl">{deaths.length ? `${deaths.map((id) => nameOf(game, id)).join(', ')} : mort cette nuit.` : 'Personne n’est mort cette nuit.'}</p>
        </section>
      )}
      <section className="parchment flex flex-col gap-3 px-6 py-7 text-center">
        <p className="font-caps text-sm text-accent">Fin de partie possible</p>
        <p className="font-display text-4xl">{win.winner === 'investigator' ? 'Les Investigateurs semblent avoir gagné' : 'Le Culte semble avoir gagné'}</p>
        <p className="font-book text-lg italic text-ink-1">{win.reason}</p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-6">
          <button type="button" className="quiet-link" onClick={() => apply((g) => { const d = dismissVictory(g); return d.phase === 'EXECUTION_RESOLUTION' ? startNextNight(d) : d })}>Continuer la partie</button>
          <Button variant="primary" onClick={() => apply((g) => confirmVictory(g))}>Confirmer la fin de partie</Button>
        </div>
      </section>
    </div>
  )
}
