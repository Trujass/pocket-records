# Pocket Records — teste de autenticação e play manual

Projeto mínimo para validar a Fase 2: login via PKCE e um comando de "tocar álbum"
disparado pela Web API do Spotify, sem nenhum hardware envolvido ainda.

## Pré-requisitos

- Node.js 18 ou mais recente (precisa do `fetch` global).
- Conta Spotify Premium.
- App já criado no [Spotify Developer Dashboard](https://developer.spotify.com/dashboard),
  com a Redirect URI `http://127.0.0.1:8888/callback` cadastrada e só "Web API" marcado.

## Configuração

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Copie o arquivo de config e cole o seu Client ID:

   ```bash
   cp config.example.json config.json
   ```

   Edite `config.json` e troque `COLE_SEU_CLIENT_ID_AQUI` pelo Client ID do seu app.

## Passo 1 — login

```bash
npm run auth
```

O terminal imprime um link. Abra no navegador, faça login e autorize o app.
O navegador vai tentar carregar `http://127.0.0.1:8888/callback` — isso é esperado,
é o próprio script rodando localmente que responde a essa página.

Se der tudo certo, aparece "Pronto! Tokens salvos em tokens.json." no terminal.

## Passo 2 — testar o play

Antes de rodar, abra o Spotify em algum aparelho (celular, PC, o que tiver) e
dê play em qualquer coisa uma vez — isso faz esse aparelho aparecer como
"dispositivo ativo" para a API.

Pegue o URI de um álbum: no Spotify, vá no álbum → "..." → Compartilhar →
Copiar link do Spotify. Troque a parte `https://open.spotify.com/album/` por
`spotify:album:`. Por exemplo:

```
https://open.spotify.com/album/4LH4d3cOWNNsVw41Gqt2kv
```

vira

```
spotify:album:4LH4d3cOWNNsVw41Gqt2kv
```

Rode:

```bash
npm run play -- spotify:album:4LH4d3cOWNNsVw41Gqt2kv
```

Se o álbum começar a tocar no aparelho, a Fase 2 está validada.

## Passo 3 — simular o leitor (ainda sem hardware)

Copie o modelo de cartões:

```bash
cp cartoes.example.json cartoes.json
```

Edite `cartoes.json` e troque os IDs de exemplo pelos álbuns que quiser (o formato
de pegar o URI é o mesmo do passo 2). As chaves são só texto por enquanto —
quando o leitor USB chegar, elas vão virar os IDs reais dos cartões físicos.

Rode:

```bash
npm start
```

O programa fica esperando algo ser digitado. Digite um dos IDs que você colocou
em `cartoes.json` e aperte Enter — o álbum correspondente deve começar a tocar.
Isso já é o programa inteiro, ponta a ponta, exatamente como vai rodar no Pi:
quando o leitor USB estiver plugado, ele vai "digitar" o ID nesse mesmo lugar,
sem precisar mudar uma linha de código.

## Arquivos gerados (não versionar)

- `config.json` — tem o seu Client ID.
- `tokens.json` — tem tokens de acesso à sua conta.
- `cartoes.json` — seu mapa pessoal de cartão → álbum.

Nenhum dos três deve ser comitado.

## Próximos passos

- `src/pkce.ts`: geração do `code_verifier`/`code_challenge` do PKCE.
- `src/auth.ts`: fluxo de login completo.
- `src/spotifyClient.ts`: as chamadas à Web API (dispositivos, shuffle, play).
- `src/play.ts`: teste manual de reprodução, um álbum por vez.
- `src/index.ts`: o programa principal — ouve entradas e toca o cartão lido.

Quando o leitor RFID chegar, `src/index.ts` não muda nada: ele já lê de
`process.stdin`, que é exatamente onde o leitor USB "digita" o ID do cartão.
