import { getRole } from '@/domain/catalog'
/** Icônes découpées de la planche `items.png`, sans bandeau, lisibles sur la nuit comme sur le papier. */
const icons = import.meta.glob('../assets/icons/*.png', { eager: true, import: 'default' }) as Record<string, string>
const candidateIcons = import.meta.glob('../assets/icons/wip/*.svg', { eager: true, import: 'default' }) as Record<string, string>
const illustratedCandidates = import.meta.glob('../assets/icons/wip/*.png', { eager: true, import: 'default' }) as Record<string, string>

export function art(key: string): string | undefined {
  return icons[`../assets/icons/${key}.png`]
}

/** Emblème d'un personnage : sa clé d'illustration (`art`) si elle diffère de son identifiant. */
export function roleArt(roleId: string | null | undefined): string | undefined {
  return roleId ? illustratedCandidates[`../assets/icons/wip/${roleId}.png`] ?? candidateIcons[`../assets/icons/wip/${roleId}.svg`] ?? art(roleId === 'derby' ? 'derby-lie' : getRole(roleId)?.art ?? roleId) : undefined
}
