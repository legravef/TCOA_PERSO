import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useGameStore } from './store'
import { GameShell } from '@/ui/GameShell'
import { assignRoles, checkComposition, createGame, currentStep, setPlayers, startGame, stepSpec, submitStep } from '@/domain/engine'

beforeEach(() => {
  localStorage.clear()
  useGameStore.setState({ game: null, undoStack: [], saves: [], error: null })
})
afterEach(cleanup)

/** Le MJ reprend la tablette : appui maintenu sur le bouton de l'écran tampon (un simple toucher ne suffit pas). */
function mjResume() {
  vi.useFakeTimers()
  try {
    fireEvent.pointerDown(screen.getByRole('button', { name: /maintenir appuyé/ }))
    act(() => { vi.advanceTimersByTime(800) })
  } finally {
    vi.useRealTimers()
  }
}

/**
 * Avance d'un réveil. Le Grand Prêtre est passé avec « Ne fait rien ». Un autre personnage choisit
 * sur la tablette (premier joueur possible), rend la tablette, puis le MJ lui montre la réponse s'il y en a une.
 */
function advance() {
  // Nuit 1 : le Culte se reconnaît (Servants, puis Grand Prêtre et bluffs), avec l'écran tampon après chacun.
  const cult = screen.queryByText(/leur Grand Prêtre$/)
  if (cult) {
    fireEvent.click(cult)
    fireEvent.click(screen.getByRole('dialog', { name: 'Les Servants du Culte' }))
    mjResume()
    fireEvent.click(screen.getByText(/Montrer au Grand Prêtre ses Servants/))
    fireEvent.click(screen.getByText('Suivant : tes bluffs'))
    fireEvent.click(screen.getByRole('dialog', { name: 'Bluffs du Grand Prêtre' }))
    mjResume()
    return
  }
  const skip = screen.queryByText('Ne fait rien')
  if (skip) { fireEvent.click(skip); return }
  const tablet = screen.queryByText(/^Tendre la tablette à /)
  if (tablet) {
    fireEvent.click(tablet)
    const dialog = screen.getByRole('dialog')
    const confirm = screen.getByText('Confirmer mon choix')
    for (const seat of Array.from(dialog.querySelectorAll<HTMLButtonElement>('.table-root button:not([disabled])'))) {
      if (!(confirm as HTMLButtonElement).disabled) break
      fireEvent.click(seat)
    }
    fireEvent.click((confirm as HTMLButtonElement).disabled ? screen.getByText('Ne rien faire cette nuit') : confirm)
    // La réponse s'affiche aussitôt sur la tablette ; le joueur la masque, puis rend la tablette.
    const answer = screen.queryByRole('dialog', { name: 'Réponse du meneur de jeu' })
    if (answer) fireEvent.click(answer)
    mjResume()
    return
  }
  // Cibles désignées par le MJ (Archiviste) : il touche des joueurs jusqu'à ce qu'une action soit possible.
  const NEXT = /^(Réveil suivant|Terminer la nuit)$/
  for (const seat of Array.from(document.querySelectorAll<HTMLButtonElement>('main .table-root button:not([disabled])'))) {
    if (screen.queryByText(/^Montrer la réponse/)) break
    const nb = screen.queryByText(NEXT) as HTMLButtonElement | null
    if (nb && !nb.disabled) break
    fireEvent.click(seat)
  }
  const show = screen.queryByText(/^Montrer la réponse/)
  if (show) { fireEvent.click(show); fireEvent.click(screen.getByRole('dialog')); mjResume(); return }
  fireEvent.click(screen.getByText(NEXT))
}

