# Pocket Records

> Seu disco, na palma da mão.

Um toca-discos de cartões: você encosta um cartão RFID no leitor e o álbum (ou playlist) do Spotify
ligado a ele começa a tocar. Sem tela, sem celular, sem procurar nada.

Projeto pessoal em TypeScript, feito para rodar num Raspberry Pi. Inspirado no guia
[RFID Player](https://somaisumdisco.affwork.dev/guias/rfid-player), do Só Mais Um Disco.

> **Status:** a versão 1.0 funciona no Raspberry Pi, com início automático. A caixa física ainda está
> em andamento.

## Como funciona

```mermaid
flowchart LR
    A["Cartão RFID"] --> B["Leitor USB"]
    B -->|"ID do cartão"| C["Pocket Records"]
    C -->|"ID → álbum"| D[("cartoes.json")]
    C -->|"Web API"| E["Spotify"]
    E -->|"Spotify Connect"| F["Soloist<br/>(no Raspberry Pi)"]
    F --> G["Caixa de som"]
```

Cada cartão tem um ID fixo de fábrica, e você não grava nada nele. O programa lê o ID direto do
dispositivo do leitor (`/dev/input`), procura no `cartoes.json` e pede ao Spotify, pela Web API, para
tocar no Raspberry Pi, que aparece como um alto-falante Spotify Connect graças ao Spotify Soloist,
o cliente oficial do Spotify sem tela.

## O que você precisa

- Conta Spotify **Premium**, um app no [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
  (só **Web API**, Redirect URI `http://127.0.0.1:8888/callback`) e uma chave de API do Soloist
- Node.js 18 ou mais novo
- Raspberry Pi 4, fonte USB-C, microSD e uma caixa de som
- Leitor RFID USB de 13,56 MHz que funcione como teclado, e cartões MIFARE 13,56 MHz

## Começando

```bash
git clone https://github.com/Trujass/pocket-records.git
cd pocket-records
npm install
cp config.example.json config.json   # coloque seu Client ID
npm run auth                          # login no Spotify, uma vez só
```

Para testar a reprodução, com o Spotify aberto em algum aparelho:
`npm run play -- spotify:album:4LH4d3cOWNNsVw41Gqt2kv`

## Cartões

Cadastre cada cartão com `npm run cadastrar`: encoste o cartão no leitor e cole o link do álbum ou da
playlist. Álbuns tocam em ordem, e playlists tocam embaralhadas, a partir de uma faixa sorteada.

Alguns cartões podem ser de controle: em vez de um álbum, eles acionam uma ação.

| Valor no `cartoes.json` | O que faz                             |
| ----------------------- | ------------------------------------- |
| `acao:pausar`           | Pausa, e retoma se já estiver pausado |
| `acao:pular`            | Próxima faixa                         |
| `acao:voltar`           | Faixa anterior                        |

O `cartoes.json` pode ser editado à mão e é relido a cada cartão, sem reiniciar nada:

```json
{
  "1111111111": "spotify:album:4LH4d3cOWNNsVw41Gqt2kv",
  "2222222222": "acao:pausar"
}
```

Sem leitor, dá para simular digitando o ID do cartão: `npm start -- --stdin`.

## No Raspberry Pi

1. Instale o Raspberry Pi OS (64 bits), o Node.js e o Git. O usuário precisa estar no grupo `input`
   (`sudo usermod -aG input $USER`).
2. Baixe o Soloist para arm64, extraia e copie o binário para `/usr/local/bin/soloist`.
3. Clone o projeto, rode `npm install` e copie do seu PC `config.json` e `tokens.json`.
4. Guarde a chave do Soloist num arquivo privado:

   ```bash
   read -rsp "Chave do Soloist: " K; echo
   printf 'SOLOIST_API_KEY=%s\n' "$K" > ~/.soloist.env; unset K
   chmod 600 ~/.soloist.env
   ```

5. Ative os serviços, que iniciam sozinhos quando o Pi liga:

   ```bash
   mkdir -p ~/.config/systemd/user
   cp deploy/*.service ~/.config/systemd/user/
   sudo loginctl enable-linger $USER
   systemctl --user daemon-reload
   systemctl --user enable --now soloist pocket-records
   ```

6. Se o log do Soloist mostrar `waiting for login`, abra o Spotify em outro aparelho e escolha
   "Pocket Records" uma vez.

Para ver o que está acontecendo:
`systemctl --user status pocket-records -n 40 --no-pager -l`. Depois de atualizar o código, reinicie com
`systemctl --user restart pocket-records`. A saída de áudio se escolhe com `wpctl status` e
`wpctl set-default ID`.

## Arquivos só da sua máquina

Estão no `.gitignore` e **não devem ir para o Git**: `config.json` (seu Client ID), `tokens.json`
(acesso à sua conta) e `cartoes.json` (seus cartões). A chave do Soloist fica fora do projeto, em
`~/.soloist.env`. Se algo vazar, revogue o acesso em
[spotify.com/account/apps](https://www.spotify.com/account/apps/) e rode `npm run auth` de novo.

## Roadmap

- [x] Login com PKCE, tokens renovados sozinhos
- [x] Álbuns em ordem e playlists embaralhadas
- [x] Leitura direta do leitor, sem tela
- [x] Início automático com o Pi
- [x] Cadastro de cartões e cartões de controle
- [ ] Caixa impressa em 3D e botão para desligar
- [ ] Pausar ao retirar o cartão (exige outro leitor, como RC522 ou PN532)

## Limitações

- Só Spotify, com Premium e internet.
- O Soloist expira 90 dias depois da versão baixada: é preciso baixar a nova e substituir o binário.
- O leitor só avisa quando o cartão chega, não quando sai.

## Créditos

Inspirado no guia [RFID Player](https://somaisumdisco.affwork.dev/guias/rfid-player). O código deste
repositório foi escrito do zero. Projeto independente, sem relação com o Spotify; "Spotify" é marca
registrada dos seus donos.

## Licença

MIT. Veja o arquivo `LICENSE`.
