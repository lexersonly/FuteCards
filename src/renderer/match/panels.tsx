import { useState } from 'react'
import { ArrowDown, ArrowLeftRight, ArrowUp, ChartPie, Flag, Gauge, Goal, Send, Target, TriangleAlert, type LucideIcon } from 'lucide-react'
import { minuteOf, substitute } from '../../game/match/engine'
import type { MatchEvent, MatchPlayer, MatchState } from '../../game/match/types'
import { Dialog } from '@/components/dialog'
import { Button } from '@/components/motion/button/base'
import { PlayerCard } from '@/components/player-card'
import { useGame } from '@/lib/game-context'
import { cn } from '@/lib/utils'

export function Stats({ match }: { match: MatchState }) {
  const [a, b] = match.teams.map((t) => t.stats) as [MatchState['teams'][0]['stats'], MatchState['teams'][0]['stats']]
  const share = Math.round((a.possession / (a.possession + b.possession || 1)) * 100)
  const accuracy = (s: typeof a): string => `${Math.round((s.passesOk / (s.passes || 1)) * 100)}%`
  const rows: [string, string | number, string | number, LucideIcon][] = [
    ['Posse', `${share}%`, `${100 - share}%`, ChartPie], ['Finalizações', a.shots, b.shots, Target], ['No gol', a.onTarget, b.onTarget, Goal],
    ['Gols esperados', a.xg.toFixed(1).replace('.', ','), b.xg.toFixed(1).replace('.', ','), Gauge], ['Passes certos', accuracy(a), accuracy(b), Send],
    ['Escanteios', a.corners, b.corners, Flag], ['Impedimentos', a.offsides, b.offsides, ArrowLeftRight], ['Faltas', a.fouls, b.fouls, TriangleAlert],
  ]
  return (
    <table className="m-4 text-sm tabular-nums">
      <tbody>{rows.map(([label, x, y, Icon]) => <tr key={label}><td className="w-10 py-0.5 font-bold">{x}</td><th scope="row" className="text-center font-normal text-muted-foreground"><Icon size={14} className="mr-1.5 inline align-[-2px]" />{label}</th><td className="w-10 text-right font-bold">{y}</td></tr>)}</tbody>
    </table>
  )
}

/** Cartão do autor do gol, com a carta de verdade quando ela existe no catálogo. */
export function GoalCard({ event, score, assist, teams }: { event: MatchEvent; score: [number, number]; assist: string | null; teams: [string, string] }) {
  const { cardById, catalog } = useGame()
  const card = event.player ? cardById.get(event.player) : undefined
  return (
    <div role="status" className="goal-card pointer-events-none absolute left-5 top-5 z-20 flex items-center gap-4 rounded-2xl border bg-background/90 p-4 pr-6">
      {card && <PlayerCard card={card} catalog={catalog} className="w-24 shrink-0" />}
      <div>
        <p className="display-type text-4xl">GOL!</p>
        <p className="mt-1 text-lg font-bold">{card?.name ?? 'Gol contra'}</p>
        <p className="text-sm text-muted-foreground">{event.minute}'{assist && `, assistência de ${assist}`}</p>
        <p className="mt-2 text-sm font-semibold tabular-nums">{teams[0]} {score[0]} x {score[1]} {teams[1]}</p>
      </div>
    </div>
  )
}

const Form = ({ player }: { player: MatchPlayer }) => (player.form > 0.45 ? <ArrowUp size={14} aria-label="Inspirado hoje" className="text-green-400" /> : player.form < -0.45 ? <ArrowDown size={14} aria-label="Num dia ruim" className="text-destructive" /> : <span className="w-3.5" />)

export function Substitutions({ match, onClose, onDone }: { match: MatchState; onClose: () => void; onDone: (event: MatchEvent) => void }) {
  const [out, setOut] = useState<string | null>(null)
  const team = match.teams[0]
  const confirm = (inId: string): void => {
    if (!out) return
    const result = substitute(match, 0, out, inId)
    if (typeof result !== 'string') onDone(result)
  }
  return (
    <Dialog label="Substituições" onClose={onClose}>
      <div className="flex max-h-[85vh] w-[44rem] flex-col rounded-2xl border bg-card p-6">
        <h2 className="text-xl font-bold">Substituição <span className="text-sm font-normal text-muted-foreground">aos {minuteOf(match)}', restam {team.subsLeft}</span></h2>
        <div className="mt-4 grid min-h-0 grid-cols-2 gap-6 overflow-y-auto">
          <div>
            <h3 className="mb-2 text-sm text-muted-foreground">1. Quem sai</h3>
            {team.players.filter((p) => !p.sentOff).map((p) => (
              <button key={p.id} type="button" aria-pressed={out === p.id} onClick={() => setOut(p.id)} className={cn('flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm hover:bg-muted', out === p.id && 'bg-foreground text-background hover:bg-foreground')}>
                <span className="w-9 font-bold">{p.natural}</span><span className="flex-1 truncate">{p.name}{p.injured && ' (lesionado)'}</span><Form player={p} /><span className="w-10 text-right tabular-nums">{Math.round(p.energy)}%</span>
              </button>
            ))}
          </div>
          <div>
            <h3 className="mb-2 text-sm text-muted-foreground">2. Quem entra</h3>
            {team.bench.map((p) => (
              <button key={p.id} type="button" disabled={!out} onClick={() => confirm(p.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm enabled:hover:bg-muted disabled:opacity-50">
                <span className="w-9 font-bold">{p.natural}</span><span className="flex-1 truncate">{p.name}</span><Form player={p} /><span className="font-bold tabular-nums">{p.ovr}</span>
              </button>
            ))}
          </div>
        </div>
        <Button variant="ghost" className="mt-4 self-end" onClick={onClose}>Voltar ao jogo</Button>
      </div>
    </Dialog>
  )
}
