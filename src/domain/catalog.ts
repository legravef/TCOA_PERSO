import type { Category, Faction, RoleDef, ScriptId } from './types'

/**
 * Catalogue canonique de The Cult of Arkham (catalogue fondateur, décembre 2026).
 * Un rôle n'existe qu'une fois : les scripts le référencent par son identifiant, avec exactement le même pouvoir.
 *
 * - Arkham (22 rôles) : pouvoirs de référence V1, implémentés dans le moteur.
 * - Innsmouth (11 nouveaux) et Abîme (14 nouveaux) : pouvoirs candidats, documentés mais pas encore jouables.
 * - Réserve R&D : concepts gardés hors des trois scripts (`RESERVE`).
 *
 * Les identifiants d'Arkham reprennent ceux du code existant (nom du personnage) ; les nouveaux rôles reprennent
 * les identifiants indicatifs du catalogue fondateur.
 */
export const ROLES: RoleDef[] = [
  /* =================================================================== ARKHAM · Investigateurs */
  {
    id: 'armitage', name: 'Érudit', character: 'Henry Armitage', category: 'investigator', type: 'recurring', strength: 3, maxUses: null,
    scripts: ['arkham', 'innsmouth'], status: 'reference',
    description: 'Chaque nuit, choisis deux autres joueurs vivants : apprends s’ils sont du même camp. Tu ne peux pas choisir un même joueur deux nuits consécutives.',
    reminder: 'Camps apparents : le Sang-Maudit et sa cible apparaissent Culte, la cible de la Sorcière Investigateur, la cible de Nyarlathotep Culte (et Nyarlathotep Investigateur).',
  },
  {
    id: 'ammi', name: 'Témoin', character: 'Ammi Pierce', category: 'investigator', type: 'recurring', strength: 2, maxUses: null,
    scripts: ['arkham'], status: 'reference',
    description: 'Chaque nuit, choisis un joueur vivant : apprends si au moins un de ses deux voisins vivants appartient au Culte.',
    reminder: 'Il peut se choisir lui-même. Camps apparents, comme pour l’Érudit.',
  },
  {
    id: 'peaslee', name: 'Guetteur', character: 'Nathaniel Peaslee', category: 'investigator', type: 'recurring', strength: 3, maxUses: null,
    scripts: ['arkham', 'abime'], status: 'reference',
    description: 'Chaque nuit, choisis un autre joueur vivant : apprends le nom d’une des personnes qu’il a ciblées cette nuit, sans connaître la nature de son action. S’il n’a ciblé personne, apprends « personne ».',
    reminder: 'Toute cible choisie compte, même si le pouvoir n’aboutit pas (meurtre protégé, par exemple). Si la cible en a plusieurs, le MJ choisit laquelle donner. Un joueur en garde à vue n’a ciblé personne. L’Archiviste ne cible personne (c’est le MJ qui désigne).',
  },
  {
    id: 'willett', name: 'Aliéniste', character: 'Marinus Willett', category: 'investigator', type: 'recurring', strength: 2, maxUses: null,
    scripts: ['arkham', 'innsmouth'], status: 'reference',
    description: 'Chaque nuit, choisis un autre joueur vivant : apprends s’il est frappé de Folie. S’il l’est, guéris-le avant la résolution de ses informations.',
    reminder: 'Il se réveille après le Corrupteur et avant les rôles d’information. La guérison a lieu même si l’Aliéniste est lui-même frappé de Folie (sa réponse, elle, peut être fausse). Les informations déjà données ne sont pas corrigées.',
  },
  {
    id: 'wilmarth', name: 'Médium', character: 'Albert Wilmarth', category: 'investigator', type: 'burst', strength: 2, maxUses: 2,
    scripts: ['arkham', 'innsmouth'], status: 'reference',
    description: 'À partir de la nuit 2, deux fois par partie, choisis un joueur mort : apprends son rôle exact.',
    reminder: 'Réveillez-le chaque nuit où il reste un usage et au moins un mort. Ne rien choisir ne consomme pas d’usage.',
  },
  {
    id: 'angell', name: 'Archiviste', character: 'George Angell', category: 'investigator', type: 'start', strength: 1, maxUses: null,
    scripts: ['arkham', 'innsmouth', 'abime'], status: 'reference',
    description: 'Nuit 1 : le MJ te désigne deux joueurs qui apparaissent comme n’appartenant pas au Culte. Ils peuvent être Marqués.',
    reminder: 'Deux autres joueurs distincts. Le Sang-Maudit et sa cible apparaissent Culte : ils sont exclus. S’il n’existe qu’un seul candidat, le MJ ne désigne que lui ; s’il n’en existe aucun, il montre « personne ».',
  },
  {
    id: 'dyer', name: 'Explorateur', character: 'William Dyer', category: 'investigator', type: 'burst', strength: 3, maxUses: 1,
    scripts: ['arkham'], status: 'reference',
    description: 'Une fois par partie, de nuit, choisis trois autres joueurs vivants : apprends combien d’entre eux appartiennent au Culte.',
    reminder: 'Information privée (donc bluffable). Camps apparents. Réveillez-le chaque nuit tant qu’il n’a pas utilisé son pouvoir.',
  },
  {
    id: 'zann', name: 'Veilleur', character: 'Erich Zann', category: 'investigator', type: 'recurring', strength: 2, maxUses: null,
    scripts: ['arkham', 'innsmouth'], status: 'reference',
    description: 'À partir de la nuit 2, chaque nuit, protège un autre joueur vivant du meurtre. Tu ne peux pas protéger le même joueur deux nuits consécutives.',
  },
  {
    id: 'west', name: 'Réanimateur', character: 'Herbert West', category: 'investigator', type: 'recurring', strength: 2, maxUses: 1,
    scripts: ['arkham'], status: 'reference',
    description: 'À partir de la nuit 2, chaque nuit, apprends si un joueur a été assassiné. Une fois par partie, tu peux le ramener à la vie, avec son pouvoir.',
    reminder: 'Il se réveille après le Grand Prêtre. Le ranimé revient avec son pouvoir mais sans les usages déjà consommés ; l’aube n’annonce pas sa mort.',
  },
  {
    id: 'danforth', name: 'Leurre', character: 'Danforth', category: 'investigator', type: 'burst', strength: 2, maxUses: 1,
    scripts: ['arkham', 'innsmouth', 'abime'], status: 'reference',
    description: 'Une fois par partie, à partir de la nuit 2, choisis deux joueurs vivants. Si le meurtre vise l’un, il est redirigé vers l’autre.',
    reminder: 'Il peut se choisir. La redirection joue dans les deux sens, avant la vérification des protections sur la cible finale. Le pouvoir est consommé dès qu’il est utilisé, que le meurtre vise ou non l’un des deux.',
  },
  {
    id: 'legrasse', name: 'Policier', character: 'Inspecteur Legrasse', category: 'investigator', type: 'burst', strength: 2, maxUses: 1,
    scripts: ['arkham'], status: 'reference',
    description: 'Une fois par partie, à partir de la nuit 2, choisis un autre joueur vivant : cette nuit, il ne peut ni agir ni être assassiné. Au réveil, le MJ annonce l’identité du joueur placé en garde à vue, sans révéler la tienne.',
    reminder: 'Il se réveille en premier. Le joueur en garde à vue n’est pas réveillé cette nuit (le Grand Prêtre compris : pas de meurtre).',
  },
  {
    id: 'merian', name: 'Exorciste', character: 'Père Merian', category: 'investigator', type: 'burst', strength: 3, maxUses: 1,
    scripts: ['arkham'], status: 'reference',
    description: 'Une fois par partie, de jour, publiquement : désigne un autre joueur vivant. S’il est Servant, il meurt. Sinon, rien ne se passe.',
    reminder: 'N’importe quel joueur peut tenter un exorcisme avec le même protocole public : seul le vrai Exorciste, avec son usage, peut tuer. Un échec et un bluff sont indiscernables.',
  },

  /* =================================================================== ARKHAM · Marqués */
  {
    id: 'munoz', name: 'Fanatique', character: 'Dr. Muñoz', category: 'marked', type: 'flaw', strength: 2, maxUses: 1,
    scripts: ['arkham', 'innsmouth'], status: 'reference',
    description: 'Chaque jour, tu dois nommer un joueur si tu en as légalement la possibilité. Une fois par partie, la nuit suivant une nomination, tu peux apprendre le camp du joueur que tu as nommé. Le Grand Prêtre t’apparaît toujours Investigateur.',
    reminder: 'La nuit, le MJ touche le joueur que le Fanatique a nommé dans la journée qui précède (vivant ou mort). Camps apparents, sauf le Grand Prêtre, toujours Investigateur pour lui.',
  },
  {
    id: 'slater', name: 'Voué', character: 'Joe Slater', category: 'marked', type: 'flaw', strength: 2, maxUses: null,
    scripts: ['arkham'], status: 'reference',
    description: 'Chaque nuit, choisis un autre joueur vivant que tu n’as jamais choisi auparavant. Le Grand Prêtre apprend son identité et son rôle exact.',
    reminder: 'Le Grand Prêtre est réveillé juste après pour l’apprendre. Le Voué peut désigner un membre du Culte. Quand il ne reste aucun joueur jamais choisi, il n’est plus réveillé.',
  },
  {
    id: 'derby', name: 'Lié', character: 'Edward Derby', category: 'marked', type: 'flaw', strength: 2, maxUses: null,
    scripts: ['arkham', 'innsmouth'], status: 'reference',
    description: 'Chaque nuit, choisis un autre joueur vivant. Si ce joueur est exécuté le lendemain, tu meurs également.',
    reminder: 'Seul un décès effectif par exécution compte (pas une exécution évitée par l’Hypnotiseur). Les deux morts sont réglées avant la vérification de victoire.',
  },
  {
    id: 'olmstead', name: 'Sang-Maudit', character: 'Robert Olmstead', category: 'marked', type: 'flaw', strength: 2, maxUses: null,
    scripts: ['arkham', 'abime'], status: 'reference',
    description: 'Chaque nuit, choisis un autre joueur vivant. Jusqu’à la nuit suivante, ce joueur et toi apparaissez comme membres du Culte aux pouvoirs de détection de camp. Tu ne peux pas choisir le même joueur deux nuits consécutives.',
    reminder: 'Il se réveille avant les autres pouvoirs. Priorité des apparences : Sang-Maudit, puis Sorcière, puis Nyarlathotep (le dernier l’emporte).',
  },

  /* =================================================================== ARKHAM · Servants */
  {
    id: 'curwen', name: 'Corrupteur', character: 'Joseph Curwen', category: 'servant', type: 'cult', strength: 3, maxUses: null,
    scripts: ['arkham', 'innsmouth'], status: 'reference',
    description: 'Chaque nuit, choisis un joueur vivant : il est frappé de Folie jusqu’à la nuit suivante.',
    reminder: 'La Folie touche les informations reçues : le MJ peut donner une réponse vraie ou fausse. Les autres actions du joueur restent efficaces. Elle cesse si le Corrupteur meurt.',
  },
  {
    id: 'keziah', name: 'Sorcière', character: 'Keziah Mason', category: 'servant', type: 'cult', strength: 2, maxUses: null,
    scripts: ['arkham', 'innsmouth'], status: 'reference',
    description: 'Chaque nuit, choisis un joueur vivant : jusqu’à la nuit suivante, il apparaît Investigateur aux pouvoirs de détection de camp.',
  },
  {
    id: 'suydam', name: 'Espion', character: 'Robert Suydam', category: 'servant', type: 'cult', strength: 2, maxUses: null,
    scripts: ['arkham'], status: 'reference',
    description: 'Chaque nuit, choisis un autre joueur vivant : apprends son rôle exact.',
  },
  {
    id: 'asenath', name: 'Hypnotiseur', character: 'Asenath Waite', category: 'servant', type: 'cult', strength: 2, maxUses: 1,
    scripts: ['arkham'], status: 'reference',
    description: 'Chaque nuit, choisis un joueur vivant. S’il est exécuté le lendemain, il survit. Dès que ton pouvoir a empêché une exécution, tu le perds définitivement. L’exécution termine néanmoins les nominations du jour.',
    reminder: 'Il peut se choisir. Le MJ annonce seulement que l’exécution échoue. Ne protège ni du meurtre, ni de l’exorcisme, ni du Lié.',
  },

  /* =================================================================== ARKHAM · Grands Prêtres */
  {
    id: 'castro', name: 'Prêtre de Cthulhu', character: 'Old Castro', category: 'priest', type: 'cult', strength: 2, maxUses: 1,
    scripts: ['arkham'], status: 'reference',
    description: 'À partir de la nuit 2, chaque nuit, choisis un autre joueur vivant : il meurt. Une fois par partie, si ton meurtre est empêché par une protection de la cible, tu peux immédiatement choisir une autre cible.',
    reminder: 'Protections qui déclenchent le second choix : Veilleur et garde à vue (y compris sur la cible finale d’une redirection du Leurre). Dites-lui seulement que sa cible a survécu. Renoncer ne consomme pas le pouvoir.',
  },
  {
    id: 'nyarla', name: 'Nyarlathotep', character: 'Aux Mille Visages', category: 'priest', type: 'cult', strength: 2, maxUses: 1,
    scripts: ['arkham', 'innsmouth'], status: 'reference',
    description: 'À partir de la nuit 2, chaque nuit, choisis un autre joueur vivant : il meurt. Nuit 1, puis une seconde fois au cours de la partie, en plus de ton meurtre, choisis un autre joueur vivant : jusqu’à la nuit suivante, il apparaît membre du Culte et tu apparais Investigateur aux pouvoirs de détection de camp.',
    reminder: 'Le déguisement de la nuit 1 est gratuit ; l’usage compté est le second. Il prend effet dès qu’il est posé et s’éteint à l’ouverture de la nuit suivante.',
  },

  /* =================================================================== INNSMOUTH · candidats */
  {
    id: 'procureur', name: 'Procureur', character: 'Thomas Malone', category: 'investigator', type: 'burst', strength: 2, maxUses: 2,
    scripts: ['innsmouth'], status: 'candidate',
    description: 'Deux fois par partie, de nuit, choisis une nomination de la veille. Apprends combien de joueurs apparaissant membres du Culte ont voté pour l’exécution.',
  },
  {
    id: 'dissident', name: 'Dissident', character: 'À attribuer', category: 'investigator', type: 'recurring', strength: 2, maxUses: null,
    scripts: ['innsmouth'], status: 'candidate',
    description: 'Chaque nuit, choisis un autre joueur vivant. Si un seul de vous deux vote en faveur de la première nomination du lendemain, tu apprends son camp apparent la nuit suivante. Vous devez tous les deux avoir été autorisés à voter.',
  },
  {
    id: 'prophete', name: 'Prophète', character: 'Abdul Alhazred', category: 'investigator', type: 'recurring', strength: 2, maxUses: null,
    scripts: ['innsmouth'], status: 'candidate',
    description: 'Chaque nuit, prédis quel joueur sera exécuté le lendemain. Si ta prédiction se réalise, apprends son rôle apparent la nuit suivante.',
  },
  {
    id: 'tribun', name: 'Tribun', character: 'À réattribuer', category: 'investigator', type: 'burst', strength: 2, maxUses: 1,
    scripts: ['innsmouth', 'abime'], status: 'candidate',
    description: 'Une fois par partie, avant un vote, décide secrètement que ton vote comptera double. Le MJ annonce le total pondéré sans révéler ton identité.',
  },
  {
    id: 'magistrat', name: 'Magistrat', character: 'À réattribuer', category: 'investigator', type: 'burst', strength: 2, maxUses: 1,
    scripts: ['innsmouth'], status: 'candidate',
    description: 'Une fois par partie, avant un vote, annule secrètement la nomination. Le joueur concerné ne peut plus être nommé ce jour-là.',
  },
  {
    id: 'debiteur', name: 'Débiteur', character: 'Charles Dexter Ward', category: 'marked', type: 'flaw', strength: 2, maxUses: null,
    scripts: ['innsmouth'], status: 'candidate',
    description: 'Chaque nuit, choisis un autre joueur vivant. Le lendemain, tu ne peux pas voter pour son exécution. Il apprend anonymement qu’il bénéficie de ta dette. Jamais le même joueur deux nuits consécutives.',
  },
  {
    id: 'porte_malheur', name: 'Porte-Malheur', character: 'Walter Gilman', art: 'gilman', category: 'marked', type: 'flaw', strength: 2, maxUses: null,
    scripts: ['innsmouth', 'abime'], status: 'candidate',
    description: 'Le premier joueur qui te nomme chaque jour est frappé de Folie durant la nuit suivante.',
  },
  {
    id: 'faussaire', name: 'Faussaire', character: 'À attribuer', category: 'servant', type: 'cult', strength: 2, maxUses: null,
    scripts: ['innsmouth'], status: 'candidate',
    description: 'À partir de la nuit 2, chaque nuit, choisis un joueur mort et un rôle du scénario. Ce joueur apparaît comme possédant ce rôle aux détections de rôle jusqu’à la nuit suivante.',
  },
  {
    id: 'marionnettiste', name: 'Marionnettiste', character: 'À attribuer', category: 'servant', type: 'cult', strength: 2, maxUses: 1,
    scripts: ['innsmouth'], status: 'candidate',
    description: 'Une fois par partie, avant un vote, annule secrètement la nomination. Le joueur concerné ne peut plus être nommé ce jour-là.',
  },
  {
    id: 'hastur', name: 'Prêtre d’Hastur', character: 'Le Roi en Jaune', category: 'priest', type: 'cult', strength: 2, maxUses: null,
    scripts: ['innsmouth', 'abime'], status: 'candidate',
    description: 'Chaque nuit, dès la nuit 1, pose le Signe Jaune sur un autre joueur vivant qui ne le porte pas déjà. Il le sait. La nuit suivante, le Signe provoque sa mort, sauf protection applicable.',
  },

  /* =================================================================== ABÎME · candidats */
  {
    id: 'telepathe', name: 'Télépathe', character: 'Randolph Carter', art: 'carter', category: 'investigator', type: 'recurring', strength: 2, maxUses: null,
    scripts: ['abime'], status: 'candidate',
    description: 'Chaque nuit, choisis deux autres joueurs vivants. Le premier reçoit anonymement le camp apparent du second. Tu ne reçois pas cette information.',
  },
  {
    id: 'confesseur', name: 'Confesseur', character: 'Père Iwanicki', category: 'investigator', type: 'recurring', strength: 2, maxUses: null,
    scripts: ['abime'], status: 'candidate',
    description: 'Chaque nuit, choisis un autre joueur vivant. Il désigne secrètement un autre joueur vivant que lui. Apprends son choix et si ces deux joueurs apparaissent du même camp.',
  },
  {
    id: 'occultiste', name: 'Occultiste', character: 'Francis Thurston', art: 'thurston', category: 'investigator', type: 'burst', strength: 3, maxUses: 1,
    scripts: ['abime'], status: 'candidate',
    description: 'Une fois par partie, de nuit, apprends le camp réel d’un autre joueur vivant. En échange, le Grand Prêtre apprend ton identité, ton rôle et le nom du joueur que tu as observé. Ton information ne peut être falsifiée ni détournée.',
  },
  {
    id: 'dechiffreur', name: 'Déchiffreur', character: 'Henry Akeley', category: 'investigator', type: 'burst', strength: 2, maxUses: 2,
    scripts: ['abime'], status: 'candidate',
    description: 'Deux fois par partie, de nuit, choisis un autre joueur vivant. Apprends si au moins un des renseignements factuels qu’il a reçus la nuit précédente était faux par rapport à la réalité au moment de sa transmission.',
  },
  {
    id: 'negociateur', name: 'Négociateur', character: 'À réattribuer', category: 'investigator', type: 'burst', strength: 2, maxUses: 1,
    scripts: ['abime'], status: 'candidate',
    description: 'Une fois par partie, propose secrètement un pacte à deux autres joueurs vivants. Si les deux acceptent, chacun apprend le camp apparent de l’autre et le Grand Prêtre apprend leurs rôles exacts.',
  },
  {
    id: 'gardien', name: 'Gardien', character: 'Robert Blake', category: 'investigator', type: 'recurring', strength: 2, maxUses: null,
    scripts: ['abime'], status: 'candidate',
    description: 'À partir de la nuit 2, chaque nuit, protège un autre joueur vivant. La première fois qu’un meurtre doit le tuer, tu meurs à sa place.',
  },
  {
    id: 'revenant', name: 'Revenant', character: 'Richard Upton Pickman', art: 'pickman', category: 'investigator', type: 'burst', strength: 2, maxUses: 1,
    scripts: ['abime'], status: 'candidate',
    description: 'Une fois par partie, lors d’une nuit suivant ta mort, protège un joueur vivant du meurtre nocturne.',
  },
  {
    id: 'miroir', name: 'Miroir', character: 'À réattribuer', category: 'marked', type: 'flaw', strength: 2, maxUses: null,
    scripts: ['abime'], status: 'candidate',
    description: 'Chaque nuit, choisis un autre joueur vivant. Les détections portant uniquement sur son camp ou son rôle observent le tien à la place. Jamais le même joueur deux nuits consécutives.',
  },
  {
    id: 'parjure', name: 'Parjure', character: 'Zadok Allen', art: 'zadok', category: 'marked', type: 'flaw', strength: 2, maxUses: null,
    scripts: ['abime'], status: 'candidate',
    description: 'Chaque nuit, désigne un autre joueur vivant. S’il est exécuté le lendemain, le Grand Prêtre peut apprendre le rôle exact de deux joueurs ayant voté pour son exécution.',
  },
  {
    id: 'murmureur', name: 'Murmureur', character: 'Étienne Roulet', category: 'servant', type: 'cult', strength: 2, maxUses: null,
    scripts: ['abime'], status: 'candidate',
    description: 'Chaque nuit, choisis deux autres joueurs vivants. Le premier reçoit anonymement une information sur le camp du second. Tu choisis librement le camp indiqué.',
  },
  {
    id: 'imposteur', name: 'Imposteur', character: 'Ephraim Waite', category: 'servant', type: 'cult', strength: 2, maxUses: 1,
    scripts: ['abime'], status: 'candidate',
    description: 'Nuit 1, apprends un rôle compatible d’Investigateur absent de la partie. Une fois par partie, tu peux réellement utiliser son pouvoir d’information, en respectant ses conditions.',
  },
  {
    id: 'voleur_secrets', name: 'Voleur de secrets', character: 'Wilbur Whateley', art: 'wilbur', category: 'servant', type: 'cult', strength: 3, maxUses: null,
    scripts: ['abime'], status: 'candidate',
    description: 'Chaque nuit, choisis un autre joueur vivant. S’il reçoit une information grâce à son propre pouvoir, tu la reçois à sa place. Il apprend que son information a été volée. Une fois par partie, tu peux remplacer cette notification par une fausse information plausible.',
  },
  {
    id: 'maitre_chanteur', name: 'Maître chanteur', character: 'À réattribuer', category: 'servant', type: 'cult', strength: 2, maxUses: 1,
    scripts: ['abime'], status: 'candidate',
    description: 'Une fois par partie, s’il reste au moins cinq vivants, choisis de nuit deux autres joueurs A et B. A apprend que s’il vote pour l’exécution de B le lendemain, il mourra à la fin de la journée.',
  },
  {
    id: 'tsathoggua', name: 'Prêtre de Tsathoggua', character: 'Le Seigneur des Profondeurs', category: 'priest', type: 'cult', strength: 2, maxUses: 1,
    scripts: ['abime'], status: 'candidate',
    description: 'À partir de la nuit 2, tue un joueur chaque nuit. Une fois par partie, à la place du meurtre, désigne deux autres joueurs vivants. Le premier doit choisir secrètement lequel des deux mourra.',
  },
  /*
   * Versions expérimentales (variantes V1.1), jouables seulement si leur variante est active.
   * Le Justicier est le candidat d'Innsmouth et de l'Abîme, entré dans Arkham à la place de l'Aliéniste (variante) ;
   * le Témoin ancré n'appartient à aucun script : c'est une version révisée du Témoin.
   */
  {
    id: 'ammi_ancre', name: 'Témoin ancré', character: 'Ammi Pierce', category: 'investigator', type: 'recurring', strength: 2, maxUses: null,
    scripts: [], status: 'variant', variant: 'temoin_ancre', art: 'ammi',
    description: 'La nuit 1, choisis un autre joueur vivant : son emplacement devient ton ancre. Chaque nuit, apprends si au moins un des deux voisins vivants de cet emplacement appartient au Culte. Une fois par partie, avant ta lecture, tu peux changer d’ancre.',
    reminder: 'L’ancre est une place autour de la table : elle reste valable si le joueur observé meurt (ses voisins vivants sont recalculés, sans lui). Nouvelle ancre : un autre joueur vivant. Camps apparents, comme pour l’Érudit.',
  },
  {
    id: 'justicier', name: 'Justicier', character: 'Elihu Whipple', category: 'investigator', type: 'burst', strength: 2, maxUses: 1,
    scripts: ['innsmouth', 'abime'], status: 'variant', variant: 'justicier',
    description: 'Chaque nuit, tu peux désigner un autre joueur vivant. Si tu meurs exécuté le lendemain, apprends son rôle exact avant de mourir. Une fois par partie.',
    reminder: 'L’usage n’est consommé que si le Justicier est réellement exécuté le jour suivant sa désignation. Exécution empêchée (Hypnotiseur), mort de nuit ou mort du Lié : rien. Le rôle exact ignore les déguisements ; la Folie peut le fausser. Information privée : la source n’est pas annoncée.',
  },
]

