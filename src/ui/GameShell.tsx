import { useState, type ReactNode } from 'react'
import { Button } from '@/ui/components/Button'
import { useGameStore } from '@/state/store'
import { Modal, livingCounts } from '@/ui/components/common'
import { JournalPanel } from '@/ui/components/Panels'
import { moodOf, type Mood } from '@/ui/mood'
import { DayScreen } from '@/ui/screens/DayScreen'
import { EndScreen, VictoryCheck } from '@/ui/screens/EndScreen'
import { HomeScreen } from '@/ui/screens/HomeScreen'
import { GrimoireOverlay } from '@/ui/components/GrimoireOverlay'
import { NightScreen } from '@/ui/screens/NightScreen'
import { RoleReferenceScreen } from '@/ui/screens/RoleReferenceScreen'
import { SetupScreen } from '@/ui/screens/SetupScreen'

type Drawer = 'grimoire' | 'journal' | null

export function GameShell() {
  const game = useGameStore((s) => s.game)
  const error = useGameStore((s) => s.error)
  const clearError = useGameStore((s) => s.clearError)
  const undo = useGameStore((s) => s.undo)
  const canUndo = useGameStore((s) => s.undoStack.length > 0)
  const closeGame = useGameStore((s) => s.closeGame)
  const [view, setView] = useState<'home' | 'reference'>('home')
  const [drawer, setDrawer] = useState<Drawer>(null)
  const [menu, setMenu] = useState(false)

  // Bascule nuit/jour : on la détecte au rendu pour jouer le voile une seule fois par changement.
  const mood = moodOf(game)
  const [seenMood, setSeenMood] = useState(mood)
  const [veil, setVeil] = useState<Mood | null>(null)
  if (mood !== seenMood) {
    setSeenMood(mood)
    setVeil(game ? mood : null)
  }

  if (view === 'reference') return <RoleReferenceScreen onBack={() => setView('home')} />
  if (!game) return <HomeScreen onReference={() => setView('reference')} />

  let screen: ReactNode
  switch (game.phase) {
    case 'SETUP': screen = <SetupScreen />; break
    case 'NIGHT': screen = <NightScreen onOpenGrimoire={() => setDrawer('grimoire')} />; break
    case 'DAWN':
    case 'DISCUSSION':
    case 'NOMINATIONS':
    case 'EXECUTION_RESOLUTION': screen = <DayScreen onOpenGrimoire={() => setDrawer('grimoire')} />; break
    case 'GAME_OVER': screen = game.win?.confirmed ? <EndScreen onHome={closeGame} /> : <VictoryCheck />; break
  }
  const counts = livingCounts(game)
  const started = game.phase !== 'SETUP'

  function open(d: Drawer) {
    setDrawer(d)
    setMenu(false)
  }

  return (
    <div className="scene flex min-h-screen flex-col" data-mood={mood}>
      {veil && (
        <div className="mood-veil" data-next={veil} aria-hidden="true" onAnimationEnd={(e) => { if (e.target === e.currentTarget) setVeil(null) }}>
          <p className="font-display text-5xl italic">{veil === 'day' ? "L'aube se lève" : 'La nuit tombe'}</p>
        </div>
      )}
      <header className="relative z-30 px-3 pt-2">
        <div className="mx-auto flex max-w-6xl items-center gap-1">
          {started && (
            <p className="font-caps text-sm text-ink-1">{counts.investigators + counts.cultists} vivants</p>
          )}
          <Button variant="ghost" className="ml-auto px-3 py-1.5 text-sm" disabled={!canUndo} onClick={undo}>↶ Annuler</Button>
          <div className="relative">
            <Button variant="ghost" className="px-3 py-1.5 text-sm" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>☰ Menu</Button>
            {menu && (
              <div className="panel absolute right-0 top-full z-40 mt-1 flex w-40 flex-col bg-surface-1 p-1.5" role="menu">
                {started && <Button role="menuitem" variant="ghost" className="relative z-10 px-3 py-2 text-left text-sm" onClick={() => open('grimoire')}>Grimoire</Button>}
                {started && <Button role="menuitem" variant="ghost" className="relative z-10 px-3 py-2 text-left text-sm" onClick={() => open('journal')}>Journal</Button>}
                <Button role="menuitem" variant="ghost" className="relative z-10 px-3 py-2 text-left text-sm" onClick={closeGame}>Quitter</Button>
              </div>
            )}
          </div>
        </div>
        {error && (
          <div role="alert" className="panel mx-auto mt-2 flex max-w-6xl items-start gap-2 border-danger/70 bg-danger/10 px-3 py-2 text-sm">
            <span className="flex-1">{error}</span>
            <button onClick={clearError} aria-label="Fermer" className="relative z-10 text-ink-2 hover:text-ink-0">✕</button>
          </div>
        )}
      </header>
      <main className="flex-1 px-4 py-3">{screen}</main>

      {drawer === 'grimoire' && <GrimoireOverlay onClose={() => setDrawer(null)} />}
      {drawer === 'journal' && (
        <Modal title="Journal du MJ" onClose={() => setDrawer(null)}>
          <JournalPanel />
        </Modal>
      )}
    </div>
  )
}
