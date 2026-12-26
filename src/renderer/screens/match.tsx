import { useState } from 'react'
import type { Club } from '../../shared/types'
import { matchReward } from '../../game/economy/rewards'
import { createMatch } from '../../game/match/engine'
import { rivalTeam, teamFromCards } from '../../game/match/from-cards'
import type { MatchState } from '../../game/match/types'
import { packUrl, useGame } from '@/lib/game-context'
import { cn } from '@/lib/utils'
import { MODES, type Mode } from '../match/director'
import { LiveMatch } from '../match/live-match'

export function MatchScreen({ onPlaying }: { onPlaying: (playing: boolean) => void }) {
  const { catalog, cardById, state } = useGame()
  const [match, setMatch] = useState<MatchState | null>(null)
  const [mode, setMode] = useState<Mode>('completa')
  const start = (club: Club): void => {
    const cards = (ids: string[]) => ids.map((id) => cardById.get(id)).filter((c) => c !== undefined)
    const home = teamFromCards(state.club, state.squad.formation, cards(state.squad.starters), cards(state.squad.bench))
    setMatch(createMatch(crypto.randomUUID(), home, rivalTeam(catalog, club), crypto.getRandomValues(new Int32Array(1))[0]!))
    onPlaying(true)
  }
  if (match) return <LiveMatch key={match.id} match={match} initialMode={mode} onExit={() => { setMatch(null); onPlaying(false) }} />
  return (
    <div className="p-8">
      <h1 className="display-type text-3xl">Amistoso</h1>
      <p className="mt-1 text-muted-foreground">Escolha o adversário. Vitória paga {matchReward(1, 0) - 60} moedas, mais 60 por gol.</p>
      <fieldset className="mt-5 flex flex-wrap items-center gap-2">
        <legend className="sr-only">Como assistir</legend>
        {(Object.keys(MODES) as Mode[]).map((m) => (
          <label key={m} className={cn('cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold has-focus-visible:ring-2', mode === m ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}>
            <input type="radio" name="modo" className="sr-only" checked={mode === m} onChange={() => setMode(m)} />{MODES[m]}
          </label>
        ))}
      </fieldset>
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
