import { createInterface } from "node:readline";
import {
  getDevices,
  getContextType,
  getPlayerState,
  pause,
  playWithShuffle,
  resume,
  skipToNext,
  skipToPrevious,
  type Device,
} from "./spotifyClient.js";
import { getValidAccessToken } from "./tokenStore.js";
import { startReader } from "./reader.js";
import { carregarCartoes, lerAcao, type Acao } from "./cartoes.js";

// Nome do aparelho no Spotify (o mesmo dado ao Soloist em --device-name).
const NOME_DO_APARELHO = process.env.POCKET_DEVICE_NAME ?? "Pocket Records";

// Alguns leitores repetem o ID enquanto o cartão fica encostado. Dentro
// desse tempo, o mesmo cartão é ignorado para não reiniciar o álbum.
const INTERVALO_DO_MESMO_CARTAO_MS = 5000;

// Cartões de controle usam um intervalo menor, para dar para pular duas
// faixas seguidas encostando o cartão de novo.
const INTERVALO_DAS_ACOES_MS = 1500;

/** Lê o cartoes.json a cada cartão, então dá para editar sem reiniciar. */
function valorDoCartao(id: string): string | undefined {
  try {
    return carregarCartoes()[id];
  } catch (erro) {
    console.error(
      "Não consegui ler o cartoes.json:",
      erro instanceof Error ? erro.message : erro,
    );
    return undefined;
  }
}

let ultimoCartao = { id: "", quando: 0 };
let fila: Promise<void> = Promise.resolve();

/** Recebe cada cartão lido e garante que eles sejam tratados um de cada vez. */
function aoLerCartao(id: string): void {
  const agora = Date.now();
  const valor = valorDoCartao(id);
  const intervalo =
    valor && lerAcao(valor)
      ? INTERVALO_DAS_ACOES_MS
      : INTERVALO_DO_MESMO_CARTAO_MS;

  const mesmoCartaoAindaNoLeitor =
    id === ultimoCartao.id && agora - ultimoCartao.quando < intervalo;

  ultimoCartao = { id, quando: agora };
  if (mesmoCartaoAindaNoLeitor) return;

  fila = fila.then(() => tratarCartao(id, valor));
}

/** Procura o Pocket Records na lista de aparelhos do Spotify. */
async function encontrarAparelho(accessToken: string): Promise<Device | null> {
  const aparelhos = await getDevices(accessToken);
  const aparelho = aparelhos.find(
    (d) => d.name.toLowerCase() === NOME_DO_APARELHO.toLowerCase(),
  );

  if (!aparelho) {
    const vistos = aparelhos.map((d) => d.name).join(", ") || "nenhum";
    console.error(
      `Aparelho "${NOME_DO_APARELHO}" não encontrado (o Soloist está rodando?). Aparelhos vistos: ${vistos}`,
    );
  }
  return aparelho ?? null;
}

async function tratarCartao(
  id: string,
  valor: string | undefined,
): Promise<void> {
  if (!valor) {
    console.log(
      `Cartão ${id} ainda não está cadastrado. Para cadastrar, rode: npm run cadastrar`,
    );
    return;
  }

  try {
    const accessToken = await getValidAccessToken();
    const aparelho = await encontrarAparelho(accessToken);
    if (!aparelho) return;

    const acao = lerAcao(valor);
    if (acao) {
      console.log(`Cartão ${id} → ${acao}`);
      await executarAcao(acao, accessToken, aparelho);
      return;
    }

    console.log(`Cartão ${id} → ${valor}`);
    const embaralhar = getContextType(valor) === "playlist";
    await playWithShuffle(accessToken, aparelho.id, valor, embaralhar);
  } catch (erro) {
    console.error(
      "Erro ao tratar o cartão:",
      erro instanceof Error ? erro.message : erro,
    );
  }
}

/** Faz o que um cartão de controle pede. */
async function executarAcao(
  acao: Acao,
  accessToken: string,
  aparelho: Device,
): Promise<void> {
  switch (acao) {
    case "pular":
      await skipToNext(accessToken, aparelho.id);
      console.log("Pulando para a próxima faixa.");
      return;

    case "voltar":
      await skipToPrevious(accessToken, aparelho.id);
      console.log("Voltando uma faixa.");
      return;

    case "pausar": {
      // O mesmo cartão pausa e retoma: olhamos o estado para decidir.
      const estado = await getPlayerState(accessToken);

      // Se a música está tocando em outro aparelho (o celular, por exemplo),
      // não mexe: retomar aqui puxaria a música para o Pocket Records.
      if (estado?.aparelhoId && estado.aparelhoId !== aparelho.id) {
        console.log(`Nada tocando no "${NOME_DO_APARELHO}" agora.`);
        return;
      }

      if (estado?.tocando) {
        await pause(accessToken, aparelho.id);
        console.log("Pausado.");
        return;
      }

      try {
        await resume(accessToken, aparelho.id);
        console.log("Retomando.");
      } catch {
        console.log("Não há nada para retomar. Encoste um álbum primeiro.");
      }
      return;
    }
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