/**
 * Réserve R&D (§5 du catalogue fondateur) : concepts gardés, hors des trois scripts, non jouables.
 * Les versions historiques implémentées sont archivées dans `archive/arkham_mj_v07/`.
 */
export const RESERVE: { name: string; concept: string; reason: string; group: 'potentiel' | 'retravailler' }[] = [
  { group: 'potentiel', name: 'Prêtre de Yith', concept: 'Meurtre dès N2 ; une fois à la place du meurtre, échange personnage et camp avec un Investigateur.', reason: 'Identités et camps mouvants : mérite un script dédié.' },
  { group: 'potentiel', name: 'Prêtre de Dagon', concept: 'Meurtre dès N2 ; une fois dès N3 avec au moins 5 vivants, recrute à la place du meurtre.', reason: 'Changement des effectifs, très sensible à l’équilibrage.' },
  { group: 'potentiel', name: 'Prêtre d’Azathoth', concept: 'Meurtre dès N2 ; une fois après l’exécution d’un Servant, deux meurtres au lieu d’un.', reason: 'Risque de fin brutale.' },
  { group: 'potentiel', name: 'Prêtre de Yog-Sothoth', concept: 'Meurtre dès N2 ; une fois dès N3 avec au moins 5 vivants, deux meurtres puis aucun la nuit suivante.', reason: 'Moins distinctif socialement que Hastur et Tsathoggua.' },
  { group: 'potentiel', name: 'Légataire', concept: 'Une fois, restaure un usage consommé d’un Investigateur vivant.', reason: 'Boucles et exceptions à spécifier.' },
  { group: 'potentiel', name: 'Passeur', concept: 'Chaque nuit, les pouvoirs d’information ciblant A ciblent B.', reason: 'Redondance partielle avec le Miroir.' },
  { group: 'potentiel', name: 'Entraveur', concept: 'Chaque nuit, neutralise deux pouvoirs ; apparaît Investigateur.', reason: 'Potentiellement très fort ; vérifier les stratégies des agents.' },
  { group: 'potentiel', name: 'Usurpé', concept: 'Tué par le Grand Prêtre, il survit et rejoint le Culte.', reason: 'Changement de camp : futur scénario consacré aux identités.' },
  { group: 'potentiel', name: 'Suspect', concept: 'Nommé, le joueur désigné la nuit précédente apparaît Cultiste.', reason: 'Recouvrement avec Sang-Maudit et Porte-Malheur.' },
  { group: 'potentiel', name: 'Héritier', concept: 'S’il meurt avant le joueur désigné N1, le Grand Prêtre apprend son rôle.', reason: 'Peu de décisions actives.' },
  { group: 'retravailler', name: 'Insomniaque', concept: 'Apprend si un joueur a agi cette nuit.', reason: 'Recouvrement avec le Guetteur.' },
  { group: 'retravailler', name: 'Portraitiste', concept: 'N1, apprend un rôle d’Investigateur en jeu ; une fois, vérifie qui le possède.', reason: 'Information qui évolue peu.' },
  { group: 'retravailler', name: 'Plaideur', concept: 'Protège un Investigateur de l’exécution du lendemain.', reason: 'Recouvrement avec Magistrat et Hypnotiseur.' },
  { group: 'retravailler', name: 'Dément', concept: 'Inflige la Folie à un autre joueur chaque nuit.', reason: 'Doublon du Corrupteur.' },
  { group: 'retravailler', name: 'Ivrogne', concept: 'Chaque nuit, une affirmation vraie et une fausse ; toujours frappé de Folie.', reason: 'Information peu exploitable, rôle subi.' },
]

