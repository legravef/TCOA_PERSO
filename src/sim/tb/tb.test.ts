import { describe, expect, it } from 'vitest'
import { Rng } from '../rng'
import { DEFAULT_ST, TbGame, sampleTbComposition, type TbAgent, type TbStoryteller } from './engine'
import { TB_DISTRIBUTION, roleKind, type TbRoleId } from './roles'

/** Conteur honnête et sans détour : aucune réponse fausse, aucune apparence trompeuse. */
const HONEST: TbStoryteller = { mjLie: 0, recluseEvil: 0, spyGood: 0, mayorBounce: 0 }

/** Agent scripté : les choix imposés par capacité, sinon les premiers candidats (jamais soi-même). */
function scripted(picks: Partial<Record<TbRoleId, string[]>> = {}): TbAgent {
  return {
    choose: (_g, p, ability, count, cands) => {
      const want = picks[ability]
      if (want && want.length === count && want.every((x) => cands.includes(x))) return want
      const pool = cands.filter((x) => x !== p.id)
      return (pool.length >= count ? pool : cands).slice(0, count)
    },
  }
}

const randomAgent = (rng: Rng): TbAgent => ({ choose: (_g, _p, _a, count, cands) => rng.shuffle(cands).slice(0, count) })

/** Exécute `target` au jour en cours (tous les vivants votent). */
function executeToday(g: TbGame, nominator: string, target: string): string | null {
  g.startDay()
  if (!g.nominate(nominator, target)) g.vote(target, g.alive().map((p) => p.id))
  return g.endDay()
}

describe('Trouble Brewing · mise en place', () => {
  it('répartition officielle, Baron compris (+2 Étrangers)', () => {
    const rng = new Rng('compo')
    for (let i = 0; i < 300; i++) {
      for (const n of [7, 8, 9, 10, 11, 12]) {
        const roles = sampleTbComposition(n, rng)
        const count = (k: string) => roles.filter((r) => roleKind(r) === k).length
        const [tf, out, mi, de] = TB_DISTRIBUTION[n]!
        const baron = roles.includes('baron') ? 2 : 0
        expect(roles).toHaveLength(n)
        expect(new Set(roles).size).toBe(n)
        expect([count('townsfolk'), count('outsider'), count('minion'), count('demon')]).toEqual([tf - baron, out + baron, mi, de])
      }
    }
  })
  it('l’Ivrogne croit être un Villageois absent, qui n’est pas un bluff du Démon', () => {
    for (let i = 0; i < 50; i++) {
      const seated: TbRoleId[] = ['drunk', 'empath', 'chef', 'monk', 'slayer', 'poisoner', 'imp']
      const g = new TbGame(seated, `ivrogne#${i}`)
      const d = g.player('J1')
      expect(roleKind(d.believes)).toBe('townsfolk')
      expect(seated).not.toContain(d.believes)
      expect(g.bluffs).toHaveLength(3)
      expect(g.bluffs).not.toContain(d.believes)
      for (const b of g.bluffs) expect(seated).not.toContain(b)
    }
  })
  it('première nuit : le Mal se reconnaît, le Démon reçoit ses 3 bluffs', () => {
    const g = new TbGame(['washerwoman', 'empath', 'chef', 'monk', 'slayer', 'poisoner', 'imp'], 'n1', HONEST)
    const recs = g.runNight(scripted())
    const minion = recs.find((r) => r.ability === 'minion_info')!
    const demon = recs.find((r) => r.ability === 'demon_info')!
    expect(minion.info).toEqual({ k: 'evil_team', demon: 'J7', minions: ['J6'] })
    expect(demon.info).toMatchObject({ k: 'evil_team', demon: 'J7', minions: ['J6'] })
    expect((demon.info as { bluffs: string[] }).bluffs).toHaveLength(3)
  })
})

