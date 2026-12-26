import { memo, useState } from 'react'
import type { Card, Catalog, Rarity } from '../../shared/types'
import { packUrl } from '@/lib/game-context'
import { cn } from '@/lib/utils'

export const RARITY_LABEL: Record<Rarity, string> = { bronze: 'Bronze', prata: 'Prata', ouro: 'Ouro', especial: 'Especial', lenda: 'Lenda', icone: 'Ícone' }

const hash = (text: string): number => [...text].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)

interface Props {
  card: Card
  catalog: Catalog
  /** Usa as imagens grandes; deixe desligado em listas. */
  large?: boolean
  coverId?: string | null
  className?: string
}

export const PlayerCard = memo(function PlayerCard({ card, catalog, large = false, coverId, className }: Props) {
  const [photoFailed, setPhotoFailed] = useState(false)
  const cover = catalog.covers.find((c) => c.id === coverId) ?? catalog.covers[hash(card.id) % (catalog.covers.length || 1)]
  const photo = (large ? catalog.photos : catalog.thumbs)[card.id]
  const shield = catalog.shields[card.club]
  // O detalhe entre parênteses, como a fase da carreira, aparece no verso.
  const shortName = card.name.replace(/\s*\(.*\)$/, '')
  const tone = hash(card.id) % 360
  return (
    <div className={cn('fc-card', className)} data-rarity={card.rarity}>
      {cover
        ? <img className="art" src={packUrl(large ? cover.file : cover.thumb)} alt="" loading="lazy" decoding="async" draggable={false} />
        : <div className="art" style={{ background: `conic-gradient(from ${tone}deg at 70% 20%, #3f3f3f, #111, #6b6b6b, #1b1b1b, #3f3f3f)` }} />}
      <div className="shade shade-back" />
      {photo && !photoFailed
        ? <img className="photo" src={packUrl(photo)} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setPhotoFailed(true)} />
        : <div className="initials" aria-hidden>{card.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</div>}
      <div className="shade" />
      <div className="ovr">{card.ovr}<small>{card.pos}</small></div>
      {shield
        ? <img className="crest" src={packUrl(shield)} alt={card.club} loading="lazy" draggable={false} />
        : <span className="crest-text">{card.club.slice(0, 3).toUpperCase()}</span>}
      <div className="name" style={{ fontSize: `${Math.max(6.6, Math.min(11, 150 / shortName.length))}cqw` }}>{shortName}</div>
      <div className="rarity">{RARITY_LABEL[card.rarity]}</div>
    </div>
  )
})
