import { useEffect, useReducer, useRef, useState } from 'react'
import { ArrowLeftRight, ChartPie, CircleDot, Coins, FastForward, Flag, Goal, LogOut, Pause, Play, Repeat2, Target, TriangleAlert, Trophy, type LucideIcon } from 'lucide-react'
import type { Club } from '../../shared/types'
import { FORMATIONS } from '../../game/collection/formations'
import { applyMatchResult, forfeitMatch, matchReward } from '../../game/economy/rewards'
import { changeFormation, createMatch, minuteOf, playerPoint, step, substitute, toggleOrder } from '../../game/match/engine'
import { rivalTeam, teamFromCards } from '../../game/match/from-cards'
import { ORDERS, type MatchEvent, type MatchState, type Order, type Point, type Side } from '../../game/match/types'
import { Button } from '@/components/motion/button/base'
import { Dialog } from '@/components/dialog'
import { EVENT_ICON, ORDER_ICON } from '@/lib/icons'
import { packUrl, useGame } from '@/lib/game-context'
import { cn } from '@/lib/utils'
import { PitchLines } from './squad'

const ORDER_LABEL: Record<Order, string> = { atacar: 'Atacar', defender: 'Defender', pressionar: 'Pressionar', passar: 'Passar mais', chutar: 'Chutar mais', cruzar: 'Cruzar', meio: 'Pelo meio', pontas: 'Pelas pontas' }
const HEADLINE: Partial<Record<MatchEvent['type'], string>> = { goal: 'GOL!', 'var-check': 'VAR', 'var-confirmed': 'VAR confirma', 'var-annulled': 'Anulado', penalty: 'Pênalti', red: 'Expulso' }
/** Lances comuns só movem a bola; os demais ficam registrados na lista. */
const ROUTINE = new Set<MatchEvent['type']>(['pass', 'dribble', 'interception', 'tackle', 'shot'])
const DELAY = { 1: 620, 2: 310, 4: 130 } as const
type Speed = keyof typeof DELAY

export function MatchScreen({ onPlaying }: { onPlaying: (playing: boolean) => void }) {
  const { catalog, cardById, state } = useGame()
  const [match, setMatch] = useState<MatchState | null>(null)
  const start = (club: Club): void => {
    const cards = (ids: string[]) => ids.map((id) => cardById.get(id)).filter((c) => c !== undefined)
    const home = teamFromCards(state.club, state.squad.formation, cards(state.squad.starters), cards(state.squad.bench))
    setMatch(createMatch(crypto.randomUUID(), home, rivalTeam(catalog, club), crypto.getRandomValues(new Int32Array(1))[0]!))
    onPlaying(true)
  }
  if (match) return <LiveMatch key={match.id} match={match} onExit={() => { setMatch(null); onPlaying(false) }} />
  return (
    <div className="p-8">
      <h1 className="display-type text-3xl">Amistoso</h1>
      <p className="mt-1 text-muted-foreground">Escolha o adversário. Vitória paga {matchReward(1, 0) - 40} moedas, mais 40 por gol.</p>
      <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
        {catalog.clubs.filter((c) => c.name !== state.club.name).sort((a, b) => a.strength - b.strength).map((club) => (
          <button key={club.id} type="button" onClick={() => start(club)} className="flex items-center gap-4 rounded-2xl border bg-card p-4 text-left transition-colors hover:border-foreground/60 hover:bg-muted">
            {catalog.shields[club.name]
              ? <img src={packUrl(catalog.shields[club.name]!)} alt="" className="size-12 object-contain" />
              : <span className="size-10 rounded-full border-4" style={{ background: club.colors[0], borderColor: club.colors[1] }} />}
            <span><span className="block font-bold">{club.name}</span><span className="text-sm text-muted-foreground">Força {club.strength}</span></span>
          </button>
        ))}
      </div>
    </div>
  )
}

