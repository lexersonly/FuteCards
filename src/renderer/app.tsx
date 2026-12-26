import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRightLeft, Coins, Home, Images, Package, Play, Shield, Users } from 'lucide-react'
import { createDemoCatalog } from '../game/collection/demo'
import { withWorld } from '../game/career/new-game'
import { applyWorld } from '../game/market/world'
import type { Catalog } from '../shared/types'
import type { GameState } from '../shared/save-schema'
import { AnimatedNumber } from './components/motion/animated-number'
import { AnimatedToastStack, useAnimatedToastStack } from './components/motion/animated-toast-stack'
import { GameContext, type GameContextValue, type Screen } from './lib/game-context'
import { cn } from './lib/utils'
import { ClubScreen } from './screens/club'
import { CollectionScreen } from './screens/collection'
import { HomeScreen } from './screens/home'
import { MarketScreen } from './screens/market'
import { MatchScreen } from './screens/match'
import { Onboarding } from './screens/onboarding'
import { PacksScreen } from './screens/packs'
import { SquadScreen } from './screens/squad'

const NAV: { id: Screen; label: string; Icon: typeof Home }[] = [
  { id: 'home', label: 'Início', Icon: Home },
  { id: 'match', label: 'Jogar', Icon: Play },
  { id: 'squad', label: 'Elenco', Icon: Users },
  { id: 'market', label: 'Mercado', Icon: ArrowRightLeft },
  { id: 'packs', label: 'Pacotes', Icon: Package },
  { id: 'collection', label: 'Álbum', Icon: Images },
  { id: 'club', label: 'Clube', Icon: Shield },
]
const SCREENS = { home: HomeScreen, match: MatchScreen, squad: SquadScreen, market: MarketScreen, packs: PacksScreen, collection: CollectionScreen, club: ClubScreen }

/** Cartas do save que não existem no catálogo atual tornariam o elenco injogável. */
const fits = (state: GameState, catalog: Catalog): boolean => {
  const ids = new Set(catalog.cards.map((c) => c.id))
  return state.squad.starters.every((id) => ids.has(id))
}

export function App() {
  /** Como veio do pacote, com cada jogador no clube original. */
  const [original, setCatalog] = useState<Catalog | null>(null)
  const [state, setState] = useState<GameState | null>(null)
  const [screen, setScreen] = useState<Screen>('home')
  const [playing, setPlaying] = useState(false)
  const [mismatch, setMismatch] = useState(false)
  /** Último estado que já está no disco. */
  const saved = useRef<GameState | null>(null)
  const { toasts, showToast, dismissToast } = useAnimatedToastStack()

  const notify = useCallback<GameContextValue['notify']>((title, status = 'success') => { showToast({ title, status }) }, [showToast])

  useEffect(() => {
    let active = true
    void (async () => {
      const [local, custom] = await Promise.all([window.futecards.loadCatalog().catch(() => null), window.futecards.loadCardImages().catch(() => ({}))])
      const loaded: Catalog = { ...(local ?? createDemoCatalog()), custom }
      const save = await window.futecards.loadSave().catch(() => null)
      if (!active) return
      if (save?.state && fits(save.state, loaded)) {
        saved.current = save.state
        setState(withWorld(save.state, loaded, crypto.getRandomValues(new Int32Array(1))[0]!))
      } else if (save?.state) setMismatch(true)
      if (save?.source === 'backup') notify('Seu save estava com problema. Recuperei a última cópia boa.', 'warning')
      else if (save?.quarantined) notify('O save não pôde ser lido e foi guardado à parte.', 'error')
      setCatalog(loaded)
    })()
    return () => { active = false }
  }, [notify])

  useEffect(() => {
    if (!state || state === saved.current) return
    saved.current = state
    window.futecards.writeSave(state).catch(() => notify('Não consegui salvar. Confira o espaço em disco.', 'error'))
  }, [state, notify])

  const update = useCallback<GameContextValue['update']>((change) => setState((current) => (current ? change(current) : current)), [])

  const setCardImages = useCallback<GameContextValue['setCardImages']>((custom) => setCatalog((current) => current && { ...current, custom }), [])

  const clubs = state?.world.clubs
  const catalog = useMemo(() => original && (clubs ? applyWorld(original, clubs) : original), [original, clubs])
  const cardById = useMemo(() => new Map(catalog?.cards.map((c) => [c.id, c])), [catalog])
  const value = useMemo(
    () => (catalog && state ? { catalog, cardById, state, update, notify, setCardImages, goTo: setScreen } : null),
    [catalog, cardById, state, update, notify, setCardImages],
  )

  if (!catalog) return <p className="grid h-full place-items-center text-muted-foreground">Carregando...</p>
  const toaster = <AnimatedToastStack toasts={toasts} onDismiss={dismissToast} fixed position="top-center" labels={{ dismiss: 'Fechar aviso', region: 'Avisos' }} />
  if (!value) return <><Onboarding catalog={catalog} mismatch={mismatch} onStart={setState} />{toaster}</>

  const Current: React.ComponentType<{ onPlaying: (playing: boolean) => void }> = SCREENS[screen]
  return (
    <GameContext.Provider value={value}>
      <div className="flex h-full">
        <nav aria-label="Principal" className="flex w-20 shrink-0 flex-col items-center gap-1 border-r py-4 xl:w-52 xl:items-stretch xl:px-3">
          <p className="display-type mb-6 px-3 text-center text-sm xl:text-left xl:text-xl">FuteCards</p>
          {NAV.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              disabled={playing && id !== 'match'}
              aria-current={screen === id ? 'page' : undefined}
              onClick={() => setScreen(id)}
              className={cn('flex flex-col items-center gap-1 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors disabled:opacity-30 xl:flex-row xl:gap-3 xl:text-sm',
                screen === id ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
            >
              <Icon size={18} /> {label}
            </button>
          ))}
          <div className="mt-auto px-3 text-center xl:text-left">
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground xl:justify-start"><Coins size={14} /> Moedas</p>
            <p data-testid="coins" className="font-bold tabular-nums xl:text-xl"><AnimatedNumber value={value.state.coins} duration={0.6} startOnView={false} format={(n) => Math.round(n).toLocaleString('pt-BR')} /></p>
          </div>
        </nav>
        <main className="min-w-0 flex-1 overflow-y-auto">
          <Current onPlaying={setPlaying} />
        </main>
      </div>
      {toaster}
    </GameContext.Provider>
  )
}
