import { describe, expect, it } from 'vitest'
import { canonicalClub } from '../src/game/collection/clubs'

describe('nome dos clubes', () => {
  it.each([['Vasco', 'Vasco da Gama'], ['Atlético-MG', 'Atlético Mineiro'], ['athletico-pr', 'Athletico Paranaense'], ['Bragantino', 'Red Bull Bragantino'], ['Vasco da Gama', 'Vasco da Gama'], ['Santos', 'Santos']])('%s vira %s', (from, to) => {
    expect(canonicalClub(from)).toBe(to)
  })
})
