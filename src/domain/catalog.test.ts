import { describe, expect, it } from 'vitest'
import { CATEGORIES, PLAYABLE_ROLES, PRESETS, ROLES, SCRIPTS, applyVariants, getRole, isPlayable } from './catalog'
import { checkComposition } from './engine'

describe('catalogue canonique (§9.2)', () => {
  it('chaque script a 22 rôles : 12 Investigateurs, 4 Marqués, 4 Servants, 2 Grands Prêtres', () => {
    expect(SCRIPTS.map((s) => s.id)).toEqual(['arkham', 'innsmouth', 'abime'])
    for (const s of SCRIPTS) {
      expect(s.roles, s.id).toHaveLength(22)
      expect(new Set(s.roles).size).toBe(22)
      const count = Object.fromEntries(CATEGORIES.map((c) => [c, s.roles.filter((id) => getRole(id)?.category === c).length]))
      expect(count, s.id).toEqual({ investigator: 12, marked: 4, servant: 4, priest: 2 })
    }
  })
  it('47 rôles distincts, identifiants uniques, tous référencés par au moins un script', () => {
    expect(new Set(ROLES.map((r) => r.id)).size).toBe(ROLES.length)
    // Le Témoin ancré (variante) est une version révisée, hors catalogue : il n'appartient à aucun script.
    const catalogue = ROLES.filter((r) => r.scripts.length > 0)
    expect(catalogue).toHaveLength(47)
    expect(ROLES.filter((r) => !r.scripts.length).map((r) => r.id)).toEqual(['ammi_ancre'])
    for (const r of catalogue) expect(SCRIPTS.some((s) => s.roles.includes(r.id)), r.id).toBe(true)
  })
  it('Archiviste et Leurre sont dans les trois scripts', () => {
    for (const id of ['angell', 'danforth']) expect(getRole(id)!.scripts).toEqual(['arkham', 'innsmouth', 'abime'])
  })
  it('variantes : chaque préréglage échange des rôles existants, la V1 reste intacte', () => {
    const arkham = SCRIPTS.find((s) => s.id === 'arkham')!
    expect(applyVariants(arkham.roles, [])).toEqual(arkham.roles)
    for (const p of PRESETS) {
      const roles = applyVariants(arkham.roles, p.variants)
      expect(roles, p.id).toHaveLength(22)
      for (const id of roles) expect(isPlayable(getRole(id), p.variants), `${p.id} ${id}`).toBe(true)
    }
    expect(applyVariants(arkham.roles, ['temoin_ancre', 'justicier'])).toEqual(expect.arrayContaining(['ammi_ancre', 'justicier']))
    expect(isPlayable(getRole('willett'), ['justicier'])).toBe(false)
    expect(isPlayable(getRole('justicier'), [])).toBe(false)
  })
  it('seul Arkham est jouable : tous ses rôles ont un pouvoir de référence', () => {
    const arkham = SCRIPTS.find((s) => s.id === 'arkham')!
    expect(arkham.playable).toBe(true)
    for (const id of arkham.roles) expect(getRole(id)!.status, id).toBe('reference')
    expect(PLAYABLE_ROLES.map((r) => r.id).sort()).toEqual([...arkham.roles].sort())
    for (const s of SCRIPTS.filter((x) => x.id !== 'arkham')) expect(s.playable).toBe(false)
  })
  it('Arkham propose 8 tables toutes faites à chaque taille, sans aucun avertissement de composition', () => {
    const arkham = SCRIPTS.find((s) => s.id === 'arkham')!
    for (const n of [7, 8, 9, 10, 11, 12]) {
      const tables = arkham.tables!.filter((t) => t.players === n && t.label !== 'Exploration à 10')
      expect(tables.length, `${n} joueurs`).toBe(8)
      for (const t of tables) {
        expect(checkComposition(t.roles, n, 'arkham').warnings, `${t.label} à ${n}`).toEqual([])
        expect(t.bluffs!.length).toBe(3)
        expect(t.ideal).toBeDefined()
      }
    }
    // Chaque taille a au moins deux tables conseillées.
    for (const n of [7, 8, 9, 10, 11, 12]) {
      expect(arkham.tables!.filter((t) => t.players === n && t.ideal && t.ideal[0] <= n && n <= t.ideal[1]).length, `${n} joueurs`).toBeGreaterThanOrEqual(2)
    }
  })
  it('les tables conseillées sont valides et leurs bluffs absents de la table', () => {
    for (const s of SCRIPTS) {
      for (const t of s.tables ?? []) {
        expect(checkComposition(t.roles, t.players, s.id).errors, t.label).toEqual([])
        for (const b of t.bluffs ?? []) {
          expect(t.roles).not.toContain(b)
          expect(s.roles).toContain(b)
          expect(getRole(b)!.category).toBe('investigator')
        }
      }
    }
  })
})