/** Rôles que le moteur sait jouer (pouvoirs de référence). */
export const PLAYABLE_ROLES: RoleDef[] = ROLES.filter((r) => r.status === 'reference')

/* ------------------------------------------------------------ variantes V1.1 (expérimentales, réversibles) */

/**
 * Une variante de règle. `replaces` échange un rôle de référence contre sa version expérimentale dans les scripts :
 * le rôle de référence n'est alors plus proposé. Sans variante, la V1 est inchangée.
 */
export interface VariantDef {
  id: string
  label: string
  summary: string
  replaces: Record<string, string>
}

export const VARIANTS: VariantDef[] = [
  { id: 'temoin_ancre', label: 'Témoin ancré', summary: 'Le Témoin observe chaque nuit le même emplacement, qu’il peut changer une fois par partie.', replaces: { ammi: 'ammi_ancre' } },
  { id: 'justicier', label: 'Justicier', summary: 'Le Justicier remplace l’Aliéniste : s’il est exécuté, il apprend le rôle exact du joueur désigné la nuit précédente.', replaces: { willett: 'justicier' } },
  { id: 'folie_bloque', label: 'Folie bloquante', summary: 'La Folie bloque aussi les actions (comme le poison de BotC), pas seulement les informations.', replaces: {} },
]

