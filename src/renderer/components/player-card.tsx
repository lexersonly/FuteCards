import { memo, useState } from 'react'
import { Star } from 'lucide-react'
import { RARITIES, type Card, type Catalog, type Rarity } from '../../shared/types'
import { customUrl, packUrl } from '@/lib/game-context'
import { cn } from '@/lib/utils'

export const RARITY_LABEL: Record<Rarity, string> = { bronze: 'Bronze', prata: 'Prata', ouro: 'Ouro', especial: 'Especial', lenda: 'Lenda', icone: 'Ícone' }
const WORD: Record<Rarity, string> = { bronze: 'BR', prata: 'BRASIL', ouro: 'CRAQUE', especial: 'SHOW', lenda: 'LENDA', icone: 'ÍCONE' }

const hash = (text: string): number => [...text].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)

interface Props {
  card: Card
  catalog: Catalog
  /** Usa as imagens grandes; deixe desligado em listas. */
  large?: boolean
  className?: string
}

export const PlayerCard = memo(function PlayerCard({ card, catalog, large = false, className }: Props) {
  const [failed, setFailed] = useState<Record<string, boolean>>({})
  const seed = hash(card.id)
  const cover = catalog.covers[seed % (catalog.covers.length || 1)]
  const available = (file: string | undefined): string | undefined => (file && !failed[file] ? file : undefined)
  const portrait = available((large ? catalog.photos : catalog.thumbs)[card.id])
  const action = available((large ? catalog.actions : catalog.actionThumbs)[card.id])
  const shield = catalog.shields[card.club]
  // O detalhe entre parênteses, como a fase da carreira, aparece no verso.
  const shortName = card.name.replace(/\s*\(.*\)$/, '')
  const custom = catalog.custom?.[card.id]
  const word = WORD[card.rarity]
  const image = (file: string, name: string, extra: Record<string, unknown> = {}) => (
    <img className={name} src={packUrl(file)} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed((f) => ({ ...f, [file]: true }))} {...extra} />
  )
  if (custom && !failed[custom]) {
    return (
      <div className={cn('fc-card', className)} data-rarity={card.rarity} data-custom="">
        <img className="base" src={customUrl(custom)} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed((f) => ({ ...f, [custom]: true }))} />
        <div className="ovr">{card.ovr}<small>{card.pos}</small></div>
        <div className="name" style={{ fontSize: `${Math.max(6.6, Math.min(10.5, 140 / shortName.length))}cqw` }}>{shortName}</div>
      </div>
    )
  }
  return (
    <div className={cn('fc-card', className)} data-rarity={card.rarity}>
      <div className="frame" />
      <div className="window">
        {cover
          ? image(large ? cover.file : cover.thumb, 'art')
          : <div className="art" style={{ background: `conic-gradient(from ${seed % 360}deg at 70% 20%, #3f3f3f, #111, #6b6b6b, #1b1b1b, #3f3f3f)` }} />}
        <div className="rays" />
        <div className="word" aria-hidden style={{ fontSize: `${Math.min(46, 150 / word.length)}cqw` }}>{word}</div>
        {portrait && image(portrait, 'portrait', action ? { 'data-paired': '' } : {})}
        {action && !portrait && image(action, 'ghost')}
        {action && image(action, 'action', portrait ? {} : { 'data-solo': '' })}
        {!portrait && !action && <div className="initials" aria-hidden>{shortName.split(' ').map((w) => w[0]).slice(0, 2).join('')}</div>}
        <div className="floor" />
        {shield
          ? <img className="crest" src={packUrl(shield)} alt={card.club} loading="lazy" draggable={false} />
          : <span className="crest-text">{card.club.slice(0, 3).toUpperCase()}</span>}
        <div className="ovr">{card.ovr}<small>{card.pos}</small></div>
        <div className="name" style={{ fontSize: `${Math.max(6.6, Math.min(11, 145 / shortName.length))}cqw` }}>{shortName}</div>
      </div>
      <div className="plate" role="img" aria-label={RARITY_LABEL[card.rarity]}>
        {Array.from({ length: RARITIES.indexOf(card.rarity) + 1 }, (_, i) => <Star key={i} aria-hidden />)}
      </div>
    </div>
  )
})
