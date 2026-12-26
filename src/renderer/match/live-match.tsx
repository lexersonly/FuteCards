import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { CircleDot, Coins, FastForward, LogOut, MonitorPlay, Pause, Play, Repeat2, SkipForward, Trophy } from 'lucide-react'
import { FORMATIONS } from '../../game/collection/formations'
import { applyMatchResult, forfeitMatch, matchReward } from '../../game/economy/rewards'
import { advanceDay } from '../../game/market/world'
import type { GameState } from '../../shared/save-schema'
import { changeFormation, skipPause } from '../../game/match/engine'
import type { EventType, MatchEvent, MatchState } from '../../game/match/types'
import { Dialog } from '@/components/dialog'
import { Button } from '@/components/motion/button/base'
import { EVENT_ICON } from '@/lib/icons'
import { useGame } from '@/lib/game-context'
import { cn } from '@/lib/utils'
import { SetPiece, Shouts, Tactics } from './controls'
import { Director, MODES, SPEEDS, type Mode, type Speed } from './director'
import type { Frame } from './frame'
import { kitColors } from './kits'
import { GoalCard, Stats, Substitutions } from './panels'
import { Stage } from './stage'

const HEADLINE: Partial<Record<EventType, string>> = { 'var-confirmed': 'VAR confirma', 'var-annulled': 'Anulado', penalty: 'Pênalti', red: 'Expulso', save: 'Defesa!', post: 'Na trave!' }
/** Lances comuns aparecem no campo; os demais também ficam na lista. */
const ROUTINE = new Set<EventType>(['pass', 'dribble', 'interception', 'tackle', 'shot', 'throw', 'goalkick', 'freekick', 'block', 'cross'])

interface Hud { minute: number; half: 1 | 2; score: [number, number]; replay: boolean; review: Frame['review']; restart: string | null; celebrating: boolean }
const hudOf = (f: Frame, replay: boolean): Hud => ({ minute: f.minute, half: f.half, score: f.score, replay, review: f.review, restart: f.restart, celebrating: f.goalAge >= 0 })
const sameHud = (a: Hud, b: Hud): boolean => a.minute === b.minute && a.half === b.half && a.score[0] === b.score[0] && a.score[1] === b.score[1] && a.replay === b.replay && !a.review === !b.review && a.restart === b.restart && a.celebrating === b.celebrating

