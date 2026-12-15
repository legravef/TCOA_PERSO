/**
 * Trouble Brewing (Blood on the Clocktower, The Pandemonium Institute) : étalon interne du simulateur.
 * Usage strictement interne, pour calibrer nos bots sur un scénario éprouvé. Ce module n'est ni dans l'app,
 * ni dans le catalogue d'Arkham, et ne doit pas être publié.
 */

export type TbKind = 'townsfolk' | 'outsider' | 'minion' | 'demon'

export const TB_ROLES = {
  washerwoman: { name: 'Lavandière', kind: 'townsfolk' },
  librarian: { name: 'Bibliothécaire', kind: 'townsfolk' },
  investigator: { name: 'Enquêteur', kind: 'townsfolk' },
  chef: { name: 'Cuisinier', kind: 'townsfolk' },
  empath: { name: 'Empathe', kind: 'townsfolk' },
  fortune_teller: { name: 'Voyante', kind: 'townsfolk' },
  undertaker: { name: 'Croque-mort', kind: 'townsfolk' },
  monk: { name: 'Moine', kind: 'townsfolk' },
  ravenkeeper: { name: 'Gardien des corbeaux', kind: 'townsfolk' },
  virgin: { name: 'Vierge', kind: 'townsfolk' },
  slayer: { name: 'Pourfendeur', kind: 'townsfolk' },
  soldier: { name: 'Soldat', kind: 'townsfolk' },
  mayor: { name: 'Maire', kind: 'townsfolk' },
  butler: { name: 'Majordome', kind: 'outsider' },
  drunk: { name: 'Ivrogne', kind: 'outsider' },
  recluse: { name: 'Reclus', kind: 'outsider' },
  saint: { name: 'Saint', kind: 'outsider' },
  poisoner: { name: 'Empoisonneur', kind: 'minion' },
  spy: { name: 'Espion', kind: 'minion' },
  scarlet_woman: { name: 'Femme écarlate', kind: 'minion' },
  baron: { name: 'Baron', kind: 'minion' },
  imp: { name: 'Imp', kind: 'demon' },
} as const satisfies Record<string, { name: string; kind: TbKind }>

export type TbRoleId = keyof typeof TB_ROLES

export const TB_ROLE_IDS = Object.keys(TB_ROLES) as TbRoleId[]
export const roleKind = (r: TbRoleId): TbKind => TB_ROLES[r].kind
export const roleName = (r: TbRoleId): string => TB_ROLES[r].name
export const isEvilRole = (r: TbRoleId): boolean => roleKind(r) === 'minion' || roleKind(r) === 'demon'
export const rolesOfKind = (k: TbKind): TbRoleId[] => TB_ROLE_IDS.filter((r) => roleKind(r) === k)

/** Répartition officielle : Villageois / Étrangers / Sbires / Démon. Le Baron ajoute 2 Étrangers (−2 Villageois). */
export const TB_DISTRIBUTION: Record<number, [number, number, number, number]> = {
  5: [3, 0, 1, 1], 6: [3, 1, 1, 1], 7: [5, 0, 1, 1], 8: [5, 1, 1, 1], 9: [5, 2, 1, 1],
  10: [7, 0, 2, 1], 11: [7, 1, 2, 1], 12: [7, 2, 2, 1], 13: [9, 0, 3, 1], 14: [9, 1, 3, 1], 15: [9, 2, 3, 1],
}

/** Étapes de nuit. `minion_info` et `demon_info` : présentations du camp du Mal (nuit 1, 7 joueurs et plus). */
export type TbStep = TbRoleId | 'minion_info' | 'demon_info'

/** Ordre de la première nuit (feuille de nuit officielle, sans voyageurs). */
export const TB_NIGHT1: TbStep[] = [
  'minion_info', 'demon_info', 'poisoner', 'spy', 'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortune_teller', 'butler',
]

/** Ordre des nuits suivantes. La Femme écarlate est passive : sa transformation est résolue à la mort du Démon. */
export const TB_NIGHTS: TbStep[] = [
  'poisoner', 'monk', 'imp', 'ravenkeeper', 'undertaker', 'empath', 'fortune_teller', 'butler', 'spy',
]
