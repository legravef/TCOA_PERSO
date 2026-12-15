import { describe, expect, it } from 'vitest'
import { checkComposition } from '@/domain/engine'
import { analyse, auditConfig, guaranteedDays, legalSets } from './audit'

describe('auditeur statique', () => {
  it('énumère exactement les compositions légales (7 j., 5/0/1/1 : C(12,5) × C(4,1) × C(2,1))', () => {
    const r = auditConfig(7, 0, 'A')
    expect(r.sets).toBe(792 * 4 * 2)
    let checked = 0
    for (const roles of legalSets({ investigator: 5, marked: 0, servant: 1, priest: 1 }, [])) {
      if (checked++ % 97 === 0) expect(checkComposition(roles, 7, 'arkham').errors).toEqual([])
    }
  })
  it('les variantes échangent les rôles dans l’énumération', () => {
    const sets = [...legalSets({ investigator: 5, marked: 0, servant: 1, priest: 1 }, ['temoin_ancre', 'justicier'])]
    expect(sets.some((s) => s.includes('ammi_ancre') && s.includes('justicier'))).toBe(true)
    expect(sets.some((s) => s.includes('ammi') || s.includes('willett'))).toBe(false)
  })
  it('signale sans interdire : dépendances, absence de faux, protections', () => {
    const a = analyse(['willett', 'zann', 'west', 'danforth', 'armitage', 'suydam', 'castro'])
    expect(a.flags.join('\n')).toMatch(/Aliéniste sans Corrupteur/)
    expect(a.flags.join('\n')).toMatch(/Aucune source mécanique de faux/)
    expect(a.flags.join('\n')).toMatch(/3 pouvoirs ou plus/)
    expect(a.infoBound).toEqual([2, 2, 2])
  })
  it('occasions garanties d’exécution : une journée par paire de morts', () => {
    expect([7, 8, 9, 10, 11, 12].map((n) => guaranteedDays(n))).toEqual([3, 3, 4, 4, 5, 5])
    expect(guaranteedDays(7, 2)).toBe(5)
  })
})
