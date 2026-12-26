import { describe, expect, it } from 'vitest'
import { createDemoCatalog } from '../src/game/collection/demo'
import { createGame, withWorld } from '../src/game/career/new-game'
import { rivalTeam } from '../src/game/match/from-cards'
import { buyerFor, makeOffer, MIN_SQUAD, payClause, quoteFor, sell } from '../src/game/market/market'
import { advanceDay, applyWorld, createWorld, isCurrent } from '../src/game/market/world'
import { gameStateSchema, type GameState } from '../src/shared/save-schema'

const original = createDemoCatalog()
const club = { ...original.clubs[0]!, custom: false }
const start = createGame(original, club, 'base', 7)
const rich: GameState = { ...start, coins: 1e6 }
const view = (s: GameState) => applyWorld(original, s.world.clubs)
const target = (s: GameState) => view(s).cards.filter((c) => isCurrent(c) && !s.owned[c.id]).sort((a, b) => b.ovr - a.ovr)[3]!

describe('mundo do save', () => {
  it('mantém quase todo o elenco original e muda um craque de lugar', () => {
    const world = createWorld(original, 7, club.name)
    for (const c of original.clubs) {
      const squad = original.cards.filter((k) => isCurrent(k) && k.club === c.name)
      const kept = squad.filter((k) => world.clubs[k.id] === c.name).length
      expect(kept).toBe(squad.length - 1)
      expect(Object.values(world.clubs).filter((n) => n === c.name)).toHaveLength(squad.length)
    }
    expect(createWorld(original, 7, club.name)).toEqual(world)
    expect(createWorld(original, 8, club.name).clubs).not.toEqual(world.clubs)
  })
  it('nenhum jogador aparece em dois times', () => {
    const seen = new Set(Object.keys(start.owned))
    for (const c of original.clubs.filter((k) => k.name !== club.name)) {
      const team = rivalTeam(view(start), c)
      for (const p of [...team.starters, ...team.bench]) {
        expect(seen.has(p.id), p.id).toBe(false)
        seen.add(p.id)
      }
    }
  })
  it('completa com a base o rival que ficou sem jogadores', () => {
    const empty = { ...original, cards: original.cards.filter((c) => c.club !== original.clubs[1]!.name) }
    const team = rivalTeam(empty, original.clubs[1]!)
    expect(team.starters).toHaveLength(11)
    expect(team.starters[0]!.natural).toBe('GOL')
  })
  it('a rodada reabre conversas, não toca no elenco do usuário e mantém o save válido', () => {
    let s = start
    for (let i = 0; i < 40; i++) s = advanceDay(s, view(s))
    expect(s.world.day).toBe(41)
    expect(s.owned).toEqual(start.owned)
    for (const id of Object.keys(s.owned)) expect(s.world.clubs[id]).toBe(club.name)
    expect(s.world.news.length).toBeLessThanOrEqual(30)
    gameStateSchema.parse(s)
  })
  it('save antigo ganha um mundo sem perder ninguém', () => {
    const { world: _w, ...old } = start
    void _w
    const loaded = withWorld(gameStateSchema.parse(old), original, 3)
    expect(loaded.owned).toEqual(start.owned)
    expect(Object.keys(start.owned).every((id) => loaded.world.clubs[id] === club.name)).toBe(true)
    expect(withWorld(loaded, original, 9)).toBe(loaded)
  })
})

describe('mercado', () => {
  it('fecha pela pedida, cobra uma vez e traz o jogador', () => {
    const card = target(rich)
    const { ask } = quoteFor(rich, view(rich), card)
    const r = makeOffer(rich, view(rich), card, ask)
    if (!r.ok) throw new Error(r.reason)
    expect(r.reply).toBe('aceita')
    expect(r.state.coins).toBe(rich.coins - ask)
    expect(r.state.owned[card.id]).toBe(1)
    expect(r.state.world.clubs[card.id]).toBe(club.name)
    expect(makeOffer(r.state, view(r.state), card, ask)).toEqual({ ok: false, reason: 'nao-esta-a-venda' })
    gameStateSchema.parse(r.state)
  })
  it('oferta maior que a pedida não cobra a mais', () => {
    const card = target(rich)
    const { ask } = quoteFor(rich, view(rich), card)
    const r = makeOffer(rich, view(rich), card, ask * 3)
    expect(r.ok && r.state.coins).toBe(rich.coins - ask)
  })
  it('proposta baixa gera contraproposta menor, e insistir encerra até a próxima rodada', () => {
    const card = target(rich)
    let s = rich
    const replies: string[] = []
    const { ask } = quoteFor(s, view(s), card)
    for (let i = 0; i < 3; i++) {
      const r = makeOffer(s, view(s), card, Math.round(ask * 0.7))
      if (!r.ok) throw new Error(r.reason)
      replies.push(r.reply)
      s = r.state
    }
    expect(replies).toEqual(['contraproposta', 'contraproposta', 'encerrada'])
    expect(quoteFor(s, view(s), card).ask).toBeLessThan(ask)
    expect(s.coins).toBe(rich.coins)
    expect(makeOffer(s, view(s), card, ask)).toEqual({ ok: false, reason: 'conversa-encerrada' })
    const tomorrow = advanceDay(s, view(s))
    expect(quoteFor(tomorrow, view(tomorrow), card).closed).toBe(false)
  })
  it('recusa sem saldo, lendas e valores inválidos', () => {
    const card = target(start)
    expect(makeOffer({ ...start, coins: 10 }, view(start), card, 11).ok).toBe(false)
    expect(makeOffer(rich, view(rich), card, -5).ok).toBe(false)
    expect(makeOffer(rich, view(rich), card, 10.5).ok).toBe(false)
    expect(payClause({ ...start, coins: 10 }, view(start), card).ok).toBe(false)
    expect(makeOffer(rich, view(rich), original.cards.find((c) => !isCurrent(c))!, 1e5)).toEqual({ ok: false, reason: 'nao-esta-a-venda' })
  })
  it('vender paga, refaz o time e respeita o elenco mínimo', () => {
    let s = start
    const starter = view(s).cards.find((c) => c.id === s.squad.starters[5])!
    const price = buyerFor(s, view(s), starter)!.price
    const r = sell(s, view(s), starter)
    if (!r.ok) throw new Error(r.reason)
    expect(r.state.coins).toBe(s.coins + price)
    expect(r.state.squad.starters).toHaveLength(11)
    expect([...r.state.squad.starters, ...r.state.squad.bench]).not.toContain(starter.id)
    gameStateSchema.parse(r.state)
    s = r.state
    for (const c of view(s).cards.filter((k) => s.owned[k.id])) {
      const next = sell(s, view(s), c)
      if (next.ok) s = next.state
    }
    expect(Object.keys(s.owned)).toHaveLength(MIN_SQUAD)
    expect(view(s).cards.some((c) => s.owned[c.id] && c.pos === 'GOL')).toBe(true)
  })
  it('comprar e vender em seguida nunca dá lucro', () => {
    for (const card of view(rich).cards.filter((c) => isCurrent(c) && !rich.owned[c.id])) {
      const paid = makeOffer(rich, view(rich), card, quoteFor(rich, view(rich), card).ask)
      if (!paid.ok) continue
      const back = sell(paid.state, view(paid.state), card)
      expect(back.ok && back.state.coins).toBeLessThan(rich.coins)
    }
  })
})
