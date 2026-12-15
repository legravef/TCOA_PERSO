import skyline from '@/assets/arkham-skyline.webp'
import register from '@/assets/illustrations/register.png'
import lantern from '@/assets/illustrations/lantern.png'
import './interior-art.css'

const illustrations = { skyline, register, lantern }

/** Décor éditorial constant : ne dépend jamais d'un rôle ou d'un état secret. */
export function InteriorIllustration({ subject, className = '' }: { subject: keyof typeof illustrations; className?: string }) {
  return <div className={`interior-art interior-art--${subject} ${className}`} aria-hidden="true">
    <img src={illustrations[subject]} alt="" draggable={false} />
  </div>
}