describe('Trouble Brewing · informations', () => {
  it('Cuisinier : paires de Mauvais voisins', () => {
    // Table circulaire : l'Empoisonneur (J1) et l'Imp (J7) sont voisins → 1 paire.
    const g = new TbGame(['poisoner', 'chef', 'empath', 'monk', 'slayer', 'soldier', 'imp'], 'chef', HONEST)
    const rec = g.runNight(scripted({ poisoner: ['J4'] })).find((r) => r.ability === 'chef')!
    expect(rec.info).toEqual({ k: 'chef', v: 1 })
  })
  it('Empathe : voisins vivants les plus proches, les morts sont sautés', () => {
    const g = new TbGame(['empath', 'chef', 'monk', 'slayer', 'soldier', 'poisoner', 'imp'], 'empathe', HONEST)
    expect(g.runNight(scripted({ poisoner: ['J4'] })).find((r) => r.ability === 'empath')!.info).toEqual({ k: 'empath', around: ['J7', 'J2'], v: 1 })
    // J2 exécuté : l'Empathe (J1) doit regarder J3 à sa place.
    executeToday(g, 'J3', 'J2')
    const rec = g.runNight(scripted({ poisoner: ['J4'], imp: ['J5'], monk: ['J5'] })).find((r) => r.ability === 'empath')!
    expect(rec.info).toEqual({ k: 'empath', around: ['J7', 'J3'], v: 1 })
  })
  it('Voyante : le Démon et le leurre répondent OUI', () => {
    const g = new TbGame(['fortune_teller', 'chef', 'monk', 'slayer', 'soldier', 'poisoner', 'imp'], 'voyante', HONEST, { redHerring: 'J3' })
    expect(g.runNight(scripted({ fortune_teller: ['J7', 'J2'], poisoner: ['J4'] })).find((r) => r.ability === 'fortune_teller')!.info).toMatchObject({ yes: true })
    const g2 = new TbGame(['fortune_teller', 'chef', 'monk', 'slayer', 'soldier', 'poisoner', 'imp'], 'voyante', HONEST, { redHerring: 'J3' })
    expect(g2.runNight(scripted({ fortune_teller: ['J3', 'J2'], poisoner: ['J4'] })).find((r) => r.ability === 'fortune_teller')!.info).toMatchObject({ yes: true })
    const g3 = new TbGame(['fortune_teller', 'chef', 'monk', 'slayer', 'soldier', 'poisoner', 'imp'], 'voyante', HONEST, { redHerring: 'J3' })
    expect(g3.runNight(scripted({ fortune_teller: ['J6', 'J2'], poisoner: ['J4'] })).find((r) => r.ability === 'fortune_teller')!.info).toMatchObject({ yes: false })
  })
  it('Lavandière, Bibliothécaire, Enquêteur : le vrai porteur figure dans la paire', () => {
    for (let i = 0; i < 30; i++) {
      const g = new TbGame(['washerwoman', 'librarian', 'investigator', 'monk', 'saint', 'poisoner', 'imp'], `paires#${i}`, HONEST)
      const recs = g.runNight(scripted({ poisoner: ['J4'] }))
      const pair = (a: string) => recs.find((r) => r.ability === a)!.info as { role: TbRoleId; a: string; b: string }
      const ww = pair('washerwoman')
      expect([ww.a, ww.b].map((x) => g.player(x).role)).toContain(ww.role)
      expect(pair('librarian')).toMatchObject({ role: 'saint' })
      expect([pair('librarian').a, pair('librarian').b]).toContain('J5')
      expect(pair('investigator')).toMatchObject({ role: 'poisoner' })
    }
  })
  it('Bibliothécaire sans Étranger en jeu : « aucun »', () => {
    const g = new TbGame(['librarian', 'chef', 'monk', 'slayer', 'soldier', 'poisoner', 'imp'], 'zero', HONEST)
    expect(g.runNight(scripted({ poisoner: ['J4'] })).find((r) => r.ability === 'librarian')!.info).toEqual({ k: 'pair', role: null, a: null, b: null })
  })
  it('Reclus : peut apparaître Mauvais (Empathe, Enquêteur)', () => {
    const st = { ...HONEST, recluseEvil: 1 }
    const g = new TbGame(['empath', 'recluse', 'investigator', 'monk', 'slayer', 'poisoner', 'imp'], 'reclus', st)
    const recs = g.runNight(scripted({ poisoner: ['J4'] }))
    expect(recs.find((r) => r.ability === 'empath')!.info).toMatchObject({ v: 2 }) // J7 (Imp) et J2 (Reclus)
    const inv = recs.find((r) => r.ability === 'investigator')!.info as { a: string; b: string }
    expect([inv.a, inv.b].some((x) => x === 'J2' || x === 'J6')).toBe(true)
  })
  it('Espion : voit le grimoire et peut apparaître Bon', () => {
    const g = new TbGame(['empath', 'chef', 'monk', 'slayer', 'soldier', 'imp', 'spy'], 'espion', { ...HONEST, spyGood: 1 })
    const recs = g.runNight(scripted())
    expect(recs.find((r) => r.ability === 'spy')!.info).toEqual({ k: 'grimoire' })
    expect(recs.find((r) => r.ability === 'empath')!.info).toMatchObject({ around: ['J7', 'J2'], v: 0 })
    expect(recs.find((r) => r.ability === 'chef')!.info).toEqual({ k: 'chef', v: 0 })
  })
  it('Croque-mort : rôle de l’exécuté de la veille ; Gardien des corbeaux : se réveille à sa mort', () => {
    const g = new TbGame(['undertaker', 'ravenkeeper', 'monk', 'slayer', 'soldier', 'poisoner', 'imp'], 'croque', HONEST)
    g.runNight(scripted({ poisoner: ['J4'] }))
    executeToday(g, 'J1', 'J4')
    const recs = g.runNight(scripted({ poisoner: ['J5'], monk: ['J5'], imp: ['J2'], ravenkeeper: ['J7'] }))
    expect(recs.find((r) => r.ability === 'undertaker')!.info).toEqual({ k: 'role', x: 'J4', role: 'slayer' })
    expect(recs.find((r) => r.ability === 'ravenkeeper')!.info).toEqual({ k: 'role', x: 'J7', role: 'imp' })
  })
})

