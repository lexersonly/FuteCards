import { useState } from 'react'
import { Goal, Handshake, Newspaper, ShieldAlert, Star, ThumbsDown, Trophy, Play } from 'lucide-react'
import type { Card } from '../../shared/types'
import { teamOverall } from '../../game/collection/formations'
import { Button } from '@/components/motion/button/base'
import { CardViewer } from '@/components/card-viewer'
import { PlayerCard } from '@/components/player-card'
import { packUrl, useGame } from '@/lib/game-context'

export function HomeScreen() {
  const { catalog, cardById, state, goTo } = useGame()
  const [open, setOpen] = useState<Card | null>(null)
  const banner = catalog.banners.find((b) => b.id === state.bannerId)
  const starters = state.squad.starters.map((id) => cardById.get(id)!)
  const best = [...starters].sort((a, b) => b.ovr - a.ovr).slice(0, 6)
  const { wins, draws, losses, goalsFor, goalsAgainst } = state.record
  const shield = catalog.shields[state.club.name]
  return (
    <div className="flex min-h-full flex-col">
      <section className="relative flex min-h-[21rem] flex-1 items-end overflow-hidden p-8">
        {banner && <img src={packUrl(banner.file)} alt="" className="absolute inset-0 size-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/55 to-background/10" />
        <div className="relative flex w-full items-end gap-6">
          {shield && <img src={packUrl(shield)} alt="" className="h-28 w-28 object-contain drop-shadow-2xl" />}
          <div className="min-w-0 flex-1">
            <h1 className="display-type truncate text-5xl">{state.club.name}</h1>
            <p className="mt-2 text-lg text-white/80">Time {teamOverall(starters, state.squad.formation)} no {state.squad.formation}</p>
          </div>
          <Button size="lg" onClick={() => goTo('match')}><Play size={18} /> Jogar partida</Button>
        </div>
      </section>
      <section className="p-8 pt-4">
        <dl className="mb-6 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          {([[Trophy, 'Vitórias', wins], [Handshake, 'Empates', draws], [ThumbsDown, 'Derrotas', losses], [Goal, 'Gols feitos', goalsFor], [ShieldAlert, 'Gols sofridos', goalsAgainst]] as const).map(([Icon, label, value]) => (
            <div key={label} className="flex items-center gap-2"><Icon size={17} aria-hidden /><dt className="text-muted-foreground">{label}</dt><dd className="font-bold tabular-nums">{value}</dd></div>
          ))}
        </dl>
        {state.world.news[0] && (
          <button type="button" onClick={() => goTo('market')} className="mb-6 flex w-full items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left text-sm hover:bg-muted"><Newspaper size={17} className="shrink-0" /> <span className="min-w-0 flex-1 truncate">{state.world.news[0]}</span><span className="font-semibold">Ver mercado</span></button>
        )}
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Star size={18} /> Destaques do time</h2>
        <div className="grid grid-cols-6 gap-4">
          {best.map((card) => (
            <button key={card.id} type="button" aria-label={`Ver ${card.name}`} onClick={() => setOpen(card)} className="rounded-[5%] transition-transform hover:-translate-y-1">
              <PlayerCard card={card} catalog={catalog} />
            </button>
          ))}
        </div>
      </section>
      {open && <CardViewer card={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
