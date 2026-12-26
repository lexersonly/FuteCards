# Fluxo de branches

| Branch | Recebe de | Papel |
| --- | --- | --- |
| `development` (padrão) | branches temporárias: `feat/`, `fix/`, `refactor/`, `perf/`, `chore/`... | desenvolvimento diário |
| `tests` | `development` | validação integrada |
| `release` | `tests` | preparação da versão |
| `main` | `release`, com autorização do dono | versão oficial |

Promoções usam merge commit para preservar o histórico. Uma correção sempre recomeça em `development`.

Os checks obrigatórios são `verify` (lint, tipos, testes, build e uma partida completa no Windows) e `origin` (branch, repositório de origem e padrão dos commits).

Limite conhecido: o script do `origin` vem de `development`, mas um PR ainda pode editar o arquivo do workflow. Revise com atenção qualquer mudança em `.github/`.

A proteção está em [ruleset.json](ruleset.json). Para recriar:

```powershell
gh api -X POST repos/lexersonly/FuteCards/rulesets --input docs/ruleset.json
```

Com um segundo revisor, mude `required_approving_review_count` para 1 em `tests` e `release`.