function LiveMatch({ match, onExit }: { match: MatchState; onExit: () => void }) {
  const { update } = useGame()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const queue = useRef<MatchEvent[]>([])
  const [feed, setFeed] = useState<MatchEvent[]>([])
  const [speed, setSpeed] = useState<Speed>(1)
  const [paused, setPaused] = useState(false)
  const [current, setCurrent] = useState<MatchEvent | null>(null)
  const [ball, setBall] = useState<Point>({ x: 0.5, y: 0.5 })
  const [score, setScore] = useState<[number, number]>([0, 0])
  const [subs, setSubs] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [over, setOver] = useState(false)
  const stopped = paused || subs || leaving || over

  useEffect(() => {
    if (stopped) return
    const pauseAfter = current && HEADLINE[current.type] ? Math.max(DELAY[speed], 900) : DELAY[speed]
    const timer = setTimeout(() => {
      if (!queue.current.length) queue.current = step(match)
      const event = queue.current.shift()
      if (!event) return
      if (event.ball) setBall(event.ball)
      else if (!queue.current.length) setBall({ ...match.ball })
      // O placar só muda quando o lance aparece na tela.
      if (event.type === 'goal' || event.type === 'var-annulled') setScore([match.teams[0].score, match.teams[1].score])
      if (!ROUTINE.has(event.type)) setFeed((list) => [event, ...list])
      if (event.type === 'halftime') setPaused(true)
      if (event.type === 'fulltime') {
        update((s) => applyMatchResult(s, match.id, match.teams[0].score, match.teams[1].score))
        setOver(true)
      }
      setCurrent(event)
    }, pauseAfter)
    return () => clearTimeout(timer)
  }, [current, match, speed, stopped, update])

  const [home, away] = match.teams
  const kits = kitColors(home.colors, away.colors)
  const minute = current?.minute ?? 0
  const headline = current ? HEADLINE[current.type] : undefined

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-6 border-b px-6 py-3">
        <p className="truncate text-right text-lg font-bold">{home.name}</p>
        <div className="text-center">
          <p data-testid="score" className="display-type text-3xl tabular-nums">{score[0]} x {score[1]}</p>
          <p data-testid="minute" className="text-xs text-muted-foreground tabular-nums">{over ? 'Encerrado' : `${minute}' do ${match.half}º tempo`}</p>
        </div>
        <div className="flex items-center gap-2">
          <p className="mr-auto truncate text-lg font-bold">{away.name}</p>
          <Button variant="secondary" size="icon" aria-label={paused ? 'Continuar' : 'Pausar'} onClick={() => setPaused((p) => !p)}>{paused ? <Play size={15} /> : <Pause size={15} />}</Button>
          <Button variant="secondary" size="sm" aria-label={`Velocidade ${speed}x`} onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}><FastForward size={14} /> {speed}x</Button>
          <Button variant="ghost" size="sm" onClick={() => setLeaving(true)}><LogOut size={14} /> Sair</Button>
        </div>
      </header>

      <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_17rem]">
        <div className="flex min-h-0 flex-col p-4">
          <div className="pitch min-h-0 flex-1 border" style={{ '--move': `${Math.round(DELAY[speed] * 0.95)}ms` } as React.CSSProperties}>
            <PitchLines />
            {([0, 1] as const).flatMap((side: Side) => match.teams[side].players.map((p, i) => {
              if (p.sentOff) return null
              const at = playerPoint(match, side, i)
              const active = current?.player === p.id
              return (
                <div key={`${side}-${p.id}`} className={cn('token flex flex-col items-center', active && 'z-10')} style={{ '--x': at.x, '--y': at.y } as React.CSSProperties}>
                  <span className={cn('grid size-6 place-items-center rounded-full border-2 text-[10px] font-extrabold', active && 'ring-4 ring-white/40')} style={{ background: kits[side].fill, borderColor: kits[side].edge, color: kits[side].text }}>{p.ovr}</span>
                  <span className="mt-0.5 max-w-20 truncate text-[10px] leading-none text-white/75">{p.name.split(' ').at(-1)}{p.yellow && <i className="ml-0.5 inline-block h-2 w-1.5 bg-yellow-400" />}{p.injured && <b className="ml-0.5 text-destructive">+</b>}</span>
                </div>
              )
            }))}
            <div className="token z-20 size-3 rounded-full border border-black bg-white shadow-[0_0_10px_#fff]" style={{ '--x': ball.x, '--y': ball.y } as React.CSSProperties} />
            {headline && <p key={feed.length} className="display-type pointer-events-none absolute inset-0 z-30 grid place-items-center text-[11cqw] text-white [text-shadow:0_0_40px_#000]">{headline}</p>}
          </div>
          <p aria-live="polite" className="h-9 truncate pt-3 text-center text-sm">{paused && match.half === 2 && match.clock === 0 ? 'Intervalo. Ajuste o time e continue quando quiser.' : current?.text}</p>
        </div>
        <aside className="flex min-h-0 flex-col border-l">
          <Stats match={match} />
          <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4 text-sm">
            {feed.map((e, i) => {
              const Icon = EVENT_ICON[e.type] ?? CircleDot
              return (
              <li key={feed.length - i} className={cn('flex gap-2 text-muted-foreground', HEADLINE[e.type] && 'font-semibold text-foreground')}><span className="w-7 shrink-0 tabular-nums">{e.minute}'</span><Icon size={16} className={cn('mt-0.5 shrink-0', e.type === 'yellow' && 'fill-yellow-400 text-yellow-400', e.type === 'red' && 'fill-red-500 text-red-500')} />{e.text}</li>
              )
            })}
          </ol>
        </aside>
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t px-4 py-3" aria-label="Ordens do técnico">
        {ORDERS.map((order) => {
          const active = home.orders.includes(order)
          const Icon = ORDER_ICON[order]
          return <Button key={order} size="sm" variant={active ? 'primary' : 'secondary'} aria-pressed={active} disabled={over} onClick={() => { toggleOrder(match, 0, order); redraw() }}><Icon size={15} /> {ORDER_LABEL[order]}</Button>
        })}
        <label className="ml-auto text-sm text-muted-foreground">Formação{' '}
          <select value={home.formation} disabled={over} onChange={(e) => { changeFormation(match, 0, e.target.value); redraw() }} className="ml-1 h-8 rounded-full border bg-card px-3 text-foreground">
            {Object.keys(FORMATIONS).map((f) => <option key={f}>{f}</option>)}
          </select>
        </label>
        <Button size="sm" variant="secondary" disabled={over || home.subsLeft === 0} onClick={() => setSubs(true)}><Repeat2 size={14} /> Substituir ({home.subsLeft})</Button>
      </footer>

      {subs && <Substitutions match={match} onClose={() => setSubs(false)} onDone={(event) => { setFeed((list) => [event, ...list]); setSubs(false) }} />}
      {leaving && (
        <Dialog label="Sair da partida" onClose={() => setLeaving(false)}>
          <div className="w-96 rounded-2xl border bg-card p-6">
            <h2 className="text-xl font-bold">Sair da partida?</h2>
            <p className="mt-2 text-sm text-muted-foreground">Conta como derrota por 3 a 0 e não paga moedas.</p>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => { update((s) => forfeitMatch(s, match.id)); onExit() }}>Sair e perder</Button>
              <Button onClick={() => setLeaving(false)}>Continuar jogando</Button>
            </div>
          </div>
        </Dialog>
      )}
      {over && (
        <Dialog label="Fim de jogo" onClose={onExit}>
          <div className="w-[26rem] rounded-2xl border bg-card p-8 text-center">
            <Trophy size={36} className="mx-auto mb-3" />
            <p className="text-muted-foreground">{home.score > away.score ? 'Vitória' : home.score === away.score ? 'Empate' : 'Derrota'}</p>
            <p className="display-type my-2 text-6xl tabular-nums">{home.score} x {away.score}</p>
            <p>{home.name} e {away.name}</p>
            <p className="mt-6 flex items-center justify-center gap-2 text-lg font-bold"><Coins size={20} /> +{matchReward(home.score, away.score)} moedas</p>
            <Button size="lg" className="mt-6 w-full" onClick={onExit}>Continuar</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

function Stats({ match }: { match: MatchState }) {
  const [a, b] = match.teams
  const total = a.stats.possession + b.stats.possession || 1
  const share = Math.round((a.stats.possession / total) * 100)
  const rows: [string, string | number, string | number, LucideIcon][] = [
    ['Posse', `${share}%`, `${100 - share}%`, ChartPie], ['Finalizações', a.stats.shots, b.stats.shots, Target], ['No gol', a.stats.onTarget, b.stats.onTarget, Goal],
    ['Escanteios', a.stats.corners, b.stats.corners, Flag], ['Impedimentos', a.stats.offsides, b.stats.offsides, ArrowLeftRight], ['Faltas', a.stats.fouls, b.stats.fouls, TriangleAlert],
  ]
  return (
    <table className="m-4 text-sm tabular-nums">
      <tbody>{rows.map(([label, x, y, Icon]) => <tr key={label}><td className="w-10 py-0.5 font-bold">{x}</td><th scope="row" className="text-center font-normal text-muted-foreground"><Icon size={14} className="mr-1.5 inline align-[-2px]" />{label}</th><td className="w-10 text-right font-bold">{y}</td></tr>)}</tbody>
    </table>
  )
}

function Substitutions({ match, onClose, onDone }: { match: MatchState; onClose: () => void; onDone: (event: MatchEvent) => void }) {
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
                <span className="w-9 font-bold">{p.natural}</span><span className="flex-1 truncate">{p.name}{p.injured && ' (lesionado)'}</span><span className="tabular-nums">{Math.round(p.energy)}%</span>
              </button>
            ))}
          </div>
          <div>
            <h3 className="mb-2 text-sm text-muted-foreground">2. Quem entra</h3>
            {team.bench.map((p) => (
              <button key={p.id} type="button" disabled={!out} onClick={() => confirm(p.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm enabled:hover:bg-muted disabled:opacity-50">
                <span className="w-9 font-bold">{p.natural}</span><span className="flex-1 truncate">{p.name}</span><span className="font-bold tabular-nums">{p.ovr}</span>
              </button>
            ))}
          </div>
        </div>
        <Button variant="ghost" className="mt-4 self-end" onClick={onClose}>Voltar ao jogo</Button>
      </div>
    </Dialog>
  )
}

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
const luminance = (hex: string): number => { const [r, g, b] = rgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255 }
const distance = (a: string, b: string): number => { const [x, y] = [rgb(a), rgb(b)]; return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }

/** O visitante troca de uniforme quando as cores se confundem. */
function kitColors(home: [string, string], away: [string, string]) {
  const swap = distance(home[0], away[0]) < 110 && distance(home[0], away[1]) > distance(home[0], away[0])
  const kit = ([fill, edge]: [string, string]) => ({ fill, edge: distance(fill, edge) < 60 ? '#a3a3a3' : edge, text: luminance(fill) > 0.55 ? '#000' : '#fff' })
  return [kit(home), kit(swap ? [away[1], away[0]] : away)] as const
}