describe('Trouble Brewing · Ivrogne et poison', () => {
  it('Ivrogne : information possiblement fausse, et sa capacité ne protège pas (faux Soldat)', () => {
    const g = new TbGame(['drunk', 'empath', 'chef', 'monk', 'slayer', 'poisoner', 'imp'], 'ivre', { ...HONEST, mjLie: 1 }, { drunkAs: 'soldier' })
    g.runNight(scripted({ poisoner: ['J2'] }))
    // L'Empathe empoisonné la nuit 1 reçoit une réponse fausse.
    const emp = g.records.find((r) => r.ability === 'empath')!
    expect(emp.falseOf).not.toBeNull()
    expect(emp.info).not.toEqual(emp.falseOf)
    g.startDay(); g.endDay()
    g.runNight(scripted({ poisoner: ['J3'], monk: ['J3'], imp: ['J1'] }))
    expect(g.player('J1').alive).toBe(false)
  })
  it('l’Ivrogne Empathe peut recevoir une réponse fausse', () => {
    const g = new TbGame(['drunk', 'chef', 'monk', 'slayer', 'soldier', 'poisoner', 'imp'], 'ivre2', { ...HONEST, mjLie: 1 }, { drunkAs: 'empath' })
    const rec = g.runNight(scripted({ poisoner: ['J4'] })).find((r) => r.playerId === 'J1')!
    expect(rec.ability).toBe('empath')
    expect(rec.falseOf).toEqual({ k: 'empath', around: ['J7', 'J2'], v: 1 })
  })
  it('Moine empoisonné : pas de protection ; Imp empoisonné : pas de meurtre', () => {
    const g = new TbGame(['monk', 'chef', 'empath', 'slayer', 'soldier', 'poisoner', 'imp'], 'poison', HONEST)
    g.runNight(scripted({ poisoner: ['J4'] }))
    g.startDay(); g.endDay()
    g.runNight(scripted({ poisoner: ['J1'], monk: ['J2'], imp: ['J2'] }))
    expect(g.player('J2').alive).toBe(false)
    g.startDay(); g.endDay()
    g.runNight(scripted({ poisoner: ['J7'], monk: ['J3'], imp: ['J4'] }))
    expect(g.player('J4').alive).toBe(true)
  })
  it('Moine et Soldat sobres : le meurtre échoue', () => {
    const g = new TbGame(['monk', 'chef', 'empath', 'slayer', 'soldier', 'poisoner', 'imp'], 'protec', HONEST)
    g.runNight(scripted({ poisoner: ['J4'] }))
    g.startDay(); g.endDay()
    g.runNight(scripted({ poisoner: ['J4'], monk: ['J2'], imp: ['J2'] }))
    expect(g.player('J2').alive).toBe(true)
    g.startDay(); g.endDay()
    g.runNight(scripted({ poisoner: ['J4'], monk: ['J3'], imp: ['J5'] }))
    expect(g.player('J5').alive).toBe(true)
  })
})

