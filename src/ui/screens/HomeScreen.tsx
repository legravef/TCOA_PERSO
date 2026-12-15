import { useMemo, useRef, useState } from 'react'
import { SCRIPTS, getRole } from '@/domain/catalog'
import type { Game, ScriptId } from '@/domain/types'
import { useGameStore } from '@/state/store'
import { readGame } from '@/state/persistence'
import { roleArt } from '@/ui/art'
import arkhamCover from '@/assets/couverture/arkham-v3.png'
import innsmouthCover from '@/assets/couverture/innsmouth-v3.png'
import abimeCover from '@/assets/couverture/abime-v3.png'
import './cover-art.css'

/** Trilogie de gravures ; titres et statuts composés en HTML. */
const COVERS: Record<ScriptId, string> = { arkham: arkhamCover, innsmouth: innsmouthCover, abime: abimeCover }
import { Modal } from '@/ui/components/common'
import { roman } from '@/ui/screens/NightScreen'

/** La collection : trois volumes, un seul jouable pour l'instant. */
const VOLUMES: { id: ScriptId; number: string; short: string; title: string; end: string; quote: string; text: string; emblem: string }[] = [
  { id: 'arkham', number: 'I', short: 'Arkham', title: 'Les Ombres', end: 'd’Arkham', quote: 'La vérité se cache parmi vous.', text: 'De sept à douze joueurs, un meneur de jeu, et un livre que lui seul a le droit de lire.', emblem: 'castro' },
  { id: 'innsmouth', number: 'II', short: 'Innsmouth', title: 'Les Masques', end: 'd’Innsmouth', quote: 'Chaque voix a son prix.', text: 'Derrière les portes du port, les alliances se nouent. Observez les votes, les promesses et ceux qui les trahissent.', emblem: 'obed' },
  { id: 'abime', number: 'III', short: 'L’Abîme', title: 'Les Murmures', end: 'de l’Abîme', quote: 'Certains secrets vous répondent.', text: 'Un message sans signature. Un pacte que personne n’avoue. Jusqu’où irez-vous pour savoir à qui vous fier ?', emblem: 'carter' },
]

const date = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })

/** « il y a 12 minutes » : depuis quand le marque-page est posé. */
function since(iso: string): string {
  const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })
  const s = (new Date(iso).getTime() - Date.now()) / 1000
  if (s > -60) return 'à l’instant'
  if (s > -3600) return rtf.format(Math.round(s / 60), 'minute')
  if (s > -86400) return rtf.format(Math.round(s / 3600), 'hour')
  return `le ${date(iso)}`
}

/** Où le livre s'est arrêté, en une ligne. */
function bookmark(g: Game): string {
  const alive = g.players.filter((p) => p.alive).length
  if (g.phase === 'SETUP') return `Préparation de la partie, ${g.players.length} joueurs inscrits.`
  const where = g.phase === 'NIGHT' ? `Nuit ${roman(g.nightNumber)}`
    : g.phase === 'GAME_OVER' ? 'Victoire à confirmer'
    : `Jour ${roman(g.dayNumber)}`
  return `${where}. ${g.players.length} joueurs, ${alive} vivants.`
}

