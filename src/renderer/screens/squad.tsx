import { useState } from 'react'
import { Wand2 } from 'lucide-react'
import type { Card } from '../../shared/types'
import { FORMATIONS, pickLineup, positionFit, slotsOf, teamOverall } from '../../game/collection/formations'
import { Button } from '@/components/motion/button/base'
import { PlayerCard } from '@/components/player-card'
import { Tabs, TabsList, TabsTrigger } from '@/components/motion/tabs'
import { useGame } from '@/lib/game-context'
import { cn } from '@/lib/utils'

export function SquadScreen() {
  const { catalog, cardById, state, update } = useGame()
  const [slot, setSlot] = useState<number | null>(null)
  const { formation, starters } = state.squad
  const slots = slotsOf(formation)
  const owned = Object.keys(state.owned).map((id) => cardById.get(id)).filter((c): c is Card => !!c)
  const target = slot === null ? null : slots[slot]!
  const reserves = owned.filter((c) => !starters.includes(c.id))
    .sort((a, b) => (target ? b.ovr * positionFit(b.pos, target.pos) - a.ovr * positionFit(a.pos, target.pos) : b.ovr - a.ovr))

  const lineup = (name: string, pool: Card[]): void => update((s) => ({ ...s, squad: { formation: name, ...pickLineup(pool, name) } }))
  const setFormation = (name: string): void => {
    // Mantém os onze escolhidos, só redistribui as posições.
    const eleven = pickLineup(starters.map((id) => cardById.get(id)!), name).starters
    update((s) => ({ ...s, squad: { ...s.squad, formation: name, starters: eleven } }))
    setSlot(null)
  }
  const clickStarter = (i: number): void => {
    if (slot === null || slot === i) {
      setSlot(slot === i ? null : i)
      return
    }
    update((s) => {
      const next = [...s.squad.starters]
      ;[next[slot], next[i]] = [next[i]!, next[slot]!]
      return { ...s, squad: { ...s.squad, starters: next } }
    })
    setSlot(null)
  }
  const bringIn = (card: Card): void => {
    if (slot === null) return
    update((s) => {
      const out = s.squad.starters[slot]!
      const next = s.squad.starters.map((id, i) => (i === slot ? card.id : id))
      const bench = [out, ...s.squad.bench.filter((id) => id !== card.id)].slice(0, 9)
      return { ...s, squad: { ...s.squad, starters: next, bench } }
    })
    setSlot(null)
  }

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_19rem]">
      <section className="flex min-h-0 flex-col gap-4 p-6">
        <header className="flex flex-wrap items-center gap-4">
          <h1 className="display-type mr-auto text-3xl">Elenco <span className="text-muted-foreground tabular-nums">{teamOverall(starters.map((id) => cardById.get(id)!), formation)}</span></h1>
          <Tabs value={formation} onValueChange={setFormation}>
            <TabsList>{Object.keys(FORMATIONS).map((f) => <TabsTrigger key={f} value={f}>{f}</TabsTrigger>)}</TabsList>
          </Tabs>
          <Button variant="secondary" onClick={() => { lineup(formation, owned); setSlot(null) }}><Wand2 size={16} /> Melhor time</Button>
        </header>
        <div className="pitch min-h-0 flex-1 border">
          <PitchLines />
          {slots.map((s, i) => {
            const card = cardById.get(starters[i]!)!
            const fit = positionFit(card.pos, s.pos)
            return (
              <button key={card.id} type="button" onClick={() => clickStarter(i)} aria-pressed={slot === i} aria-label={`${s.pos}: ${card.name}`}
                className={cn('token w-[clamp(3.6rem,8cqw,6.5rem)] rounded-lg p-0.5', slot === i && 'z-10 bg-white')}
                style={{ '--x': 0.07 + s.x * 0.98, '--y': 0.5 + (s.y - 0.5) * 0.92 } as React.CSSProperties}>
                <PlayerCard card={card} catalog={catalog} />
                <span className={cn('mt-0.5 block text-center text-[11px] font-bold', slot === i && 'text-black', fit < 0.9 && slot !== i && 'text-destructive')}>{s.pos}{fit < 1 && ` (${Math.round(card.ovr * fit)})`}</span>
              </button>
            )
          })}
        </div>
      </section>
      <aside className="flex min-h-0 flex-col border-l">
        <p className="border-b p-4 text-sm text-muted-foreground">{target ? `Quem entra de ${target.pos}? Ou clique em outro titular para trocar os dois.` : 'Clique em um titular para trocar.'}</p>
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          {reserves.map((card) => (
            <li key={card.id}>
              <button type="button" disabled={slot === null} onClick={() => bringIn(card)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left enabled:hover:bg-muted disabled:opacity-70">
                <PlayerCard card={card} catalog={catalog} className="w-11 shrink-0" />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{card.name}</span><span className="text-xs text-muted-foreground">{card.pos}, {card.club}</span></span>
                <span className="font-bold tabular-nums">{target ? Math.round(card.ovr * positionFit(card.pos, target.pos)) : card.ovr}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  )
}

export function PitchLines() {
  return (
    <svg aria-hidden viewBox="0 0 105 68" preserveAspectRatio="none" className="absolute inset-0 size-full" fill="none" stroke="rgb(255 255 255 / .3)" strokeWidth=".3">
      <rect x="1.5" y="1.5" width="102" height="65" />
      <path d="M52.5 1.5v65M1.5 14h16v40h-16M1.5 25h5.5v18H1.5M103.5 14h-16v40h16M103.5 25H98v18h5.5M17.5 27a9 9 0 0 1 0 14M87.5 27a9 9 0 0 0 0 14" />
      <circle cx="52.5" cy="34" r="9" />
    </svg>
  )
}
