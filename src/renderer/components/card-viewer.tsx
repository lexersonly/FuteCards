import { useState } from 'react'
import { motion } from 'motion/react'
import { RotateCw, X } from 'lucide-react'
import type { Card } from '../../shared/types'
import { Button } from './motion/button/base'
import { TiltCard } from './motion/tilt-card'
import { Dialog } from './dialog'
import { PlayerCard, RARITY_LABEL } from './player-card'
import { ATTR_ICON } from '@/lib/icons'
import { useGame } from '@/lib/game-context'

const ATTRS = [['rit', 'Ritmo'], ['chu', 'Chute'], ['pas', 'Passe'], ['dri', 'Drible'], ['def', 'Defesa'], ['fis', 'Físico']] as const

/** Carta grande que inclina com o mouse e vira para mostrar os atributos. */
export function CardViewer({ card, onClose }: { card: Card; onClose: () => void }) {
  const { catalog, state } = useGame()
  const [flipped, setFlipped] = useState(false)
  const copies = state.owned[card.id] ?? 0
  return (
    <Dialog label={card.name} onClose={onClose}>
      <div className="flex flex-col items-center gap-5 p-4">
        <TiltCard max={26} className="rounded-2xl">
          <button type="button" aria-label="Virar carta" onClick={() => setFlipped((f) => !f)} className="block h-[min(68vh,620px)] aspect-[12/17] [perspective:1400px]">
            <motion.div className="relative size-full [transform-style:preserve-3d]" animate={{ rotateY: flipped ? 180 : 0 }} transition={{ type: 'spring', stiffness: 120, damping: 18 }}>
              <PlayerCard card={card} catalog={catalog} large className="absolute inset-0 [backface-visibility:hidden]" />
              <div className="absolute inset-0 flex flex-col justify-between rounded-[5%] border border-white/30 bg-card p-8 text-left [backface-visibility:hidden] [transform:rotateY(180deg)]">
                <div>
                  <p className="display-type text-3xl leading-tight">{card.name}</p>
                  <p className="mt-1 text-muted-foreground">{card.club}, {card.era === 'atual' ? 'elenco atual' : card.era === 'demo' ? 'elenco fictício' : card.era}</p>
                </div>
                <dl className="space-y-3">
                  {ATTRS.map(([key, label]) => {
                    const Icon = ATTR_ICON[key]
                    return (
                    <div key={key} className="grid grid-cols-[6rem_1fr_2rem] items-center gap-3">
                      <dt className="flex items-center gap-2 text-sm text-muted-foreground"><Icon size={16} /> {label}</dt>
                      <dd className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-foreground" style={{ width: `${card.attrs[key]}%` }} /></dd>
                      <span className="text-right font-bold tabular-nums">{card.attrs[key]}</span>
                    </div>
                    )
                  })}
                </dl>
                <p className="text-sm text-muted-foreground">{RARITY_LABEL[card.rarity]}. {copies ? `Você tem ${copies}.` : 'Ainda não está no seu álbum.'}</p>
              </div>
            </motion.div>
          </button>
        </TiltCard>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setFlipped((f) => !f)}><RotateCw size={16} /> Virar</Button>
          <Button variant="ghost" onClick={onClose}><X size={16} /> Fechar</Button>
        </div>
      </div>
    </Dialog>
  )
}