export function HomeScreen({ onReference }: { onReference: () => void }) {
  const { newGame, newTestGame, saves, loadGame, deleteGame, importGame, error } = useGameStore()
  const [panel, setPanel] = useState<null | 'saves' | ScriptId>(null)
  const [selected, setSelected] = useState<ScriptId>('arkham')
  const [importError, setImportError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const sorted = useMemo(() => [...saves].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [saves])
  // Une partie terminée et confirmée ne se « rouvre » pas : elle reste aux archives.
  const open = useMemo(() => {
    const entry = sorted[0]
    const g = entry ? readGame(entry.id)?.game : undefined
    return entry && g && !g.win?.confirmed ? { entry, game: g } : null
  }, [sorted])
  const volume = VOLUMES.find((v) => v.id === selected)!
  const script = SCRIPTS.find((s) => s.id === selected)!
  // Le marque-page ne concerne que le volume jouable.
  const resume = script.playable ? open : null
  const draft = panel && panel !== 'saves' ? SCRIPTS.find((s) => s.id === panel) : undefined

  return (
    <div data-mood="night" data-scenario={selected} className="scene scenario-scene relative min-h-svh text-ink-0">
      <main className="mx-auto grid min-h-svh max-w-6xl items-center gap-12 px-8 py-14 md:grid-cols-[1fr_380px] md:px-14">
        <section className="screen-enter max-w-xl" key={selected}>
          {/* Le nom du jeu ressort (un cran plus grand, couleur d'os) ; le volume reste une mention discrète. */}
          <p className="font-caps text-sm text-ink-2"><span className="text-lg text-ink-0">The Cult of Arkham</span> · Volume {volume.number}</p>
          <h1 className="mt-5 font-display text-[clamp(3.5rem,7vw,5.2rem)] leading-[.95]">
            {resume ? <>Le livre<br /><i className="text-accent">est resté ouvert</i></> : <>{volume.title}<br /><i className="text-accent">{volume.end}</i></>}
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-ink-1">
            {resume
              ? <>{bookmark(resume.game)}<br />Marque-page posé {since(resume.entry.updatedAt)}.</>
              : <>{volume.quote} {volume.text}</>}
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
            {!script.playable
              ? <button type="button" className="btn btn-primary min-w-72 px-8 py-4 text-xl" onClick={() => setPanel(selected)}>Découvrir les personnages</button>
              : resume
                ? <>
                    <button type="button" className="btn btn-primary min-w-72 px-8 py-4 text-xl" onClick={() => loadGame(resume.entry.id)}>Rouvrir à la page</button>
                    <button type="button" className="quiet-link" onClick={() => newGame(selected)}>Commencer un nouveau livre</button>
                  </>
                : <button type="button" className="btn btn-primary min-w-72 px-8 py-4 text-xl" onClick={() => newGame(selected)}>Ouvrir une nouvelle partie</button>}
          </div>
          {!script.playable && <p className="mt-4 font-book italic text-ink-2">Volume en cours d’écriture : pas encore jouable dans l’app.</p>}

          <p className="mt-16 font-caps text-sm text-ink-2">Le scriptorium</p>
          <nav className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-3" aria-label="Outils du meneur de jeu">
            {script.playable
              ? <>
                  <button type="button" className="quiet-link" onClick={onReference}>Les {script.roles.length} rôles</button>
                  <a className="quiet-link" href={`${import.meta.env.BASE_URL}documentation-v1/fiche-roles-et-guide.pdf`} target="_blank" rel="noreferrer">La fiche à imprimer</a>
                </>
              : <>
                  <a className="quiet-link" href={`${import.meta.env.BASE_URL}scenarios-wip/${selected}-fiche.pdf`} target="_blank" rel="noreferrer">Fiche récapitulative</a>
                  <a className="quiet-link" href={`${import.meta.env.BASE_URL}scenarios-wip/${selected}-catalogue.html`} target="_blank" rel="noreferrer">Catalogue illustré</a>
                  <a className="quiet-link" href={`${import.meta.env.BASE_URL}scenarios-wip/emblemes.html`} target="_blank" rel="noreferrer">Galerie des emblèmes</a>
                </>}
            <button type="button" className="quiet-link" onClick={() => setPanel('saves')}>Les parties archivées{saves.length > 0 && ` (${saves.length})`}</button>
            <button type="button" className="quiet-link" onClick={() => file.current?.click()}>Importer une partie</button>
            {script.playable && <button type="button" className="quiet-link" onClick={() => newTestGame()}>Mode test MJ</button>}
          </nav>
          {(error || importError) && <p className="mt-6 text-danger" role="alert">{importError || error}</p>}
        </section>

        <aside>
          <div className={`cover cover-art screen-enter hidden md:flex ${script.playable ? '' : 'cover-draft'}`} key={selected} aria-hidden="true">
            <img className="cover-artwork" src={COVERS[selected]} alt="" decoding="async" />
            <p className="cover-art-title font-display text-[2.6rem] leading-none">{volume.title}<br /><i>{volume.end}</i></p>
            <p className="cover-art-meta font-caps text-sm text-ink-2">Volume {volume.number} · {script.playable ? 'jouable' : 'en écriture'}</p>
          </div>

          <p className="mt-8 text-center font-caps text-sm text-ink-2">La collection</p>
          <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Choisir un scénario">
            {VOLUMES.map((v) => {
              const playable = SCRIPTS.find((s) => s.id === v.id)?.playable
              const on = v.id === selected
              return (
                <button key={v.id} type="button" role="radio" aria-checked={on} data-volume={v.id} className={`volume-tab ${on ? 'volume-tab-on' : ''}`} onClick={() => setSelected(v.id)}>
                  <img className="volume-cover-thumb" src={COVERS[v.id]} alt="" decoding="async" />
                  <span className="font-display text-2xl leading-none">{v.number}</span>
                  <span className="font-caps text-xs">{v.short}</span>
                  <span className={`font-book text-sm italic ${playable ? 'text-accent' : 'text-ink-2'}`}>{playable ? 'Jouable' : 'Bientôt'}</span>
                </button>
              )
            })}
          </div>
        </aside>
      </main>

      <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Fichier de sauvegarde"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          const input = e.currentTarget
          setImportError('')
          try { if (f) importGame(await f.text()) } catch { setImportError('Impossible de lire ce fichier. Choisissez une sauvegarde JSON valide.') }
          input.value = ''
        }} />

      {panel === 'saves' && (
        <Modal title="Les parties archivées" scenario={selected} onClose={() => setPanel(null)}>
          {sorted.length ? (
            <ul className="divide-y divide-border">
              {sorted.map((s, i) => (
                <li key={s.id} className="flex items-center justify-between gap-4 py-3">
                  <button type="button" className="text-left" onClick={() => { setPanel(null); loadGame(s.id) }}>
                    <span className="block font-display text-xl">Partie du {date(s.updatedAt)}</span>
                    <span className="font-book italic text-ink-2">Sauvegarde {i + 1} · rouvrir</span>
                  </button>
                  <button type="button" className="quiet-link text-base" aria-label={`Supprimer la sauvegarde ${i + 1}`}
                    onClick={() => { if (window.confirm('Supprimer définitivement cette partie ?')) deleteGame(s.id) }}>Supprimer</button>
                </li>
              ))}
            </ul>
          ) : <p className="font-book text-lg italic text-ink-2">Aucune partie pour le moment. Votre prochaine enquête apparaîtra ici.</p>}
        </Modal>
      )}

      {draft && (
        <Modal title={draft.label} scenario={draft.id} onClose={() => setPanel(null)}>
          <p className="mb-3 font-book italic text-ink-2">Scénario en cours d’écriture : pouvoirs candidats, susceptibles d’évoluer.</p>
          <p className="mb-4 flex gap-5">
            <a className="quiet-link text-base" href={`${import.meta.env.BASE_URL}scenarios-wip/${draft.id}-fiche.pdf`} target="_blank" rel="noreferrer">Fiche récapitulative</a>
            <a className="quiet-link text-base" href={`${import.meta.env.BASE_URL}scenarios-wip/${draft.id}-catalogue.html`} target="_blank" rel="noreferrer">Catalogue illustré</a>
          </p>
          <ul className="space-y-3">
            {draft.roles.map((id) => getRole(id)).filter((r) => !!r).map((r) => (
              <li key={r.id} className="flex gap-3">
                <img className="h-12 w-12 shrink-0 object-contain" src={roleArt(r.id)} alt="" />
                <div>
                  <p className="font-display text-lg leading-tight">{r.name} <i className="text-ink-2">{r.character}</i></p>
                  <p className="text-sm text-ink-1">{r.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  )
}
