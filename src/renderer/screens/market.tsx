import { useDeferredValue, useMemo, useState } from 'react'
import { ArrowRightLeft, BadgePercent, Coins, Gavel, Handshake, MessageCircleX, Newspaper, Search, UserMinus, UserPlus, X } from 'lucide-react'
import { POSITIONS, type Card, type Position } from '../../shared/types'
import type { GameState } from '../../shared/save-schema'
import { buyerFor, makeOffer, payClause, quoteFor, refuseOffer, sell, type Refusal } from '../../game/market/market'
import { isCurrent } from '../../game/market/world'
import { Button } from '@/components/motion/button/base'
import { Dialog } from '@/components/dialog'
import { PlayerCard } from '@/components/player-card'
import { Tabs, TabsList, TabsTrigger } from '@/components/motion/tabs'
import { useGame } from '@/lib/game-context'

const coins = (n: number): string => n.toLocaleString('pt-BR')
const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const REFUSAL: Record<Refusal, string> = {
  'saldo-insuficiente': 'Moedas insuficientes para essa proposta.',
  'nao-esta-a-venda': 'Esse jogador não está à venda.',
  'conversa-encerrada': 'O clube só volta a conversar depois da próxima partida.',
  'elenco-minimo': 'Seu elenco ficaria pequeno demais. Contrate alguém antes.',
  'unico-goleiro': 'É o seu único goleiro. Contrate outro antes.',
  'proposta-expirou': 'Nenhum clube quer fechar agora.',
}
type Tab = 'contratar' | 'vender' | 'noticias'

export function MarketScreen() {
  const { state } = useGame()
  const [tab, setTab] = useState<Tab>('contratar')
  return (
    <div className="p-8">
      <header className="mb-6 flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="display-type text-3xl">Mercado</h1>
          <p className="mt-1 text-muted-foreground">Rodada {state.world.day}. Depois de cada partida os preços mudam e as conversas reabrem.</p>
        </div>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="contratar">Contratar</TabsTrigger>
            <TabsTrigger value="vender">Vender{state.world.offers.length > 0 && ` (${state.world.offers.length})`}</TabsTrigger>
            <TabsTrigger value="noticias">Notícias</TabsTrigger>
          </TabsList>
        </Tabs>
      </header>
      {tab === 'contratar' ? <Buy /> : tab === 'vender' ? <Sell /> : <News />}
    </div>
  )
}

function Buy() {
  const { catalog, state } = useGame()
  const [position, setPosition] = useState<Position | ''>('')
  const [affordable, setAffordable] = useState(false)
  const [query, setQuery] = useState('')
  const search = useDeferredValue(plain(query.trim()))
  const [open, setOpen] = useState<string | null>(null)
  const all = useMemo(() => catalog.cards.filter((c) => isCurrent(c) && !state.owned[c.id]).map((card) => ({ card, quote: quoteFor(state, catalog, card) })), [catalog, state])
  const list = all
    .filter(({ card, quote }) => (!position || card.pos === position) && (!affordable || quote.ask <= state.coins) && plain(`${card.name} ${card.club}`).includes(search))
    .sort((a, b) => Number(b.quote.listed) - Number(a.quote.listed) || b.card.ovr - a.card.ovr)
  const target = catalog.cards.find((c) => c.id === open)
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
        <div className="relative">
          <Search size={16} aria-hidden className="absolute left-4 top-3 text-muted-foreground" />
          <input type="search" aria-label="Buscar jogador ou clube" placeholder="Buscar jogador ou clube" value={query} onChange={(e) => setQuery(e.target.value)} className="h-10 w-64 rounded-full border bg-card pl-10 pr-4" />
        </div>
        <select aria-label="Posição" value={position} onChange={(e) => setPosition(e.target.value as Position | '')} className="h-10 rounded-full border bg-card px-4">
          <option value="">Todas as posições</option>
          {POSITIONS.map((p) => <option key={p}>{p}</option>)}
        </select>
        <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={affordable} onChange={(e) => setAffordable(e.target.checked)} className="size-4 accent-white" /> Só quem cabe no bolso</label>
        <span className="ml-auto text-muted-foreground tabular-nums">{list.length} jogadores</span>
      </div>
      {list.length === 0 && <p className="py-20 text-center text-muted-foreground">Nenhum jogador com esse filtro.</p>}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-3">
        {list.map(({ card, quote }) => (
          <li key={card.id}>
            <button type="button" onClick={() => setOpen(card.id)} aria-label={`Negociar ${card.name}`} className="flex w-full items-center gap-4 rounded-2xl border bg-card p-3 text-left transition-colors hover:border-foreground/60 hover:bg-muted">
              <PlayerCard card={card} catalog={catalog} className="w-16 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{card.name}</span>
                <span className="block truncate text-sm text-muted-foreground">{card.pos}, {card.club || 'sem clube'}</span>
                <span className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold tabular-nums"><Coins size={14} /> {coins(quote.ask)}</span>
                {quote.closed ? <Tag Icon={MessageCircleX} text="Conversa encerrada" /> : quote.listed ? <Tag Icon={BadgePercent} text="Quer sair" /> : quote.freeAgent && <Tag Icon={UserPlus} text="Livre" />}
              </span>
              <span className="display-type text-2xl tabular-nums">{card.ovr}</span>
            </button>
          </li>
        ))}
      </ul>
      {target && <Negotiation key={target.id} card={target} onClose={() => setOpen(null)} />}
    </>
  )
}

const Tag = ({ Icon, text }: { Icon: typeof Coins; text: string }) => <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-foreground px-2 py-0.5 text-[11px] font-bold text-background"><Icon size={12} /> {text}</span>

