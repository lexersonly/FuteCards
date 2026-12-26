import type { ArtAsset } from '../../shared/types'
import { packUrl, useGame } from '@/lib/game-context'
import { cn } from '@/lib/utils'

function Picker({ title, items, selected, wide, onPick }: { title: string; items: ArtAsset[]; selected: string | null; wide?: boolean; onPick: (id: string) => void }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      <div className={cn('grid gap-3', wide ? 'grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(7rem,1fr))]')}>
        {items.map((item) => (
          <button key={item.id} type="button" aria-pressed={item.id === selected} aria-label={item.label} title={item.label} onClick={() => onPick(item.id)}
            className={cn('overflow-hidden rounded-xl border-2 border-transparent opacity-70 transition-opacity hover:opacity-100', wide ? 'aspect-video' : 'aspect-[12/17]', item.id === selected && 'border-foreground opacity-100')}>
            <img src={packUrl(item.thumb)} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
          </button>
        ))}
      </div>
    </section>
  )
}

export function ClubScreen() {
  const { catalog, state, update } = useGame()
  const cover = catalog.covers.find((c) => c.id === state.coverId)
  return (
    <div className="p-8">
      <header className="flex items-center gap-6">
        {cover && <img src={packUrl(cover.thumb)} alt="" className="aspect-[12/17] w-24 rounded-lg object-cover" />}
        <div>
          <h1 className="display-type text-3xl">{state.club.name}</h1>
          <p className="mt-1 text-muted-foreground">Escolha a cara do seu clube. O banner aparece na tela inicial.</p>
        </div>
      </header>
      {catalog.banners.length === 0 && <p className="mt-10 rounded-xl border p-6 text-muted-foreground">Capas e banners aparecem aqui quando o pacote de imagens está instalado. Veja no README como preparar o seu.</p>}
      {catalog.banners.length > 0 && <Picker title="Banner" wide items={catalog.banners} selected={state.bannerId} onPick={(bannerId) => update((s) => ({ ...s, bannerId }))} />}
      {catalog.covers.length > 0 && <Picker title="Capa" items={catalog.covers} selected={state.coverId} onPick={(coverId) => update((s) => ({ ...s, coverId }))} />}
    </div>
  )
}
