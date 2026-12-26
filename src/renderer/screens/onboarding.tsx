import { useState } from 'react'
import type { Catalog, Club } from '../../shared/types'
import type { GameState } from '../../shared/save-schema'
import { createGame, type StartMode } from '../../game/career/new-game'
import { Button } from '@/components/motion/button/base'
import { packUrl } from '@/lib/game-context'
import { cn } from '@/lib/utils'

const CUSTOM: Club = { id: 'custom', name: '', short: '', colors: ['#fafafa', '#0a0a0a'], strength: 60 }

export function Onboarding({ catalog, mismatch, onStart }: { catalog: Catalog; mismatch: boolean; onStart: (state: GameState) => void }) {
  const [club, setClub] = useState<Club | null>(null)
  const [name, setName] = useState('')
  const [mode, setMode] = useState<StartMode>('base')
  const custom = club?.id === 'custom'
  const finalName = custom ? name.trim() : club?.name ?? ''

  const start = (): void => {
    if (!club || !finalName) return
    const short = custom ? finalName.replace(/\s/g, '').slice(0, 3).toUpperCase() : club.short
    onStart(createGame(catalog, { name: finalName, short, colors: club.colors, custom }, custom ? 'zero' : mode, crypto.getRandomValues(new Int32Array(1))[0]!))
  }

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col gap-6 overflow-y-auto px-8 py-10">
      <header>
        <h1 className="display-type text-4xl">Escolha seu clube</h1>
        <p className="mt-2 text-muted-foreground">Você é o técnico. Dá pra assumir um clube pronto ou criar o seu.</p>
        {mismatch && <p role="alert" className="mt-4 rounded-xl border p-4 text-sm">Seu save usa cartas que não estão neste pacote de imagens. Ele continua guardado; começar um jogo novo vai substituí-lo e manter uma cópia como backup.</p>}
      </header>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3">
        {[...catalog.clubs, CUSTOM].map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={club?.id === c.id}
            onClick={() => setClub(c)}
            className={cn('flex h-36 flex-col items-center justify-center gap-3 rounded-2xl border bg-card p-3 text-sm font-semibold transition-colors hover:border-foreground/50', club?.id === c.id && 'border-foreground bg-muted')}
          >
            {catalog.shields[c.name]
              ? <img src={packUrl(catalog.shields[c.name]!)} alt="" className="h-16 w-16 object-contain" />
              : <span className="grid size-14 place-items-center rounded-full border-4 text-sm font-extrabold" style={{ background: c.colors[0], borderColor: c.colors[1] === '#0a0a0a' ? '#525252' : c.colors[1], color: '#000' }}>{c.short || '+'}</span>}
            {c.name || 'Criar meu time'}
          </button>
        ))}
      </div>
      <footer className="sticky bottom-0 mt-auto flex flex-wrap items-end gap-6 border-t bg-background py-5">
        {custom && (
          <label className="text-sm">Nome do time
            <input value={name} maxLength={40} autoFocus onChange={(e) => setName(e.target.value)} className="mt-1 block h-10 w-64 rounded-lg border bg-card px-3 text-base" />
          </label>
        )}
        {club && !custom && (
          <fieldset className="flex gap-2">
            <legend className="mb-1 text-sm">Como quer começar?</legend>
            {([['base', 'Elenco atual do clube'], ['zero', 'Do zero, com mais moedas']] as const).map(([id, label]) => (
              <label key={id} className={cn('flex h-10 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm has-[:focus-visible]:outline-2', mode === id && 'border-foreground bg-muted')}>
                <input type="radio" name="mode" checked={mode === id} onChange={() => setMode(id)} className="accent-white" /> {label}
              </label>
            ))}
          </fieldset>
        )}
        <Button size="lg" className="ml-auto" disabled={!club || !finalName} onClick={start}>Começar</Button>
      </footer>
    </div>
  )
}