/** Préréglages de comparaison (brief V1.1, §4.3). La V1 reste la règle par défaut. */
export const PRESETS: { id: string; label: string; variants: string[] }[] = [
  { id: 'A', label: 'A · V1 de référence', variants: [] },
  { id: 'B', label: 'B · Témoin ancré', variants: ['temoin_ancre'] },
  { id: 'C', label: 'C · Justicier', variants: ['justicier'] },
  { id: 'D', label: 'D · V1.1 candidate (Témoin ancré + Justicier)', variants: ['temoin_ancre', 'justicier'] },
]

export function getVariant(id: string): VariantDef | undefined {
  return VARIANTS.find((v) => v.id === id)
}

/** Applique les échanges de rôles des variantes actives à une liste de rôles (script, bluffs…). */
export function applyVariants(ids: readonly string[], variants: readonly string[] = []): string[] {
  const map: Record<string, string> = Object.assign({}, ...variants.map((v) => getVariant(v)?.replaces ?? {}))
  return ids.map((id) => map[id] ?? id)
}

/** Fait passer une liste de rôles d'un jeu de variantes à un autre (version expérimentale ↔ référence). */
export function switchVariants(ids: readonly string[], from: readonly string[], to: readonly string[]): string[] {
  const back: Record<string, string> = {}
  for (const v of from) for (const [ref, alt] of Object.entries(getVariant(v)?.replaces ?? {})) back[alt] = ref
  return applyVariants(ids.map((id) => back[id] ?? id), to)
}

