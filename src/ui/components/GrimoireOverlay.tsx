import { Button } from './Button'
import { Grimoire, JournalPanel, PlayersPanel } from './Panels'

/**
 * Grimoire du MJ en superposition (comme dans l'app BotC) : on y accède depuis la nuit ou le jour
 * sans démonter l'écran en cours, donc sans perdre sa place dans la nuit.
 */
export function GrimoireOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-surface-0" role="dialog" aria-modal="true" aria-label="Grimoire du MJ">
      <div data-mood="night" className="scene min-h-full px-4 pb-10 pt-3">
        <header className="mx-auto flex max-w-3xl items-center gap-3 border-b border-border pb-3">
          <div>
            <h1 className="font-display text-3xl leading-none">Grimoire du MJ</h1>
            <p className="text-xs text-ink-2">Privé : ne le montrez qu’à vous-même. Touchez un joueur pour voir sa fiche.</p>
          </div>
          <Button variant="ghost" className="ml-auto" onClick={onClose}>← Retour</Button>
        </header>
        <div className="mx-auto mt-4 flex max-w-3xl flex-col gap-5">
          <Grimoire />
          <PlayersPanel />
          <details className="panel bg-surface-1/70 p-4">
            <summary className="font-caps relative z-10 cursor-pointer text-accent">Journal du MJ</summary>
            <div className="mt-3"><JournalPanel /></div>
          </details>
        </div>
      </div>
    </div>
  )
}
