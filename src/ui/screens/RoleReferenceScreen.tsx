import { Button } from '@/ui/components/Button'
import { ARKHAM_ROLES, rolesOf } from '@/domain/catalog'
import { Ornament } from '@/ui/components/common'
import { RoleCard } from '@/ui/components/RoleCard'

export function RoleReferenceScreen({ onBack }: { onBack?: () => void }) {
  const groups = [
    { label: 'Investigateurs · des esprits rationnels face à l’indicible', roles: rolesOf('investigator') },
    { label: 'Marqués · des Investigateurs que quelque chose ronge', roles: rolesOf('marked') },
    { label: 'Servants · ils préparent la venue des Anciens', roles: rolesOf('servant') },
    { label: 'Grands Prêtres · le seul qui tue', roles: rolesOf('priest') },
  ]
  return (
    <div data-mood="night" className="scene min-h-screen px-4 py-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        {onBack && <Button variant="ghost" className="self-start" onClick={onBack}>← Retour</Button>}
        <header className="text-center">
          <h1 className="font-display text-4xl text-ink-0">Référence des rôles</h1>
          <p className="text-sm text-ink-2">Version 1 · {ARKHAM_ROLES.length} personnages</p>
          <div className="mt-3 flex flex-wrap justify-center gap-4 text-sm text-accent">
            <a href={`${import.meta.env.BASE_URL}documentation-v1/fiche-roles-et-guide.pdf`} target="_blank" rel="noreferrer" className="underline underline-offset-4">Fiche rôles + guide · PDF A4</a>
            <a href={`${import.meta.env.BASE_URL}documentation-v1/fiche-roles-et-guide.html`} target="_blank" rel="noreferrer" className="underline underline-offset-4">Version imprimable</a>
            <a href={`${import.meta.env.BASE_URL}documentation-v1/emblemes.html`} target="_blank" rel="noreferrer" className="underline underline-offset-4">Galerie des emblèmes</a>
          </div>
        </header>
        {groups.map((g) => (
          <section key={g.label} className="space-y-3">
            <Ornament>{g.label}</Ornament>
            <div className="grid gap-3 sm:grid-cols-2">
              {g.roles.map((r) => <RoleCard key={r.id} role={r} showReminder />)}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
