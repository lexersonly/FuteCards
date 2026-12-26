import { useDeferredValue, useMemo, useState } from 'react'
import { Lock, Search } from 'lucide-react'
import { RARITIES, type Card, type Rarity } from '../../shared/types'
import { CardViewer } from '@/components/card-viewer'
import { PlayerCard, RARITY_LABEL } from '@/components/player-card'
import { Tabs, TabsList, TabsTrigger } from '@/components/motion/tabs'
import { useGame } from '@/lib/game-context'
import { cn } from '@/lib/utils'

const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function CollectionScreen() {
  const { catalog, state } = useGame()
  const [rarity, setRarity] = useState<Rarity | 'todas'>('todas')
  const [query, setQuery] = useState('')
  const search = useDeferredValue(plain(query.trim()))
  const [open, setOpen] = useState<Card | null>(null)
  const cards = useMemo(() => catalog.cards
    .filter((c) => (rarity === 'todas' || c.rarity === rarity) && plain(`${c.name} ${c.club}`).includes(search))
    .sort((a, b) => b.ovr - a.ovr), [catalog, rarity, search])
  const total = catalog.cards.filter((c) => state.owned[c.id]).length
  return (
    <div className="p-8">
      <header className="mb-6 flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="display-type text-3xl">Álbum</h1>
          <p className="mt-1 text-muted-foreground tabular-nums">{total} de {catalog.cards.length} cartas</p>
        </div>
        <div className="relative">
          <Search size={16} aria-hidden className="absolute left-4 top-3 text-muted-foreground" />
          <input type="search" aria-label="Buscar jogador ou clube" placeholder="Buscar jogador ou clube" value={query} onChange={(e) => setQuery(e.target.value)} className="h-10 w-64 rounded-full border bg-card pl-10 pr-4 text-sm" />
        </div>
      </header>
      <Tabs value={rarity} onValueChange={setRarity} className="mb-6">
        <TabsList>
          <TabsTrigger value="todas">Todas</TabsTrigger>
          {RARITIES.map((r) => <TabsTrigger key={r} value={r}>{RARITY_LABEL[r]}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      {cards.length === 0 && <p className="py-20 text-center text-muted-foreground">Nenhuma carta com esse filtro.</p>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4">
        {cards.map((card) => (
          <button
            key={card.id}
            type="button"
            aria-label={`Ver ${card.name}${state.owned[card.id] ? '' : ', não obtida'}`}
            onClick={() => setOpen(card)}
            className={cn('relative rounded-[5%] transition-[transform,opacity] [content-visibility:auto] [contain-intrinsic-size:auto_15rem] hover:-translate-y-1', !state.owned[card.id] && 'opacity-50 grayscale hover:opacity-80')}
          >
            <PlayerCard card={card} catalog={catalog} />
            {!state.owned[card.id] && <Lock aria-hidden size={22} className="absolute right-4 top-4 drop-shadow-[0_0_4px_#000]" />}
          </button>
        ))}
      </div>
      {open && <CardViewer card={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