describe('Trouble Brewing · Démon, Femme écarlate, passation', () => {
  it('l’Imp se tue : la Femme écarlate devient l’Imp', () => {
    const g = new TbGame(['monk', 'chef', 'empath', 'slayer', 'soldier', 'scarlet_woman', 'imp'], 'passe', HONEST)
    g.runNight(scripted())
    g.startDay(); g.endDay()
    g.runNight(scripted({ monk: ['J2'], imp: ['J7'] }))
    expect(g.player('J7').alive).toBe(false)
    expect(g.player('J6').role).toBe('imp')
    expect(g.winner).toBeNull()
  })
  it('l’Imp se tue sans Sbire vivant : le Bien gagne', () => {
    const g = new TbGame(['monk', 'chef', 'empath', 'slayer', 'soldier', 'poisoner', 'imp'], 'passe2', HONEST)
    g.runNight(scripted({ poisoner: ['J4'] }))
    executeToday(g, 'J1', 'J6')
    g.runNight(scripted({ monk: ['J2'], imp: ['J7'] }))
    expect(g.winner).toBe('good')
  })
  it('Imp exécuté avec 5 vivants ou plus : la Femme écarlate le remplace ; à 4, le Bien gagne', () => {
    const g = new TbGame(['monk', 'chef', 'empath', 'slayer', 'soldier', 'scarlet_woman', 'imp'], 'fe', HONEST)
    g.runNight(scripted())
    executeToday(g, 'J1', 'J7')
    expect(g.winner).toBeNull()
    expect(g.player('J6').role).toBe('imp')

    const h = new TbGame(['monk', 'chef', 'empath', 'slayer', 'soldier', 'scarlet_woman', 'imp'], 'fe2', HONEST)
    h.runNight(scripted())
    for (const x of ['J1', 'J2', 'J3']) h.player(x).alive = false // il reste 4 vivants
    executeToday(h, 'J4', 'J7')
    expect(h.winner).toBe('good')
  })
})