function Negotiation({ card, onClose }: { card: Card; onClose: () => void }) {
  const { catalog, state, update, notify } = useGame()
  const quote = quoteFor(state, catalog, card)
  const [amount, setAmount] = useState(() => Math.min(quote.ask, state.coins))
  const [message, setMessage] = useState('')
  const seller = card.club || card.name
  const done = (next: GameState): void => {
    update(() => next)
    notify(`${card.name} é seu! Veja no elenco.`)
    onClose()
  }
  const propose = (): void => {
    const result = makeOffer(state, catalog, card, amount)
    if (!result.ok) return setMessage(REFUSAL[result.reason])
    if (result.reply === 'aceita') return done(result.state)
    update(() => result.state)
    const ask = quoteFor(result.state, catalog, card).ask
    setMessage(result.reply === 'encerrada' ? `${seller} encerrou a conversa. Tente de novo depois da próxima partida.` : `${seller} recusou, mas fecha por ${coins(ask)}.`)
  }
  const clause = (): void => {
    const result = payClause(state, catalog, card)
    if (result.ok) done(result.state)
    else setMessage(REFUSAL[result.reason])
  }
  return (
    <Dialog label={`Negociar ${card.name}`} onClose={onClose}>
      <div className="flex w-[46rem] max-w-full gap-8 rounded-2xl border bg-card p-7">
        <PlayerCard card={card} catalog={catalog} large className="w-56 shrink-0 self-center" />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="display-type text-2xl">{card.name}</h2>
          <p className="text-muted-foreground">{card.pos}, {card.club || 'sem clube'}</p>
          <dl className="mt-4 space-y-1.5 text-sm">
            {([['Valor de mercado', quote.value], ['Pedida', quote.ask], ['Multa rescisória', quote.clause], ['Você tem', state.coins]] as const).map(([label, value]) => (
              <div key={label} className="flex justify-between"><dt className="text-muted-foreground">{label}</dt><dd className="font-bold tabular-nums">{coins(value)}</dd></div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-muted-foreground">
            {quote.listed && 'Ele quer sair, então o clube aceita menos. '}
            {quote.demanding && 'Ele acha seu time pequeno e pede mais para vir. '}
            {quote.closed ? '' : `Restam ${quote.triesLeft} ${quote.triesLeft === 1 ? 'proposta' : 'propostas'} nesta rodada.`}
          </p>
          <label className="mt-4 text-sm font-semibold">Sua proposta
            <input type="number" min={0} max={state.coins} step={10} value={amount} disabled={quote.closed} onChange={(e) => setAmount(Math.max(0, Math.floor(Number(e.target.value) || 0)))} className="mt-1 block h-11 w-full rounded-lg border bg-background px-3 text-lg font-bold tabular-nums disabled:opacity-50" />
          </label>
          <p role="status" className="mt-2 min-h-10 text-sm">{message}</p>
          <div className="mt-auto flex flex-wrap gap-2">
            <Button disabled={quote.closed || amount > state.coins} onClick={propose}><Handshake size={16} /> Fazer proposta</Button>
            {!quote.freeAgent && <Button variant="secondary" disabled={quote.clause > state.coins} onClick={clause}><Gavel size={16} /> Pagar multa</Button>}
            <Button variant="ghost" className="ml-auto" onClick={onClose}>Fechar</Button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}

function Sell() {
  const { catalog, state, update, notify } = useGame()
  const [confirming, setConfirming] = useState<string | null>(null)
  const list = catalog.cards.filter((c) => state.owned[c.id] && isCurrent(c))
    .map((card) => ({ card, buyer: buyerFor(state, catalog, card) }))
    .sort((a, b) => Number(b.buyer?.received ?? false) - Number(a.buyer?.received ?? false) || b.card.ovr - a.card.ovr)
  const close = (card: Card): void => {
    setConfirming(null)
    const result = sell(state, catalog, card)
    if (!result.ok) return notify(REFUSAL[result.reason], 'warning')
    update(() => result.state)
    notify(`${card.name} vendido por ${coins(result.price)} moedas.`)
  }
  return (
    <ul className="space-y-2">
      {list.map(({ card, buyer }) => (
        <li key={card.id} className="flex items-center gap-4 rounded-2xl border bg-card p-3">
          <PlayerCard card={card} catalog={catalog} className="w-12 shrink-0" />
          <span className="min-w-0 flex-1"><span className="block truncate font-bold">{card.name} <span className="font-normal text-muted-foreground">{card.pos} {card.ovr}{state.squad.starters.includes(card.id) && ', titular'}</span></span>
            {buyer && <span className="text-sm text-muted-foreground">{buyer.received ? <b className="text-foreground">Proposta do {buyer.club}</b> : `O ${buyer.club} paga`} <span className="tabular-nums">{coins(buyer.price)}</span></span>}</span>
          {buyer?.received && <Button variant="ghost" size="sm" onClick={() => update((s) => refuseOffer(s, card.id))}><X size={15} /> Recusar</Button>}
          {confirming === card.id
            ? <Button size="sm" onClick={() => close(card)}>Confirmar venda</Button>
            : <Button variant="secondary" size="sm" disabled={!buyer} aria-label={`Vender ${card.name}`} onClick={() => setConfirming(card.id)}><UserMinus size={15} /> Vender</Button>}
        </li>
      ))}
    </ul>
  )
}

function News() {
  const { state } = useGame()
  if (!state.world.news.length) return <p className="py-20 text-center text-muted-foreground"><Newspaper className="mx-auto mb-3" /> Nada por enquanto.</p>
  return (
    <ul className="max-w-3xl divide-y">
      {state.world.news.map((text, i) => <li key={`${i}-${text}`} className="flex items-start gap-3 py-3"><ArrowRightLeft size={17} className="mt-0.5 shrink-0 text-muted-foreground" /> {text}</li>)}
    </ul>
  )
}
