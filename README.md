# Pocket Records

> Seu disco, na palma da mão.

Um toca-discos de cartões: você encosta um cartão RFID no leitor e o álbum (ou playlist) do Spotify
associado a ele começa a tocar. Sem tela, sem celular, sem procurar nada.

Projeto pessoal, feito em TypeScript, pensado para rodar num Raspberry Pi dentro de uma caixinha.
Foi inspirado no guia [RFID Player](https://somaisumdisco.affwork.dev/guias/rfid-player), do Só Mais Um Disco.

> **Status:** em desenvolvimento. O software já faz o fluxo completo (login, renovação de token,
> tocar álbum/playlist e mapear cartões). A leitura direta do leitor RFID no Raspberry Pi, o serviço
> automático e a caixa física ainda estão em andamento. Veja o [roadmap](#roadmap).

## Como funciona

```mermaid
flowchart LR
    A["Cartão RFID"] --> B["Leitor USB<br/>(age como teclado)"]
    B -->|"digita o ID"| C["Pocket Records<br/>Node + TypeScript"]
    C -->|"ID → álbum"| D[("cartoes.json")]
    C -->|"Web API"| E["Spotify"]
    E -->|"Spotify Connect"| F["Raspotify<br/>no Raspberry Pi"]
    F --> G["Caixa de som"]
```

1. Cada cartão tem um ID fixo, gravado de fábrica. Você não escreve nada nele.
2. O leitor USB funciona como um teclado: ao aproximar o cartão, ele "digita" o ID e aperta Enter.
3. O programa procura esse ID no `cartoes.json` e descobre qual álbum ou playlist tocar.
4. Ele pede ao Spotify, pela Web API, para tocar aquilo no dispositivo do Raspberry Pi, que aparece
   como um alto-falante Spotify Connect graças ao [Raspotify](https://github.com/dtcooper/raspotify).

O Spotify faz o streaming, então é preciso internet.

## O que você precisa

**Software**

- Node.js 18 ou mais novo (usa o `fetch` nativo)
- Conta Spotify **Premium**
- Um app criado no [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), com:
  - só a opção **Web API** marcada
  - a Redirect URI `http://127.0.0.1:8888/callback` (use `127.0.0.1`, não `localhost`)

**Hardware** (para a versão física)

- Raspberry Pi 4 (qualquer modelo com USB e Wi-Fi serve), fonte USB-C 5V/3A e cartão microSD
- Leitor RFID USB de 13,56 MHz que funcione como teclado (HID, "plug and play")
- Cartões RFID MIFARE de 13,56 MHz
- Caixa de som (entrada P2 ou USB)

## Começando

```bash
git clone https://github.com/Trujass/pocket-records.git
cd pocket-records
npm install
cp config.example.json config.json
```

Abra o `config.json` e troque `COLE_SEU_CLIENT_ID_AQUI` pelo Client ID do seu app no Spotify.

### 1. Login (uma vez só)

```bash
npm run auth
```

O terminal mostra um link. Abra no navegador, autorize o app e pronto: os tokens ficam salvos em
`tokens.json`. Dali em diante o programa renova o acesso sozinho, então você não precisa logar de novo
(a não ser que revogue o acesso na sua conta do Spotify).

### 2. Testar a reprodução

Abra o Spotify em algum aparelho e dê play em qualquer coisa uma vez, para ele aparecer como
dispositivo ativo. Depois:

```bash
npm run play -- spotify:album:4LH4d3cOWNNsVw41Gqt2kv
```

Para pegar o link de um álbum: no Spotify, vá em `...` → Compartilhar → Copiar link, e troque
`https://open.spotify.com/album/` por `spotify:album:`. Para playlists, use `spotify:playlist:`.

Por padrão, álbuns tocam em ordem e playlists tocam embaralhadas. Dá para forçar:

```bash
npm run play -- spotify:album:ID --shuffle
npm run play -- spotify:playlist:ID --no-shuffle
```

### 3. Mapear os cartões e rodar

```bash
cp cartoes.example.json cartoes.json
npm start
```

O `cartoes.json` liga o ID de cada cartão a um álbum ou playlist:

```json
{
  "1111111111": "spotify:album:4LH4d3cOWNNsVw41Gqt2kv",
  "2222222222": "spotify:playlist:37i9dQZF1DXcBWIGoYBM5M"
}
```

Com o leitor plugado, aproxime um cartão, veja o número que ele digita (um editor de texto serve para
isso) e use esse número como chave. Sem leitor, dá para simular: o programa lê o que você digitar no
teclado, então escreva um ID e aperte Enter.

> Leitores baratos costumam mostrar o ID em decimal (algo como `0009435728`) em vez de hexadecimal.
> Use exatamente o que o seu leitor digitar.

## Estrutura

```
pocket-records/
├── src/
│   ├── auth.ts           # login OAuth com PKCE (rode uma vez)
│   ├── pkce.ts           # code_verifier e code_challenge
│   ├── tokenStore.ts     # guarda os tokens e renova sozinho
│   ├── spotifyClient.ts  # chamadas à Web API: dispositivos, shuffle, play
│   ├── play.ts           # teste manual: toca um álbum ou playlist
│   └── index.ts          # programa principal: ouve IDs e toca o álbum
├── config.example.json   # modelo do config.json
├── cartoes.example.json  # modelo do mapa cartão → álbum
└── package.json
```

## Rodando no Raspberry Pi

Em andamento. O caminho até agora:

1. Grave o **Raspberry Pi OS Lite (64 bits)** no microSD com o Raspberry Pi Imager, já configurando
   Wi-Fi e SSH.
2. Instale as dependências: `sudo apt install -y nodejs npm git`
3. Instale o Raspotify e dê um nome ao aparelho:

   ```bash
   curl -sL https://dtcooper.github.io/raspotify/install.sh | sh
   sudo nano /etc/raspotify/conf   # LIBRESPOT_NAME="Pocket Records"
   sudo systemctl restart raspotify
   ```

   Depois, selecione "Pocket Records" uma vez no app do Spotify, para ele passar a aparecer na API.

4. Clone o repositório, rode `npm install` e copie do seu PC os arquivos que não vão para o Git:
   `config.json`, `tokens.json` e `cartoes.json`.
5. Rode `npm start` **no console do próprio Pi**.

> Por SSH o leitor não funciona: ele é um teclado ligado ao Pi, então os números vão para a tela
> local, não para a sua sessão remota. A leitura direta do dispositivo (que dispensa tela e SSH) está
> no roadmap.

## Arquivos que ficam só na sua máquina

Estes arquivos estão no `.gitignore` e **não devem ser enviados ao Git**:

| Arquivo        | Por quê                                |
| -------------- | -------------------------------------- |
| `config.json`  | tem o seu Client ID                    |
| `tokens.json`  | dá acesso à sua conta do Spotify       |
| `cartoes.json` | é o seu mapa pessoal de cartão → álbum |

Se um token vazar, revogue o acesso em [spotify.com/account/apps](https://www.spotify.com/account/apps/)
e rode `npm run auth` de novo.

## Roadmap

- [x] Login com OAuth PKCE
- [x] Renovação automática do token
- [x] Tocar álbum e playlist, com shuffle automático para playlists
- [x] Mapa de cartões em JSON e simulação pelo teclado
- [ ] Ler o leitor direto do dispositivo (`/dev/input`), sem depender de tela
- [ ] Iniciar sozinho com o Pi (serviço do systemd)
- [ ] Tratamento melhor de erros, como falta de internet e nenhum dispositivo ativo
- [ ] Modo de cadastro: aproximar o cartão e colar o link do álbum
- [ ] Caixa impressa em 3D
- [ ] Botão físico para desligar
- [ ] Pausar ao retirar o cartão (exige um leitor diferente, como RC522 ou PN532)

## Limitações

- Só funciona com Spotify, e precisa de Premium e de internet.
- O dispositivo de destino precisa já estar conhecido pelo Spotify (por exemplo, o Raspotify conectado
  uma vez pelo app).
- O leitor USB usado só avisa quando um cartão é aproximado, não quando é retirado.

## Créditos e avisos

- Inspirado no guia [RFID Player](https://somaisumdisco.affwork.dev/guias/rfid-player) do Só Mais Um
  Disco. O código deste repositório foi escrito do zero.
- Usa o [Raspotify](https://github.com/dtcooper/raspotify), um projeto de terceiros.
- Projeto independente, sem relação com o Spotify. "Spotify" é marca registrada dos seus donos.

## Licença

MIT. Veja o arquivo `LICENSE`.
