import { useReducer } from 'react'
import { Crosshair, Footprints, Hand, Minus, Plus, Send, Spline, Target, type LucideIcon } from 'lucide-react'
import { aimPenalty, setInstruction, shout } from '../../game/match/engine'
import { INSTRUCTIONS, type Instruction, type MatchState, type Shout } from '../../game/match/types'
import { Button } from '@/components/motion/button/base'
import { INSTRUCTION_ICON } from '@/lib/icons'
import { cn } from '@/lib/utils'

const TEXT: Record<Instruction, { label: string; less: string; more: string }> = {
  mentalidade: { label: 'Postura', less: 'Recuar', more: 'Atacar' },
  toque: { label: 'Toque de bola', less: 'Tocar menos', more: 'Tocar mais' },
  pressao: { label: 'Marcação', less: 'Esperar', more: 'Pressionar' },
  chute: { label: 'Chute', less: 'Chutar menos', more: 'Chutar mais' },
  cruzamento: { label: 'Cruzamento', less: 'Cruzar menos', more: 'Cruzar mais' },
  largura: { label: 'Lado do campo', less: 'Pelo meio', more: 'Pelas pontas' },
  entrada: { label: 'Entrada', less: 'Marcar leve', more: 'Chegar duro' },
}
const SHOUT: Record<Shout, { label: string; Icon: LucideIcon }> = {
  toca: { label: 'Toca!', Icon: Send }, chuta: { label: 'Chuta!', Icon: Target }, cruza: { label: 'Cruza!', Icon: Spline },
  dribla: { label: 'Dribla!', Icon: Footprints }, segura: { label: 'Segura!', Icon: Hand },
}

/** Instruções que ficam valendo, de -2 a 2. */
export function Tactics({ match }: { match: MatchState }) {
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const plan = match.teams[0].plan
  const change = (key: Instruction, level: number): void => { setInstruction(match, 0, key, level); redraw() }
  return (
    <div className="grid grid-cols-7 gap-2" role="group" aria-label="Instruções do técnico">
      {INSTRUCTIONS.map((key) => {
        const { label, less, more } = TEXT[key]
        const level = plan[key]
        const Icon = INSTRUCTION_ICON[key]
        return (
          <div key={key} className="min-w-0 rounded-xl border bg-card px-2 py-1.5">
            <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground"><Icon size={13} className="shrink-0" /> {label}</p>
            <div className="mt-1 flex items-center gap-1.5">
              <button type="button" aria-label={less} title={less} disabled={level === -2} onClick={() => change(key, level - 1)} className="grid size-6 shrink-0 place-items-center rounded-full border hover:bg-muted disabled:opacity-30"><Minus size={13} /></button>
              <span className="flex flex-1 gap-0.5" aria-hidden>
                {[-2, -1, 0, 1, 2].map((n) => <i key={n} className={cn('h-1.5 flex-1 rounded-full bg-muted', n === 0 && 'bg-muted-foreground/40', (level > 0 ? n > 0 && n <= level : n < 0 && n >= level) && 'bg-foreground')} />)}
              </span>
              <button type="button" aria-label={more} title={more} disabled={level === 2} onClick={() => change(key, level + 1)} className="grid size-6 shrink-0 place-items-center rounded-full border hover:bg-muted disabled:opacity-30"><Plus size={13} /></button>
            </div>
            <p data-testid={`plano-${key}`} className="mt-1 truncate text-center text-[11px] font-semibold">{level === 0 ? 'Normal' : level < 0 ? less : more}{Math.abs(level) === 2 && ' ao máximo'}</p>
          </div>
        )
      })}
    </div>
  )
}

/** Gritos: valem para a próxima decisão de quem estiver com a bola. */
export function Shouts({ match, disabled }: { match: MatchState; disabled: boolean }) {
  return (Object.keys(SHOUT) as Shout[]).map((kind) => {
    const { label, Icon } = SHOUT[kind]
    return <Button key={kind} size="sm" variant="secondary" disabled={disabled} onClick={() => shout(match, 0, kind)}><Icon size={14} /> {label}</Button>
  })
}

/** Bola parada a favor: a pessoa decide a cobrança; sem escolha, o batedor decide sozinho. */
export function SetPiece({ match, kind, onChoose }: { match: MatchState; kind: 'penalty' | 'falta'; onChoose: () => void }) {
  const options = kind === 'penalty'
    ? ([[-1, 'Esquerda'], [0, 'Meio'], [1, 'Direita']] as const).map(([corner, label]) => ({ label, run: () => aimPenalty(match, 0, corner) }))
    : (['chuta', 'cruza', 'toca'] as const).map((order) => ({ label: { chuta: 'Direto no gol', cruza: 'Cruzar', toca: 'Tocar curto' }[order], run: () => shout(match, 0, order) }))
  return (
    <div role="group" aria-label={kind === 'penalty' ? 'Canto do pênalti' : 'Cobrança de falta'} className="absolute inset-x-0 bottom-4 z-30 mx-auto flex w-fit items-center gap-2 rounded-full border bg-background/90 p-2 pl-4">
      <span className="flex items-center gap-2 text-sm font-bold"><Crosshair size={16} /> {kind === 'penalty' ? 'Onde bater?' : 'Como cobrar?'}</span>
      {options.map(({ label, run }) => <Button key={label} size="sm" onClick={() => { run(); onChoose() }}>{label}</Button>)}
    </div>
  )
}
