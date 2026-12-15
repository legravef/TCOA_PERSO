import { describe, expect, it } from 'vitest'
import { applyVariants } from '@/domain/catalog'
import { DEFAULT_CONFIG, runGame } from './run'

describe('simulateur', () => {
  it('rejoue la même partie avec la même graine', () => {
    const a = runGame(DEFAULT_CONFIG, 'test#1')
    const b = runGame(DEFAULT_CONFIG, 'test#1')
    expect(a).toEqual(b)
  })
  it('aucune partie invalide, de 7 à 12 joueurs, avec chaque Grand Prêtre', () => {
    for (let i = 0; i < 4; i++) {
      for (const players of [7, 8, 9, 10, 11, 12] as const) {
        for (const forcePriest of ['castro', 'nyarla']) {
          const r = runGame({ ...DEFAULT_CONFIG, players, forcePriest }, `test#${players}#${forcePriest}#${i}`)
          expect(r.error ?? '').toBe('')
          expect(['investigator', 'cultist', 'unresolved']).toContain(r.winner)
        }
      }
    }
  }, 60_000)
  it('la variante « la Folie bloque les actions » tourne sans erreur', () => {
    for (let i = 0; i < 20; i++) expect(runGame({ ...DEFAULT_CONFIG, variants: ['folie_bloque'] }, `v#${i}`).error ?? '').toBe('')
  })
})

describe('variantes V1.1 et contrôles', () => {
  it('à graine égale, les préréglages jouent les mêmes compositions (rôle échangé près)', () => {
    for (let i = 0; i < 10; i++) {
      const a = runGame({ ...DEFAULT_CONFIG, players: 10 }, `pair#${i}`)
      const d = runGame({ ...DEFAULT_CONFIG, players: 10, variants: ['temoin_ancre', 'justicier'] }, `pair#${i}`)
      expect(d.error ?? '').toBe('')
      expect(d.roles).toEqual(applyVariants(a.roles, ['temoin_ancre', 'justicier']))
    }
  })
  it('les rôles de variante et les contrôles tournent sans erreur', () => {
    const cfgs = [
      { forceRole: 'ammi_ancre', variants: ['temoin_ancre'] },
      { forceRole: 'justicier', variants: ['justicier'] },
      { controls: { noGoodPowers: true } },
      { controls: { noServantPowers: true } },
    ]
    for (const extra of cfgs) for (let i = 0; i < 8; i++) {
      const r = runGame({ ...DEFAULT_CONFIG, players: 8, ...extra }, `v11#${i}`)
      expect(r.error ?? '', JSON.stringify(extra)).toBe('')
      expect(['investigator', 'cultist']).toContain(r.winner)
    }
  })
})
