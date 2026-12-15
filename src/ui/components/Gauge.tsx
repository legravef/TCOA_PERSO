/** Bâtons de décompte : un trait par voix, avec une marque au seuil. */
function Tally({ score, threshold }: { score: number; threshold: number }) {
  const slots = Math.max(threshold, score)
  return (
    <span className="tally" aria-hidden="true">
      {Array.from({ length: slots }, (_, i) => (
        <span key={i} className={`${i < score ? (i >= threshold ? 'over' : 'on') : ''} ${i === threshold - 1 && slots > threshold ? 'limit' : ''}`} />
      ))}
    </span>
  )
}

/** Score d'un vote au centre de la table : le chiffre, les bâtons, le seuil. */
export function Gauge({ score, threshold }: { score: number; threshold: number }) {
  const reached = score >= threshold
  return (
    <div className="flex w-full flex-col items-center not-italic" aria-label={`Score ${score} sur ${threshold}`}>
      <span className={`text-[12cqw] font-medium leading-none [font-variant-numeric:lining-nums] ${reached ? 'text-accent' : ''}`}>{score}</span>
      <Tally score={score} threshold={threshold} />
      <span className="font-caps mt-[1cqw] text-[max(10.5px,2.3cqw)] text-ink-1">{reached ? 'seuil atteint' : `seuil : ${threshold}`}</span>
    </div>
  )
}

/** Variante en ligne, pour la liste des nominations du jour. */
export function GaugeLine({ score, threshold }: { score: number; threshold: number }) {
  return (
    <span className="flex items-center gap-2" aria-label={`Score ${score} sur ${threshold}`}>
      <Tally score={score} threshold={threshold} />
      <span className={`text-lg font-medium leading-none [font-variant-numeric:lining-nums] ${score >= threshold ? 'text-accent' : ''}`}>{score}</span>
    </span>
  )
}
