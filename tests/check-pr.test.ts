import { describe, expect, it } from 'vitest'
import { checkCommit, checkOrigin } from '../scripts/check-pr'

const repo = 'lexersonly/FuteCards'
const pr = (head: string, base: string, headRepo = repo) => checkOrigin({ head, base, baseRepo: repo, headRepo })

describe('origem dos pull requests', () => {
  it.each([['feat/elenco', 'development'], ['chore/setup', 'development'], ['development', 'tests'], ['tests', 'release'], ['release', 'main']])('aceita %s para %s', (head, base) => {
    expect(pr(head, base)).toBeNull()
  })
  it.each([['development', 'release'], ['development', 'main'], ['tests', 'main'], ['feat/x', 'tests'], ['feat/x', 'main'], ['release', 'tests'], ['main', 'development'], ['qualquer', 'development'], ['feat/x', 'outra']])('recusa %s para %s', (head, base) => {
    expect(pr(head, base)).not.toBeNull()
  })
  it('recusa forks que imitam o nome de uma branch permanente', () => {
    expect(pr('tests', 'release', 'alguem/FuteCards')).not.toBeNull()
    expect(pr('development', 'tests', '')).not.toBeNull()
    expect(pr('feat/ajuda', 'development', 'alguem/FuteCards')).toBeNull()
  })
})

describe('mensagens de commit', () => {
  it.each(['feat(match): implement dynamic match simulation', 'fix: resolve corrupted save files', "Merge branch 'development' into x"])('aceita "%s"', (s) => expect(checkCommit(s)).toBeNull())
  it.each(['update', 'fix bugs', 'feat: update', 'Feat: something new', 'chore(ui) missing colon'])('recusa "%s"', (s) => expect(checkCommit(s)).not.toBeNull())
})