describe('store Arkham', () => {
  it('le mode test donne une composition valide à 7', () => {
    for (let i = 0; i < 20; i++) {
      useGameStore.getState().newTestGame()
      const g = useGameStore.getState().game!
      expect(g.players).toHaveLength(7)
      expect(checkComposition(g.players.map((p) => p.roleId!), 7).errors).toEqual([])
    }
  })

  it('reprend une partie sauvegardée avec le même état', () => {
    const s = useGameStore.getState()
    s.newTestGame(() => 0.3)
    s.apply((g) => startGame(g))
    const before = useGameStore.getState().game!
    expect(before.phase).toBe('NIGHT')
    s.closeGame()
    const [entry] = useGameStore.getState().saves
    useGameStore.getState().loadGame(entry!.id)
    expect(useGameStore.getState().game).toEqual(before)
  })

  it('annule la dernière action', () => {
    const s = useGameStore.getState()
    s.newTestGame()
    s.apply((g) => startGame(g))
    useGameStore.getState().undo()
    expect(useGameStore.getState().game!.phase).toBe('SETUP')
  })

  it('affiche l’erreur de règle sans modifier la partie', () => {
    const s = useGameStore.getState()
    s.newTestGame()
    s.apply((g) => startGame(g))
    const g = useGameStore.getState().game!
    const step = currentStep(g)!
    const wrong = g.night!.steps.at(-1)!
    const ok = useGameStore.getState().apply((x) => submitStep(x, wrong.id === step.id ? 'inconnu' : wrong.id, { targetIds: [] }))
    expect(ok).toBe(false)
    expect(useGameStore.getState().error).toMatch(/réveil/)
    expect(useGameStore.getState().game).toEqual(g)
  })

  it('exporte puis réimporte une partie', () => {
    const s = useGameStore.getState()
    s.newTestGame()
    const json = useGameStore.getState().exportGame()!
    const original = useGameStore.getState().game!
    useGameStore.getState().closeGame()
    useGameStore.getState().importGame(json)
    expect(useGameStore.getState().game).toEqual(original)
  })
})

describe('UI Arkham', () => {
  it('joue la nuit 1 guidée, puis le jour façon BotC, jusqu’à la nuit 2', () => {
    render(<GameShell />)
    fireEvent.click(screen.getByText('Mode test MJ'))
    fireEvent.click(screen.getByText(/5\. Départ/))
    fireEvent.click(screen.getByText(/commencer la nuit 1/))
    expect(screen.getByText('Nuit 1')).toBeTruthy()
    // Réveil 1 : les Servants voient leur Grand Prêtre ; réveil 2 : le Grand Prêtre voit ses Servants puis ses bluffs.
    fireEvent.click(screen.getByText(/leur Grand Prêtre$/))
    fireEvent.click(screen.getByRole('dialog', { name: 'Les Servants du Culte' }))
    // Écran tampon : les Servants tiennent encore la tablette, l'étape suivante du MJ (Grand Prêtre, bluffs) reste cachée.
    expect(screen.queryByText(/Rendormez/)).toBeNull()
    mjResume()
    expect(screen.getByText(/Rendormez/)).toBeTruthy()
    fireEvent.click(screen.getByText(/Montrer au Grand Prêtre ses Servants/))
    fireEvent.click(screen.getByText('Suivant : tes bluffs'))
    fireEvent.click(screen.getByRole('dialog', { name: 'Bluffs du Grand Prêtre' }))
    // Bluffs masqués : écran tampon, puis réveil suivant quand le MJ reprend la main.
    expect(screen.getByRole('dialog', { name: 'Rendre la tablette' })).toBeTruthy()
    mjResume()
    expect(screen.queryByRole('heading', { name: 'Le Culte se reconnaît' })).toBeNull()
    for (let guard = 0; guard < 20 && !screen.queryByText('Résumé de la nuit'); guard++) {
      advance()
    }
    expect(screen.getByText('Personne n’est mort cette nuit.')).toBeTruthy()
    fireEvent.click(screen.getByText('Passer au jour'))
    expect(screen.getByText('Jour I')).toBeTruthy()
    fireEvent.click(screen.getByText('Le jour s’achève'))
    expect(screen.getByText(/a-t-il condamné/)).toBeTruthy()
    fireEvent.click(screen.getByText('Personne n’a été condamné'))
    fireEvent.click(screen.getByText('Sceller le verdict : aucune exécution'))
    fireEvent.click(screen.getByText(/^Faire tomber la nuit/))
    expect(useGameStore.getState().game!.nightNumber).toBe(2)
  })

  it('enregistre une exécution choisie à table', () => {
    useGameStore.getState().newTestGame(() => 0.42)
    useGameStore.getState().apply((g) => startGame(g, () => 0))
    render(<GameShell />)
    for (let guard = 0; guard < 20 && !screen.queryByText('Résumé de la nuit'); guard++) advance()
    fireEvent.click(screen.getByText('Passer au jour'))
    const g = useGameStore.getState().game!
    const victim = g.players.find((p) => p.faction === 'investigator' && p.alive)!
    fireEvent.click(screen.getByText('Le jour s’achève'))
    fireEvent.click(screen.getByRole('button', { name: `Exécuter ${victim.name}` }))
    fireEvent.click(screen.getByText(`Sceller le verdict : exécuter ${victim.name}`))
    expect(screen.getByText('La partie continue')).toBeTruthy()
    fireEvent.click(screen.getByText(/^Faire tomber la nuit/))
    const after = useGameStore.getState().game!
    expect(after.players.find((p) => p.id === victim.id)!.alive).toBe(false)
    expect(after.phase).toBe('NIGHT')
  })
})

