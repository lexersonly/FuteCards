# Pacote local de imagens

Tudo em `local-assets/` fica fora do Git. Coloque os arquivos em `local-assets/originals/`:

| Caminho | Conteúdo |
| --- | --- |
| `roster.json` | `{ "cards": [...], "clubs": [...] }`, no formato de `Card` e `Club` em `src/shared/types.ts` |
| `players/<id da carta>.webp` | jogador recortado, com fundo transparente |
| `actions/<id da carta>.webp` | opcional: jogador em jogo, de corpo inteiro, na frente do retrato |
| `shields/<clube>.png` | nome do clube sem acento e com hífen, como `sao-paulo.png` |
| `covers/*.webp` | fundos de carta, proporção 12:17 |
| `banners/*.webp` | banners do clube, proporção 16:9 |

Depois rode `bun run assets:prepare`. O comando cria cópias em WebP e miniaturas em `local-assets/generated/` e informa quantidades, erros e tamanho. Os originais não mudam.

Exemplo de carta:

```json
{ "id": "caio-moura", "name": "Caio Moura", "club": "Aurora FC", "pos": "MEI", "ovr": 84, "rarity": "especial", "era": "atual",
  "attrs": { "rit": 82, "chu": 80, "pas": 88, "dri": 86, "def": 52, "fis": 70 } }
```

Se faltar uma foto, só aquela carta mostra as iniciais. O instalador inclui o pacote que estiver preparado na máquina, então confira os direitos das imagens antes de distribuir um executável.

## Imagem própria em uma carta

No jogo, abra a carta no Álbum e use **Trocar imagem**. Dá para colar o link da página do jogador no eFHUB
(`https://efhub.com/players/...`) ou escolher um arquivo PNG, JPG ou WebP. O jogo baixa só a imagem daquele link,
quando a pessoa pede, e guarda em `card-images`, na pasta de dados do jogo. Nada disso entra no repositório nem no instalador.