describe('Trouble Brewing · jour', () => {
  it('Vierge : un nominateur Villageois meurt aussitôt et la journée s’arrête ; une seule fois', () => {
    const g = new TbGame(['virgin', 'chef', 'empath', 'slayer', 'soldier', 'poisoner', 'imp'], 'vierge', HONEST)
    g.runNight(scripted({ poisoner: ['J4'] }))
    g.startDay()
    expect(g.nominate('J2', 'J1')).toBe(true)
    expect(g.player('J2').death?.cause).toBe('virgin')
    expect(g.canNominate('J3', 'J5')).toBe(false)
    expect(g.endDay()).toBe('J2')
    g.runNight(scripted({ poisoner: ['J4'], imp: ['J5'] }))
    g.startDay()
    expect(g.nominate('J3', 'J1')).toBe(false)
  })
  it('Vierge : rien si le nominateur n’est pas Villageois (Ivrogne, Sbire) ou si elle est empoisonnée', () => {
    const g = new TbGame(['virgin', 'drunk', 'empath', 'slayer', 'soldier', 'poisoner', 'imp'], 'vierge2', HONEST, { drunkAs: 'chef' })
    g.runNight(scripted({ poisoner: ['J4'] }))
    g.startDay()
    expect(g.nominate('J2', 'J1')).toBe(false)
    expect(g.player('J1').abilityUsed).toBe(true)
    const h = new TbGame(['virgin', 'chef', 'empath', 'slayer', 'soldier', 'poisoner', 'imp'], 'vierge3', HONEST)
    h.runNight(scripted({ poisoner: ['J1'] }))
    h.startDay()
    expect(h.nominate('J2', 'J1')).toBe(false)
  })
  it('Saint exécuté : le Mal gagne ; empoisonné, la partie continue', () => {
    const g = new TbGame(['saint', 'chef', 'empath', 'slayer', 'soldier', 'poisoner', 'imp'], 'saint', HONEST)
    g.runNight(scripted({ poisoner: ['J4'] }))
    executeToday(g, 'J2', 'J1')
    expect(g.winner).toBe('evil')
    const h = new TbGame(['saint', 'chef', 'empath', 'slayer', 'soldier', 'poisoner', 'imp'], 'saint2', HONEST)
    h.runNight(scripted({ poisoner: ['J1'] }))
    executeToday(h, 'J2', 'J1')
    expect(h.winner).toBeNull()
  })
  it('Maire : à 3 vivants sans exécution, le Bien gagne ; attaqué, la mort peut être détournée', () => {
    const g = new TbGame(['mayor', 'chef', 'empath', 'slayer', 'soldier', 'poisoner', 'imp'], 'maire', HONEST)
    g.runNight(scripted({ poisoner: ['J4'] }))
    for (const x of ['J2', 'J3', 'J4', 'J6']) g.player(x).alive = false
    g.startDay()
    expect(g.endDay()).toBeNull()
    expect(g.winner).toBe('good')

    const h = new TbGame(['mayor', 'chef', 'empath', 'slayer', 'soldier', 'poisoner', 'imp'], 'maire2', { ...HONEST, mayorBounce: 1 })
    h.runNight(scripted({ poisoner: ['J4'] }))
    h.startDay(); h.endDay()
    h.runNight(scripted({ poisoner: ['J4'], imp: ['J1'] }))
    expect(h.player('J1').alive).toBe(true)
    expect(h.lastNightDeaths).toHaveLength(1)
  })
  it('Pourfendeur : abat l’Imp ; ivre, empoisonné ou sur un innocent, rien ; une seule tentative', () => {
    const g = new TbGame(['slayer', 'chef', 'empath', 'monk', 'soldier', 'poisoner', 'imp'], 'pourf', HONEST)
    g.runNight(scripted({ poisoner: ['J4'] }))
    g.startDay()
    expect(g.slay('J1', 'J2')).toBe(false)
    expect(g.slay('J1', 'J7')).toBe(false) // déjà tiré
    const h = new TbGame(['slayer', 'chef', 'empath', 'monk', 'soldier', 'poisoner', 'imp'], 'pourf2', HONEST)
    h.runNight(scripted({ poisoner: ['J4'] }))
    h.startDay()
    expect(h.slay('J1', 'J7')).toBe(true)
    expect(h.winner).toBe('good')
    const k = new TbGame(['slayer', 'chef', 'empath', 'monk', 'soldier', 'poisoner', 'imp'], 'pourf3', HONEST)
    k.runNight(scripted({ poisoner: ['J1'] }))
    k.startDay()
    expect(k.slay('J1', 'J7')).toBe(false)
    const r = new TbGame(['slayer', 'recluse', 'empath', 'monk', 'soldier', 'poisoner', 'imp'], 'pourf4', { ...HONEST, recluseEvil: 1 })
    r.runNight(scripted({ poisoner: ['J4'] }))
    r.startDay()
    expect(r.slay('J1', 'J2')).toBe(true) // le Reclus peut apparaître Démon
    expect(r.winner).toBeNull()
  })
  it('Majordome : son vote ne compte que si son maître vote', () => {
    const g = new TbGame(['butler', 'chef', 'empath', 'monk', 'soldier', 'poisoner', 'imp'], 'major', HONEST)
    g.runNight(scripted({ poisoner: ['J4'], butler: ['J2'] }))
    g.startDay()
    g.nominate('J3', 'J6')
    expect(g.vote('J6', ['J1', 'J3'])).toBe(1)
    g.nominate('J4', 'J7')
    expect(g.vote('J7', ['J1', 'J2', 'J4'])).toBe(3)
  })
  it('seuil, égalité sans exécution, vote fantôme consommé une fois', () => {
    const g = new TbGame(['monk', 'chef', 'empath', 'slayer', 'soldier', 'poisoner', 'imp'], 'votes', HONEST)
    g.runNight(scripted({ poisoner: ['J4'] }))
    g.player('J1').alive = false
    g.startDay() // 6 vivants : seuil 3
    g.nominate('J2', 'J6')
    expect(g.vote('J6', ['J1', 'J2', 'J3'])).toBe(3)
    g.nominate('J3', 'J7')
    expect(g.vote('J7', ['J1', 'J4', 'J5', 'J2'])).toBe(3) // le fantôme de J1 est déjà utilisé
    expect(g.endDay()).toBeNull() // égalité 3-3
  })
  it('deux joueurs vivants : le Mal gagne', () => {
    const g = new TbGame(['monk', 'chef', 'empath', 'slayer', 'soldier', 'poisoner', 'imp'], 'deux', HONEST)
    g.runNight(scripted({ poisoner: ['J4'] }))
    for (const x of ['J2', 'J3', 'J4', 'J6']) g.player(x).alive = false
    executeToday(g, 'J1', 'J5')
    expect(g.winner).toBe('evil')
  })
})