describe('Folie sur la tablette', () => {
  it('le joueur fou voit aussitôt une réponse fausse, et le journal garde la vérité', () => {
    // Le Corrupteur (curwen) frappe l'Archiviste de Folie avant son réveil, puis on rejoue son réveil à l'écran.
    const roles = ['armitage', 'peaslee', 'zann', 'angell', 'olmstead', 'curwen', 'castro']
    let g = setPlayers(createGame(), roles)
    g = startGame(assignRoles(g, Object.fromEntries(g.players.map((p, i) => [p.id, roles[i]!]))), () => 0)
    const armitage = g.players.find((p) => p.roleId === 'armitage')!
    for (let guard = 0; guard < 20 && currentStep(g)!.roleId !== 'armitage'; guard++) {
      const step = currentStep(g)!
      const spec = stepSpec(g, step)
      g = submitStep(g, step.id, step.roleId === 'curwen' ? { targetIds: [armitage.id] }
        : spec.count === 0 ? { targetIds: [] } : spec.optional ? { targetIds: [], passed: true } : { targetIds: spec.candidates.slice(0, spec.count).map((c) => c.id) })
    }
    expect(g.folie?.playerId).toBe(armitage.id)
    useGameStore.setState({ game: g })
    render(<GameShell />)
    // Le MJ est prévenu avant de tendre la tablette, « mentir » est le choix par défaut.
    expect(screen.getByText(/Frappé de Folie · à décider avant de tendre la tablette/)).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'Réponse en cas de Folie' })).toBeTruthy()
    advance()
    const record = useGameStore.getState().game!.night!.records.find((r) => r.roleId === 'armitage')!
    expect(record.mad).toBe(true)
    expect(record.truth).not.toBeNull()
    expect(record.given).not.toBeNull()
    expect(record.given).not.toBe(record.truth)
  })
})

