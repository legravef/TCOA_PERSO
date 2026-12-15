/**
 * Le récit d'Arkham, lu à voix haute par le MJ. Aucun texte ne révèle un rôle ou une information secrète,
 * sauf la dernière ligne du Grand Prêtre, affichée après la révélation des rôles.
 */

/** Prologue, lu au départ, juste avant d'éteindre les lumières. Le premier paragraphe est le lieu et la date. */
export const PROLOGUE: Record<string, string[]> = {
  arkham: [
    'Arkham, Massachusetts. Automne 1928.',
    'Depuis quelques semaines, des habitants disparaissent. Un étudiant de l’université Miskatonic, un pêcheur, une institutrice. Personne ne les a revus.',
    'Une secte est à l’œuvre : le Culte. Ses membres vivent parmi vous, comme n’importe quels voisins. Ils obéissent à un Grand Prêtre qui prépare un rituel pour réveiller une puissance ancienne. S’il y parvient, Arkham est perdue.',
    'Vous êtes réunis à l’hôtel de ville pour les démasquer. Le jour, vous débattrez et vous pourrez voter pour exécuter un suspect. La nuit, le Culte agira en secret, et chacun d’entre vous pourra utiliser son pouvoir.',
    'Pour sauver la ville, une seule solution : trouver le Grand Prêtre et l’éliminer.',
    'Fermez les yeux. La première nuit tombe sur Arkham.',
  ],
}

/** Épilogue lu à la fin, avant la révélation des rôles. `priest` : nom du Grand Prêtre. */
export function epilogue(scriptId: string, winner: 'investigator' | 'cultist', priest: string): string[] {
  if (scriptId !== 'arkham') return []
  return winner === 'investigator'
    ? [
        `Le Grand Prêtre, ${priest}, est mort. Sans lui, le rituel ne pourra jamais être accompli.`,
        'Les membres du Culte s’enfuient dans la nuit, et les disparitions cessent. Arkham a payé cher, mais la ville est sauvée.',
      ]
    : [
        'Il est trop tard. Il ne reste plus assez d’habitants pour arrêter le Culte.',
        'Cette nuit, le Grand Prêtre achève son rituel. Sous la ville, quelque chose d’ancien se réveille. Arkham appartient désormais au Culte.',
      ]
}

/** Dernière ligne, selon le Grand Prêtre en jeu : lue après la révélation des rôles. */
export const PRIEST_LINE: Record<string, string> = {
  castro: 'Au fond de l’océan, Cthulhu a entendu l’appel. Il ne dormira plus très longtemps.',
  nyarla: 'Nyarlathotep a déjà pris un autre visage. Il est parti, et personne ne saura le reconnaître.',
}