export function LiveMatch({ match, initialMode, onExit }: { match: MatchState; initialMode: Mode; onExit: () => void }) {
  const { update, catalog } = useGame()
  // O mercado só anda se o resultado contou, senão a mesma partida viraria duas rodadas.
  const endRound = useCallback((result: (s: GameState) => GameState): void => update((s) => {
    const next = result(s)
    return next === s ? s : advanceDay(next, catalog)
  }), [update, catalog])
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [feed, setFeed] = useState<MatchEvent[]>([])
  const [caption, setCaption] = useState<MatchEvent | null>(null)
  const [headline, setHeadline] = useState<{ text: string; id: number } | null>(null)
  const [goal, setGoal] = useState<{ event: MatchEvent; assist: string | null } | null>(null)
  const [hud, setHud] = useState<Hud>({ minute: 0, half: 1, score: [0, 0], replay: false, review: null, restart: null, celebrating: false })
  const [mode, setMode] = useState<Mode>(initialMode)
  const [speed, setSpeed] = useState<Speed>(1)
  const [paused, setPaused] = useState(false)
  const [halftime, setHalftime] = useState(false)
  const [subs, setSubs] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [over, setOver] = useState(false)
  const stopped = paused || subs || leaving || over
  const headlineId = useRef(0)

  const receive = useCallback((event: MatchEvent): void => {
    setCaption(event)
    if (!ROUTINE.has(event.type)) setFeed((list) => [event, ...list])
    const text = HEADLINE[event.type]
    if (text) setHeadline({ text, id: ++headlineId.current })
    if (event.type === 'goal') {
      const helper = event.target ? match.teams[event.side].players.find((p) => p.id === event.target)?.name ?? null : null
      setGoal({ event, assist: helper })
    }
    if (event.type === 'kickoff' || event.type === 'var-annulled' || event.type === 'var-check') setGoal(null)
    if (event.type === 'halftime') { setPaused(true); setHalftime(true) }
    if (event.type === 'fulltime') {
      endRound((s) => applyMatchResult(s, match.id, match.teams[0].score, match.teams[1].score))
      setOver(true)
    }
  }, [match, endRound])
  const [director] = useState(() => new Director(match))

  useEffect(() => {
    director.configure(mode, speed, stopped)
  }, [director, mode, speed, stopped])
  useEffect(() => { director.listen(receive) }, [director, receive])
  useEffect(() => {
    if (!headline) return
    const timer = setTimeout(() => setHeadline(null), 1300)
    return () => clearTimeout(timer)
  }, [headline])

  const last = useRef(hud)
  const onFrame = useCallback((frame: Frame, replay: boolean) => {
    // O replay mostra o passado: placar e relógio continuam no presente.
    const now = replay ? { ...last.current, replay, review: null, restart: null } : hudOf(frame, false)
    if (sameHud(last.current, now)) return
    last.current = now
    setHud(now)
    if (!now.celebrating && !now.replay) setGoal(null)
  }, [])

  const [home, away] = match.teams
  const kits = useMemo(() => kitColors(match.teams[0].colors, match.teams[1].colors), [match])
  const mine = match.restart?.side === 0 && !hud.replay
  const setPiece = mine && hud.restart === 'penalty' ? 'penalty' : mine && hud.restart === 'falta' ? 'falta' : null
  const skippable = hud.replay || hud.celebrating || !!hud.review
  const resume = (): void => { setPaused((p) => !p); setHalftime(false) }

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-6 border-b px-6 py-3">
        <p className="truncate text-right text-lg font-bold">{home.name}</p>
        <div className="text-center">
          <p data-testid="score" key={hud.score.join()} className="score-pop display-type text-3xl tabular-nums">{hud.score[0]} x {hud.score[1]}</p>
          <p data-testid="minute" className="text-xs text-muted-foreground tabular-nums">{over ? 'Encerrado' : halftime ? 'Intervalo' : `${hud.minute}' do ${hud.half}º tempo`}</p>
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <p className="mr-auto truncate text-lg font-bold">{away.name}</p>
          <select aria-label="Como assistir" value={mode} disabled={over} onChange={(e) => setMode(e.target.value as Mode)} className="h-8 rounded-full border bg-card px-3 text-sm">
            {(Object.keys(MODES) as Mode[]).map((m) => <option key={m} value={m}>{MODES[m]}</option>)}
          </select>
          <Button variant="secondary" size="icon" aria-label={paused ? 'Continuar' : 'Pausar'} onClick={resume}>{paused ? <Play size={15} /> : <Pause size={15} />}</Button>
          <Button variant="secondary" size="sm" aria-label={`Velocidade ${speed}x`} onClick={() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length]!)}><FastForward size={14} /> {speed}x</Button>
          <Button variant="ghost" size="sm" onClick={() => setLeaving(true)}><LogOut size={14} /> Sair</Button>
        </div>
      </header>

      <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_17rem]">
        <div className="flex min-h-0 flex-col p-3 pb-0">
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border">
            <Stage director={director} kits={kits} onFrame={onFrame} />
            {goal && !hud.replay && <GoalCard event={goal.event} assist={goal.assist} score={hud.score} teams={[home.short, away.short]} />}
            {hud.replay && <p className="absolute right-5 top-5 z-20 flex items-center gap-2 rounded-full border bg-background/90 px-4 py-2 text-sm font-bold"><i className="size-2 animate-pulse rounded-full bg-red-500" /> Replay</p>}
            {hud.review && (
              <div role="status" className="absolute inset-x-0 top-5 z-20 mx-auto flex w-fit items-center gap-3 rounded-2xl border bg-background/90 px-5 py-3">
                <MonitorPlay size={22} />
                <span><b className="block">VAR em revisão</b><span className="text-sm text-muted-foreground">{hud.review.incident === 'goal' ? 'Linha azul: defesa. Linha colorida: atacante no instante do passe.' : 'Conferindo o contato dentro da área.'}</span></span>
              </div>
            )}
            {headline && !hud.replay && <p key={headline.id} className="headline display-type pointer-events-none absolute inset-0 z-20 grid place-items-center text-6xl text-white [text-shadow:0_0_40px_#000]">{headline.text}</p>}
            {halftime && <div className="absolute inset-0 z-30 grid place-items-center bg-black/70"><div className="text-center"><p className="display-type text-5xl">Intervalo</p><p className="mt-2 text-muted-foreground">Ajuste o time e volte quando quiser.</p><Button className="mt-5" onClick={resume}><Play size={15} /> Voltar para o 2º tempo</Button></div></div>}
            {setPiece && <SetPiece key={setPiece} match={match} kind={setPiece} onChoose={() => skipPause(match)} />}
            {skippable && <Button size="sm" variant="secondary" className="absolute bottom-4 right-4 z-30" onClick={() => director.skip()}><SkipForward size={14} /> Pular</Button>}
          </div>
          <p aria-live="polite" className="h-8 truncate pt-2 text-center text-sm">{caption?.text}</p>
        </div>
        <aside className="flex min-h-0 flex-col border-l">
          <Stats match={match} />
          <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4 pt-0 text-sm">
            {feed.map((e, i) => {
              const Icon = EVENT_ICON[e.type] ?? CircleDot
              return (
                <li key={feed.length - i} className={cn('flex gap-2 text-muted-foreground', (e.type === 'goal' || HEADLINE[e.type]) && 'font-semibold text-foreground')}><span className="w-7 shrink-0 tabular-nums">{e.minute}'</span><Icon size={16} className={cn('mt-0.5 shrink-0', e.type === 'yellow' && 'fill-yellow-400 text-yellow-400', e.type === 'red' && 'fill-red-500 text-red-500')} />{e.text}</li>
              )
            })}
          </ol>
        </aside>
      </div>

      <footer className="space-y-2 border-t px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Gritar:</span>
          <Shouts match={match} disabled={over} />
          <label className="ml-auto text-sm text-muted-foreground">Formação{' '}
            <select value={home.formation} disabled={over} onChange={(e) => { changeFormation(match, 0, e.target.value); redraw() }} className="ml-1 h-8 rounded-full border bg-card px-3 text-foreground">
              {Object.keys(FORMATIONS).map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
          <Button size="sm" variant="secondary" disabled={over || home.subsLeft === 0} onClick={() => setSubs(true)}><Repeat2 size={14} /> Substituir ({home.subsLeft})</Button>
        </div>
        <Tactics match={match} />
      </footer>

      {subs && <Substitutions match={match} onClose={() => setSubs(false)} onDone={(event) => { setFeed((list) => [event, ...list]); setSubs(false) }} />}
      {leaving && (
        <Dialog label="Sair da partida" onClose={() => setLeaving(false)}>
          <div className="w-96 rounded-2xl border bg-card p-6">
            <h2 className="text-xl font-bold">Sair da partida?</h2>
            <p className="mt-2 text-sm text-muted-foreground">Conta como derrota por 3 a 0 e não paga moedas.</p>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => { endRound((s) => forfeitMatch(s, match.id)); onExit() }}>Sair e perder</Button>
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