/** Préréglage correspondant exactement à ces variantes, s'il existe. */
export function presetOf(variants: readonly string[] = []) {
  const key = [...variants].sort().join(',')
  return PRESETS.find((p) => [...p.variants].sort().join(',') === key)
}

/** Rôle jouable dans l'app avec ces variantes : référence non remplacée, ou version de variante active. */
export function isPlayable(role: RoleDef | undefined, variants: readonly string[] = []): boolean {
  if (!role) return false
  if (role.status === 'variant') return !!role.variant && variants.includes(role.variant)
  if (role.status !== 'reference') return false
  return !variants.some((v) => getVariant(v)?.replaces[role.id])
}

/** Ancien nom, gardé pour les écrans : les rôles jouables. */
export const ARKHAM_ROLES = PLAYABLE_ROLES

export const CATEGORY_LABEL: Record<Category, string> = {
  investigator: 'Investigateur',
  marked: 'Marqué',
  servant: 'Servant',
  priest: 'Grand Prêtre',
}

export const CATEGORY_PLURAL: Record<Category, string> = {
  investigator: 'Investigateurs',
  marked: 'Marqués',
  servant: 'Servants',
  priest: 'Grands Prêtres',
}

export const CATEGORIES: Category[] = ['investigator', 'marked', 'servant', 'priest']