describe('Trouble Brewing · robustesse', () => {
  it('parties complètes avec des choix au hasard, de 7 à 12 joueurs : aucune erreur, toujours un vainqueur', () => {
    let good = 0
    let total = 0
    for (let i = 0; i < 150; i++) {
      for (const n of [7, 8, 9, 10, 11, 12]) {
        const rng = new Rng(`hasard#${n}#${i}`)
        const g = new TbGame(sampleTbComposition(n, rng.fork('compo')), `hasard#${n}#${i}`, DEFAULT_ST)
        const agent = randomAgent(rng.fork('agent'))
        for (let guard = 0; guard < 30 && !g.winner; guard++) {
          g.runNight(agent)
          if (g.winner) break
          g.startDay()
          const alive = () => g.alive().map((p) => p.id)
          if (rng.chance(0.2)) g.slay(rng.pick(alive()), rng.pick(alive()))
          for (const nominator of rng.shuffle(alive())) {
            if (g.dayOver || g.winner || !rng.chance(0.4)) continue
            const pool = alive().filter((x) => g.canNominate(nominator, x))
            if (!pool.length) continue
            const target = rng.pick(pool)
            if (g.nominate(nominator, target)) break
            g.vote(target, g.players.filter(() => rng.chance(0.55)).map((p) => p.id))
          }
          g.endDay()
        }
        expect(g.winner).not.toBeNull()
        total++
        if (g.winner === 'good') good++
      }
    }
    expect(good).toBeGreaterThan(0)
    expect(good).toBeLessThan(total)
  })
})

describe('Trouble Brewing · simulation avec les bots d’Arkham', () => {
  it('rejoue la même partie avec la même graine', async () => {
    const { TB_DEFAULT, runTbGame } = await import('./run')
    expect(runTbGame({ ...TB_DEFAULT, players: 9 }, 'tbsim#1')).toEqual(runTbGame({ ...TB_DEFAULT, players: 9 }, 'tbsim#1'))
  })
  it('aucune partie invalide de 7 à 12 joueurs, contrôles compris', async () => {
    const { TB_DEFAULT, runTbGame } = await import('./run')
    for (let i = 0; i < 6; i++) {
      for (const players of [7, 8, 9, 10, 11, 12]) {
        for (const extra of [{}, { controls: { noGoodPowers: true } }, { cult: { smart: false, noise: 0.5 } }]) {
          const r = runTbGame({ ...TB_DEFAULT, players, ...extra }, `tbsim#${players}#${i}`)
          expect(r.error ?? '').toBe('')
          expect(['good', 'evil', 'unresolved']).toContain(r.winner)
        }
      }
    }
  }, 120_000)
  it('les pouvoirs du Bien comptent : sans eux, le Bien gagne nettement moins', async () => {
    const { TB_DEFAULT, runTbGame } = await import('./run')
    const rate = (cfg: typeof TB_DEFAULT) => Array.from({ length: 150 }, (_, i) => runTbGame(cfg, `tbctl#${i}`)).filter((r) => r.winner === 'good').length
    expect(rate({ ...TB_DEFAULT, players: 7 })).toBeGreaterThan(rate({ ...TB_DEFAULT, players: 7, controls: { noGoodPowers: true } }) + 10)
  }, 60_000)
})
