# FuteCards

Jogo de cartas de futebol para Windows, 100% offline. Monte o elenco, abra pacotes e comande o time da beira do campo enquanto a partida joga sozinha.

> Em desenvolvimento (0.1.0-alpha.1). Já dá para jogar: escolha de clube, elenco e formações, partida com ordens, impedimento, VAR, cartões, pênaltis e substituições, pacotes, álbum com cartas 3D e saves com backup. Campeonatos, mercado, negociação e vida de técnico ainda não existem nesta versão.

## Rodar

Precisa de [Bun](https://bun.sh) 1.4 ou mais novo e Node.js 22.12 ou mais novo.

```powershell
bun install --frozen-lockfile
bun run dev
```

Sem nenhum arquivo extra o jogo abre com um elenco fictício. Imagens reais são opcionais: veja [docs/assets.md](docs/assets.md).

| Comando | O que faz |
| --- | --- |
| `bun run dev` | abre o jogo com recarga automática |
| `bun run lint` / `bun run typecheck` | verificações estáticas |
| `bun run test` | testes das regras, dos saves e do fluxo de PRs |
| `bun run build` | compila para `out/` |
| `bun run test:e2e` | joga uma partida inteira no app compilado |
| `bun run assets:prepare` | prepara o pacote local de imagens |
| `bun run package:win` | gera o instalador em `dist/` |

## Organização

| Pasta | Responsabilidade |
| --- | --- |
| `src/main`, `src/preload` | janela, arquivos e a API mínima exposta à tela |
| `src/renderer` | telas em React |
| `src/game` | regras do jogo, sem React, Electron ou DOM |
| `src/storage` | saves, migração e recuperação |
| `src/shared` | tipos e contratos |

O save fica em `%APPDATA%\futecards\saves`. Cada gravação guarda a anterior como backup, e um save inválido é separado, nunca apagado.

## Contribuir

`feat/...` → `development` → `tests` → `release` → `main`, sempre por pull request e com [Conventional Commits](https://www.conventionalcommits.org) em inglês. Detalhes em [docs/branches.md](docs/branches.md).

## Licença

Código sob [MIT](LICENSE). Os componentes em `src/renderer/components/motion` vêm do [beUI](https://beui.dev) (MIT, veja [THIRD_PARTY.md](THIRD_PARTY.md)). Fotos, escudos e nomes reais não fazem parte deste repositório.