export function factionOfCategory(c: Category): Faction {
  return c === 'servant' || c === 'priest' ? 'cultist' : 'investigator'
}

export function getRole(roleId: string | null | undefined): RoleDef | undefined {
  return ROLES.find((r) => r.id === roleId)
}

export function requireRole(roleId: string): RoleDef {
  const role = getRole(roleId)
  if (!role) throw new Error(`Personnage inconnu : ${roleId}`)
  return role
}

/** Rôles jouables d'une catégorie. */
export function rolesOf(category: Category): RoleDef[] {
  return PLAYABLE_ROLES.filter((r) => r.category === category)
}

/**
 * Répartition par nombre de joueurs : celle de Blood on the Clocktower (décision du 08/12/2026).
 * Le nombre de méchants monte tous les 3 joueurs (2 de 7 à 9, 3 de 10 à 12) ; les Marqués comblent (0, 1, 2).
 * La première ligne sert au tirage. À 7 et 10, la variante du catalogue fondateur (§7.1, avec un Marqué)
 * reste admise en composition manuelle. Celle de 9 (3 méchants) est retirée : 10 % de victoire des Investigateurs au banc.
 */
export const DISTRIBUTION: Record<number, Record<Category, number>[]> = {
  7: [{ investigator: 5, marked: 0, servant: 1, priest: 1 }, { investigator: 4, marked: 1, servant: 1, priest: 1 }],
  8: [{ investigator: 5, marked: 1, servant: 1, priest: 1 }],
  9: [{ investigator: 5, marked: 2, servant: 1, priest: 1 }],
  10: [{ investigator: 7, marked: 0, servant: 2, priest: 1 }, { investigator: 6, marked: 1, servant: 2, priest: 1 }],
  11: [{ investigator: 7, marked: 1, servant: 2, priest: 1 }],
  12: [{ investigator: 7, marked: 2, servant: 2, priest: 1 }],
}

