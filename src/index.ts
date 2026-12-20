import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";
import {
  getDevices,
  getContextType,
  playWithShuffle,
} from "./spotifyClient.js";
import { getValidAccessToken } from "./tokenStore.js";
import { startReader } from "./reader.js";

// Nome do aparelho no Spotify (o mesmo dado ao Soloist em --device-name).
const NOME_DO_APARELHO = process.env.POCKET_DEVICE_NAME ?? "Pocket Records";

// Alguns leitores repetem o ID enquanto o cartão fica encostado. Dentro
// desse tempo, o mesmo cartão é ignorado para não reiniciar o álbum.
const INTERVALO_DO_MESMO_CARTAO_MS = 5000;

const CAMINHO_DOS_CARTOES = new URL("../cartoes.json", import.meta.url);

/** Lê o cartoes.json a cada cartão, então dá para editar sem reiniciar. */
function carregarCartoes(): Record<string, string> {
  try {
    return JSON.parse(readFileSync(CAMINHO_DOS_CARTOES, "utf-8"));
  } catch (erro) {
    console.error(
      "Não consegui ler o cartoes.json:",
      erro instanceof Error ? erro.message : erro,
    );
    return {};
  }
}

let ultimoCartao = { id: "", quando: 0 };
let fila: Promise<void> = Promise.resolve();

/** Recebe cada cartão lido e garante que eles sejam tratados um de cada vez. */
function aoLerCartao(id: string): void {
  const agora = Date.now();
  const mesmoCartaoAindaNoLeitor =
    id === ultimoCartao.id &&
    agora - ultimoCartao.quando < INTERVALO_DO_MESMO_CARTAO_MS;

  ultimoCartao = { id, quando: agora };
  if (mesmoCartaoAindaNoLeitor) return;

  fila = fila.then(() => tocarCartao(id));
}

async function tocarCartao(id: string): Promise<void> {
  const contexto = carregarCartoes()[id];

  if (!contexto) {
    console.log(
      `Cartão ${id} não está no cartoes.json. Para cadastrar, adicione: "${id}": "spotify:album:..."`,
    );
    return;
  }

  try {
    const accessToken = await getValidAccessToken();
    const aparelhos = await getDevices(accessToken);
    const aparelho = aparelhos.find(
      (d) => d.name.toLowerCase() === NOME_DO_APARELHO.toLowerCase(),
    );

    if (!aparelho) {
      const vistos = aparelhos.map((d) => d.name).join(", ") || "nenhum";
      console.error(
        `Aparelho "${NOME_DO_APARELHO}" não encontrado (o Soloist está rodando?). Aparelhos vistos: ${vistos}`,
      );
      return;
    }

    console.log(`Cartão ${id} → ${contexto}`);
    const embaralhar = getContextType(contexto) === "playlist";
    await playWithShuffle(accessToken, aparelho.id, contexto, embaralhar);
  } catch (erro) {
    console.error(
      "Erro ao tocar:",
      erro instanceof Error ? erro.message : erro,
    );
  }
}

function main(): void {
  const modoTeclado =
    process.argv.includes("--stdin") || process.platform !== "linux";

  if (modoTeclado) {
    console.log("Modo teclado: digite o ID do cartão e aperte Enter.");
    createInterface({ input: process.stdin }).on("line", (linha) => {
      const id = linha.trim();
      if (id) aoLerCartao(id);
    });
  } else {
    startReader(aoLerCartao);
  }

  console.log(`Pocket Records pronto. Vai tocar em: "${NOME_DO_APARELHO}"`);
}

main();
