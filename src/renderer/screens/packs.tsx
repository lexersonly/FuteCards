import { useState } from 'react'
import { motion } from 'motion/react'
import { Coins, Layers, PackageOpen, Star } from 'lucide-react'
import { RARITIES } from '../../shared/types'
import { openPack, PACKS, realOdds, type PackType, type PulledCard } from '../../game/packs/packs'
import { Button } from '@/components/motion/button/base'
import { Dialog } from '@/components/dialog'
import { PlayerCard, RARITY_LABEL } from '@/components/player-card'
import { packUrl, useGame } from '@/lib/game-context'

const coins = (n: number): string => n.toLocaleString('pt-BR')

export function PacksScreen() {
  const { catalog, state, update, notify } = useGame()
  const [pulls, setPulls] = useState<PulledCard[] | null>(null)

  const buy = (pack: PackType): void => {
    const seed = crypto.getRandomValues(new Int32Array(1))[0]!
    const result = openPack(state, pack.id, catalog.cards, { seed })
    if (!result.ok) {
      notify('Moedas insuficientes para esse pacote.', 'warning')
      return
    }
    update(() => result.state)
    setPulls(result.pulls)
  }

  return (
    <div className="p-8">
      <h1 className="display-type text-3xl">Pacotes</h1>
      <p className="mt-1 text-muted-foreground">Aqui só saem lendas do passado. Quem ainda joga você contrata no mercado. Carta repetida devolve moedas.</p>
      <div className="mt-8 grid grid-cols-2 gap-5 xl:grid-cols-4">
        {PACKS.map((pack, i) => {
          const art = catalog.covers[(i * 7 + 3) % (catalog.covers.length || 1)]
          return (
            <article key={pack.id} className="flex flex-col overflow-hidden rounded-2xl border bg-card">
              <div className="relative h-44 overflow-hidden bg-[conic-gradient(from_210deg_at_60%_30%,#4a4a4a,#111,#777,#1b1b1b,#4a4a4a)]">
                {art && <img src={packUrl(art.thumb)} alt="" className="absolute inset-0 size-full object-cover" />}
                <div className="absolute inset-0 bg-gradient-to-t from-card to-transparent" />
                <h2 className="display-type absolute bottom-3 left-5 text-3xl">{pack.name}</h2>
              </div>
              <div className="flex flex-1 flex-col gap-4 p-5">
                <p className="text-sm">{pack.about}</p>
                <p className="flex items-center gap-2 text-sm"><Layers size={16} /> {pack.size} {pack.size === 1 ? 'carta' : 'cartas'}</p>
                <dl className="space-y-1 text-sm">
                  {realOdds(pack, catalog.cards).map(([r, odd]) => (
                    <div key={r} className="flex justify-between text-muted-foreground"><dt className="flex items-center gap-2"><Star size={13} className={RARITIES.indexOf(r) > 2 ? 'fill-current' : ''} /> {RARITY_LABEL[r]}</dt><dd className="tabular-nums">{odd}%</dd></div>
                  ))}
                </dl>
                <Button className="mt-auto w-full" disabled={state.coins < pack.price} onClick={() => buy(pack)}><Coins size={16} /> Abrir por {coins(pack.price)}</Button>
              </div>
            </article>
          )
        })}
      </div>
      {pulls && (
        <Dialog label="Cartas do pacote" onClose={() => setPulls(null)}>
          <div className="flex flex-col items-center gap-8 p-6">
            <div className="flex gap-5 [perspective:1400px]">
              {pulls.map(({ card, duplicate, refund }, i) => (
                <motion.div key={i} className="w-[min(17vw,15rem)]" initial={{ rotateY: 180, opacity: 0, y: 60 }} animate={{ rotateY: 0, opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.35, type: 'spring', stiffness: 90, damping: 15 }}>
                  <PlayerCard card={card} catalog={catalog} large />
                  <p className="mt-3 text-center text-sm text-muted-foreground">{duplicate ? `Repetida, +${coins(refund)} moedas` : 'Carta nova'}</p>
                </motion.div>
              ))}
            </div>
            <Button size="lg" onClick={() => setPulls(null)}><PackageOpen size={18} /> Guardar no álbum</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