export const PLAYER_COUNTS = [7, 8, 9, 10, 11, 12] as const
export type PlayerCount = (typeof PLAYER_COUNTS)[number]

export function isPlayerCount(n: number): n is PlayerCount {
  return (PLAYER_COUNTS as readonly number[]).includes(n)
}

/**
 * Scripts : listes fermées de personnages, connues des joueurs. Le MJ tire la table dans le script,
 * et les bluffs du Grand Prêtre viennent des Investigateurs du script qui ne sont pas en jeu.
 */
export interface ScriptTable {
  label: string
  players: PlayerCount
  roles: string[]
  /** Bluffs proposés pour le Grand Prêtre (Investigateurs du script absents de la table). */
  bluffs?: string[]
  note?: string
  /** Nombre de joueurs pour lequel la table est conseillée (bornes incluses). */
  ideal?: [number, number]
}
export interface Script {
  id: ScriptId
  label: string
  english: string
  /** Difficulté qualitative sur 5 (non mesurée). */
  level: number
  question: string
  blurb: string
  roles: string[]
  /** Jouable dans l'app : tous ses rôles ont un pouvoir de référence implémenté. */
  playable: boolean
  tables?: ScriptTable[]
}

/**
 * Tables toutes faites d'Arkham : un thème = des listes de priorité par catégorie. Pour chaque taille,
 * on prend les premiers rôles de chaque liste selon la répartition de référence (première ligne de DISTRIBUTION).
 * Les bluffs sont les premiers Investigateurs de `bluffs` absents de la table.
 * Chaque thème est construit pour ne déclencher aucun garde-fou de composition (vérifié par les tests).
 *
 * `ideal` = tailles conseillées : celles prévues par le thème, retenues seulement si le banc (500 parties, graine
 * `tables`, 08/12/2026) place la table entre 8 points sous et 10 points au-dessus du tirage au hasard de même taille,
 * qui est aussi le niveau de l'étalon Trouble Brewing. Victoires des Investigateurs, en % (7 → 12 joueurs) :
 *   référence (hasard)  32 34 39 23 25 28
 *   Première nuit       40 31 40 21 18 24
 *   Enquête             26 24 33 20 16 21   (8 et 11 : trop dur pour la ville)
 *   Folie               28 33 40 18 24 28
 *   Sous protection     41 38 43 27 23 26
 *   Masques             27 32 40 19 27 23
 *   Coups d'éclat       36 31 41 24 25 28
 *   Le Grand Ancien     48 36 47 24 23 26   (7 : trop facile pour la ville)
 *   Les Marqués         24 31 35 19 25 23
 */