describe('écrans montrés aux joueurs', () => {
  it('l’écran privé du Grand Prêtre ne montre aucun rôle d’un autre joueur ni aucun état', async () => {
    const { ARKHAM_ROLES } = await import('@/domain/catalog')
    useGameStore.getState().newTestGame(() => 0.42)
    useGameStore.getState().apply((g) => startGame(g, () => 0))
    render(<GameShell />)
    for (let guard = 0; guard < 20 && !screen.queryByText('Résumé de la nuit'); guard++) advance()
    fireEvent.click(screen.getByText('Passer au jour'))
    fireEvent.click(screen.getByText('Le jour s’achève'))
    fireEvent.click(screen.getByText('Personne n’a été condamné'))
    fireEvent.click(screen.getByText('Sceller le verdict : aucune exécution'))
    fireEvent.click(screen.getByText(/^Faire tomber la nuit/))
    for (let guard = 0; guard < 20 && !screen.queryByText('Écran privé du joueur'); guard++) advance()
    const g = useGameStore.getState().game!
    const actor = g.players.find((p) => p.id === currentStep(g)!.playerId)!
    fireEvent.click(screen.getByText(/^Tendre la tablette à /))
    const dialog = screen.getByRole('dialog')
    const others = ARKHAM_ROLES.filter((r) => r.id !== actor.roleId).map((r) => r.name)
    for (const name of others) expect(dialog.textContent).not.toContain(name)
    expect(dialog.textContent).not.toMatch(/Folie|Culte \d|vivants/)
    expect(dialog.querySelectorAll('img[alt="mort"]').length).toBe(0)
  })
})

describe('aucune fuite au passage de la tablette', () => {
  it('un toucher sur l’écran tampon ne rend pas la main au MJ', () => {
    useGameStore.getState().newTestGame(() => 0.42)
    useGameStore.getState().apply((g) => startGame(g, () => 0))
    render(<GameShell />)
    fireEvent.click(screen.getByText(/leur Grand Prêtre$/))
    fireEvent.click(screen.getByRole('dialog', { name: 'Les Servants du Culte' }))
    const hold = screen.getByRole('button', { name: /maintenir appuyé/ })
    fireEvent.click(hold)
    fireEvent.pointerDown(hold)
    fireEvent.pointerUp(hold)
    expect(screen.getByRole('dialog', { name: 'Rendre la tablette' })).toBeTruthy()
    expect(screen.queryByText(/Rendormez/)).toBeNull()
  })

  it('la révélation des rôles se fait sans aucune commande du MJ', () => {
    render(<GameShell />)
    fireEvent.click(screen.getByText('Mode test MJ'))
    fireEvent.click(screen.getByText(/4\. Révélation/))
    const first = useGameStore.getState().game!.players[0]!
    fireEvent.click(screen.getByText(`Tendre la tablette à ${first.name}`))
    const dialog = screen.getByRole('dialog', { name: `Révélation · ${first.name}` })
    expect(dialog.textContent).not.toMatch(/Passer cette étape|Annuler|Menu|Attribution/)
    fireEvent.click(screen.getByText(/révéler mon rôle/))
    expect(screen.getByRole('dialog').textContent).toContain('J’ai lu')
  })

  it('le jour, la table et la grille d’exécution ne montrent ni rôle ni camp', async () => {
    const { ARKHAM_ROLES } = await import('@/domain/catalog')
    useGameStore.getState().newTestGame(() => 0.42)
    useGameStore.getState().apply((g) => startGame(g, () => 0))
    render(<GameShell />)
    for (let guard = 0; guard < 20 && !screen.queryByText('Résumé de la nuit'); guard++) advance()
    fireEvent.click(screen.getByText('Passer au jour'))
    expect(screen.getByText('Jour I')).toBeTruthy()
    const table = document.querySelector('main .table-root')!
    expect(table.querySelectorAll('.seat-role').length).toBe(0)
    expect(table.querySelectorAll('.token-investigator, .token-cultist').length).toBe(0)
    expect(table.textContent).not.toMatch(/Inv\.|Culte/)
    const names = ARKHAM_ROLES.map((r) => r.name)
    fireEvent.click(screen.getByText('Le jour s’achève'))
    for (const b of screen.getAllByRole('button', { name: /^Exécuter / })) {
      for (const n of names) expect(b.textContent).not.toContain(n)
    }
  })
})
