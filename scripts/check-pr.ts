/** Valida a origem do PR e o padrão dos commits. Usado na CI e coberto por testes. */
const PROMOTIONS: Record<string, string> = { tests: 'development', release: 'tests', main: 'release' }
const PERMANENT = ['development', 'tests', 'release', 'main']
const TEMPORARY = /^(feat|fix|refactor|perf|style|docs|test|build|ci|chore|revert)\/[a-z0-9][a-z0-9._-]*$/
const COMMIT = /^(feat|fix|refactor|perf|style|docs|test|build|ci|chore|revert)(\([a-z0-9-]+\))?!?: \S.{4,}$/
const GENERIC = /: (update|changes|fix bugs|final version|wip)\.?$/i

export interface PullRequest {
  base: string
  head: string
  baseRepo: string
  headRepo: string
}

export function checkOrigin({ base, head, baseRepo, headRepo }: PullRequest): string | null {
  if (base === 'development') {
    if (PERMANENT.includes(head) && headRepo === baseRepo) return `${head} não pode voltar para development; use uma branch temporária`
    return TEMPORARY.test(head) ? null : `Branch "${head}" fora do padrão, use por exemplo feat/match-engine`
  }
  const expected = PROMOTIONS[base]
  if (!expected) return `Destino "${base}" não faz parte do fluxo`
  if (headRepo !== baseRepo) return `${base} só aceita branches deste repositório, não de ${headRepo || 'um fork removido'}`
  return head === expected ? null : `${base} só recebe de ${expected}, não de ${head}`
}

export function checkCommit(subject: string): string | null {
  if (/^Merge /.test(subject)) return null
  if (!COMMIT.test(subject) || GENERIC.test(subject)) return `Commit fora do padrão Conventional Commits: "${subject}"`
  return null
}

if (import.meta.main) {
  const env = (name: string): string => process.env[name] ?? ''
  const problems = [
    checkOrigin({ base: env('BASE_REF'), head: env('HEAD_REF'), baseRepo: env('BASE_REPO'), headRepo: env('HEAD_REPO') }),
    // Promoções repetem commits já validados na entrada em development.
    ...(env('BASE_REF') === 'development' ? env('COMMIT_SUBJECTS').split('\n').filter(Boolean).map(checkCommit) : []),
  ].filter((p) => p !== null)
  for (const problem of problems) console.error(`::error::${problem.replace(/[\r\n%]/g, ' ')}`)
  if (problems.length) process.exit(1)
  console.log('Origem e commits válidos.')
}