interface TableTheme {
  label: string
  note: string
  investigator: string[]
  marked: string[]
  servant: string[]
  priest: string
  bluffs: string[]
  ideal: [number, number]
}
const TABLE_THEMES: TableTheme[] = [
  {
    label: 'Première nuit', ideal: [7, 9], note: 'Pour une table qui découvre le jeu : pouvoirs simples, peu de cas particuliers, pas de Folie.',
    investigator: ['ammi', 'armitage', 'zann', 'merian', 'wilmarth', 'dyer', 'legrasse'],
    marked: ['olmstead', 'munoz'], servant: ['keziah', 'asenath'], priest: 'castro',
    bluffs: ['peaslee', 'west', 'danforth', 'angell', 'legrasse', 'dyer'],
  },
  {
    label: 'Enquête', ideal: [9, 10], note: 'Beaucoup d’information, face à un Corrupteur (rejoint par la Sorcière à 10 joueurs et plus) et un Grand Prêtre déguisé.',
    investigator: ['ammi', 'armitage', 'peaslee', 'angell', 'wilmarth', 'merian', 'legrasse'],
    marked: ['olmstead', 'munoz'], servant: ['curwen', 'keziah'], priest: 'nyarla',
    bluffs: ['dyer', 'zann', 'west', 'danforth', 'willett', 'legrasse', 'merian'],
  },
  {
    label: 'Folie', ideal: [9, 12], note: 'Le Corrupteur sème la Folie, l’Aliéniste la soigne, Nyarlathotep se déguise : on doute de ses propres informations.',
    investigator: ['willett', 'ammi', 'armitage', 'wilmarth', 'merian', 'dyer', 'legrasse'],
    marked: ['olmstead', 'munoz'], servant: ['curwen', 'suydam'], priest: 'nyarla',
    bluffs: ['peaslee', 'west', 'legrasse', 'danforth', 'angell', 'dyer', 'merian'],
  },
  {
    label: 'Sous protection', ideal: [7, 10], note: 'Veilleur, Réanimateur et Leurre gênent les meurtres ; le Prêtre de Cthulhu peut passer outre.',
    investigator: ['ammi', 'peaslee', 'zann', 'west', 'merian', 'danforth', 'legrasse'],
    marked: ['olmstead', 'slater'], servant: ['keziah', 'asenath'], priest: 'castro',
    bluffs: ['armitage', 'wilmarth', 'dyer', 'angell', 'legrasse', 'danforth'],
  },
  {
    label: 'Masques', ideal: [10, 12], note: 'Pour joueurs aguerris : Nyarlathotep et la Sorcière (rejoints par l’Espion à 10 joueurs et plus) ; la ville doit recouper ses certitudes.',
    investigator: ['armitage', 'peaslee', 'ammi', 'wilmarth', 'legrasse', 'dyer', 'merian'],
    marked: ['olmstead', 'munoz'], servant: ['keziah', 'suydam'], priest: 'nyarla',
    bluffs: ['zann', 'west', 'danforth', 'angell', 'merian', 'dyer', 'legrasse'],
  },
  {
    label: 'Coups d’éclat', ideal: [7, 9], note: 'Peu d’information chaque nuit, mais des pouvoirs à usage unique qui renversent une partie : Explorateur, Policier, Exorciste.',
    investigator: ['ammi', 'armitage', 'dyer', 'merian', 'legrasse', 'wilmarth', 'danforth'],
    marked: ['olmstead', 'munoz'], servant: ['keziah', 'asenath'], priest: 'castro',
    bluffs: ['zann', 'west', 'peaslee', 'angell', 'danforth', 'wilmarth'],
  },
  {
    label: 'Le Grand Ancien', ideal: [10, 12], note: 'Un Culte agressif : le Prêtre de Cthulhu tue malgré les protections, le Corrupteur sème la Folie, l’Hypnotiseur (à 10 joueurs et plus) sauve un complice.',
    investigator: ['ammi', 'armitage', 'zann', 'merian', 'legrasse', 'dyer', 'wilmarth'],
    marked: ['olmstead', 'munoz'], servant: ['curwen', 'asenath'], priest: 'castro',
    bluffs: ['west', 'danforth', 'peaslee', 'angell', 'dyer', 'wilmarth'],
  },
  {
    label: 'Les Marqués', ideal: [9, 12], note: 'Le Voué et le Sang-Maudit brouillent les camps : des Investigateurs qui servent le Culte sans le savoir.',
    investigator: ['ammi', 'peaslee', 'willett', 'wilmarth', 'angell', 'merian', 'zann'],
    marked: ['slater', 'olmstead'], servant: ['curwen', 'keziah'], priest: 'nyarla',
    bluffs: ['armitage', 'dyer', 'west', 'legrasse', 'danforth', 'zann', 'merian'],
  },
]

function themeTables(): ScriptTable[] {
  return TABLE_THEMES.flatMap((t) => PLAYER_COUNTS.map((n) => {
    const d = DISTRIBUTION[n]![0]!
    const roles = [...t.investigator.slice(0, d.investigator), ...t.marked.slice(0, d.marked), ...t.servant.slice(0, d.servant), t.priest]
    return { label: t.label, players: n, roles, bluffs: t.bluffs.filter((b) => !roles.includes(b)).slice(0, 3), note: t.note, ideal: t.ideal }
  }))
}

function scriptRolesOf(id: ScriptId): string[] {
  return ROLES.filter((r) => r.scripts.includes(id)).map((r) => r.id)
}

export const SCRIPTS: Script[] = [
  {
    id: 'arkham', label: 'Les Ombres d’Arkham', english: 'Shadows of Arkham', level: 2, question: 'Qui ment ?',
    blurb: 'Initiation : déduction, information, corruption, protection.', roles: scriptRolesOf('arkham'), playable: true,
    tables: [
      ...themeTables(),
      {
        label: 'Exploration à 10', players: 10,
        roles: ['armitage', 'ammi', 'peaslee', 'angell', 'zann', 'danforth', 'olmstead', 'curwen', 'suydam', 'castro'],
        bluffs: ['wilmarth', 'dyer', 'willett'],
        note: 'Composition d’exploration du catalogue fondateur (§7.2), pas une table réputée équilibrée.',
      },
    ],
  },
  {
    id: 'innsmouth', label: 'Les Masques d’Innsmouth', english: 'Masks of Innsmouth', level: 3, question: 'Pourquoi agit-il ainsi ?',
    blurb: 'Votes, politique, réputation, alliances, trahison. En conception : pas encore jouable dans l’app.', roles: scriptRolesOf('innsmouth'), playable: false,
  },
  {
    id: 'abime', label: 'Les Murmures de l’Abîme', english: 'Whispers of the Abyss', level: 5, question: 'Puis-je encore croire en la vérité ?',
    blurb: 'Messages anonymes, pactes, sacrifices, vol de secrets. En conception : pas encore jouable dans l’app.', roles: scriptRolesOf('abime'), playable: false,
  },
]

export function getScript(id: string | null | undefined): Script | undefined {
  return SCRIPTS.find((s) => s.id === id)
}

/** Rôles d'information récurrente d'Arkham (règle de composition). */
export const RECURRING_INFO = ['armitage', 'ammi', 'ammi_ancre', 'peaslee', 'willett']
