import { createInterface } from "node:readline/promises";
import { startReader } from "./reader.js";
import {
  carregarCartoes,
  salvarCartoes,
  interpretarEntrada,
  lerAcao,
} from "./cartoes.js";
import { getContextName, getContextType } from "./spotifyClient.js";
import { getValidAccessToken } from "./tokenStore.js";

/**
 * Cadastro de cartões: você encosta o cartão, cola o link do álbum (ou
 * digita pausar, pular ou voltar) e o cartoes.json é atualizado.
 *
 * Uso:  npm run cadastrar
 *       npm run cadastrar -- --stdin   (digita o ID do cartão em vez de encostar)
 *
 * O programa principal relê o cartoes.json a cada cartão, então não precisa
 * reiniciar nada depois de cadastrar.
 */

const modoTeclado =
  process.argv.includes("--stdin") || process.platform !== "linux";

// O mesmo cartão repetido nesse tempo é tratado como uma leitura só.
const INTERVALO_DO_MESMO_CARTAO_MS = 3000;

const rl = createInterface({ input: process.stdin, output: process.stdout });

/**
 * Encerra o programa. Não dá para usar process.exit() aqui: o leitor fica
 * numa leitura bloqueante do arquivo em /dev/input, e o Node espera essa
 * leitura terminar antes de fechar, ou seja, trava para sempre. Mandar o
 * sinal de interrupção para si mesmo encerra na hora, como um Ctrl+C normal.
 */
function sair(): void {
  rl.removeAllListeners("close");
  rl.close(); // devolve o terminal ao modo normal
  console.log("\nSaindo.");
  process.kill(process.pid, "SIGINT");
}

// Com o terminal em modo interativo, o Ctrl+C chega aqui e não como sinal.
rl.on("SIGINT", sair);

// Ctrl+D (ou fim da entrada) também encerra, em vez de ficar parado.
rl.on("close", sair);

// ---- Leitura do cartão -----------------------------------------------------

let aguardando: ((id: string) => void) | null = null;
let ultimoCartao = { id: "", quando: 0 };

function aoLerCartao(id: string): void {
  const agora = Date.now();
  const repetido =
    id === ultimoCartao.id &&
    agora - ultimoCartao.quando < INTERVALO_DO_MESMO_CARTAO_MS;
  ultimoCartao = { id, quando: agora };

  // Só aceita cartão quando estamos esperando um. Leituras durante as
  // perguntas (o cartão ainda encostado, por exemplo) são ignoradas.
  if (repetido || !aguardando) return;
  const entregar = aguardando;
  aguardando = null;
  entregar(id);
}

function esperarCartao(): Promise<string> {
  if (modoTeclado) return rl.question("ID do cartão: ").then((t) => t.trim());
  return new Promise((resolve) => {
    aguardando = resolve;
  });
}

// ---- Perguntas -------------------------------------------------------------

/** Pergunta até receber algo que dá para cadastrar. Enter vazio cancela. */
async function pedirValor(): Promise<string | null> {
  while (true) {
    const texto = (
      await rl.question(
        "Cole o link do álbum ou da playlist (ou digite pausar, pular, voltar). Enter cancela: ",
      )
    ).trim();

    if (!texto) return null;

    const valor = interpretarEntrada(texto);
    if (valor) return valor;

    console.log(
      "Não reconheci. Use o link de compartilhar do Spotify (álbum, playlist ou artista) " +
        "ou uma destas palavras: pausar, pular, voltar.",
    );
  }
}

/** Texto para o usuário conferir antes de salvar. */
async function descrever(valor: string): Promise<string> {
  const acao = lerAcao(valor);
  if (acao) {
    const detalhe =
      acao === "pausar"
        ? "pausa e retoma"
        : acao === "pular"
          ? "próxima faixa"
          : "faixa anterior";
    return `Cartão de controle: ${acao} (${detalhe})`;
  }

  const tipo = {
    album: "álbum",
    playlist: "playlist",
    artist: "artista",
    unknown: "?",
  }[getContextType(valor)];
  const extra = tipo === "playlist" ? ", toca embaralhada" : "";

  try {
    const nome = await getContextName(await getValidAccessToken(), valor);
    if (nome) return `${tipo}: ${nome}${extra}`;
  } catch {
    // sem token ou sem internet: segue sem o nome
  }
  return `${tipo}: ${valor}${extra} (não consegui ler o nome, mas o link parece válido)`;
}

// ---- Programa --------------------------------------------------------------

async function main(): Promise<void> {
  // Se o cartoes.json estiver com erro de sintaxe, para aqui, antes de
  // qualquer chance de sobrescrevê-lo.
  try {
    carregarCartoes();
  } catch (erro) {
    console.error(
      "O cartoes.json existe, mas não consegui ler (erro de sintaxe?). " +
        "Conserte o arquivo antes de cadastrar, para eu não sobrescrevê-lo.\n" +
        (erro instanceof Error ? erro.message : erro),
    );
    process.exit(1);
  }

  if (!modoTeclado) startReader(aoLerCartao);

  while (true) {
    console.log("\nEncoste o cartão no leitor (Ctrl+C para sair)...");
    const id = await esperarCartao();
    if (!id) continue;

    console.log(`Cartão lido: ${id}`);
    const atual = carregarCartoes()[id];
    if (atual) console.log(`Esse cartão já está cadastrado como: ${atual}`);

    const valor = await pedirValor();
    if (!valor) {
      console.log("Cancelado.");
      continue;
    }

    console.log(`→ ${await descrever(valor)}`);
    const resposta = (await rl.question("Salvar? [S/n] ")).trim().toLowerCase();
    if (resposta === "n" || resposta === "nao" || resposta === "não") {
      console.log("Cancelado.");
      continue;
    }

    // Lê de novo logo antes de salvar, para não perder nada que mudou.
    const cartoes = carregarCartoes();
    cartoes[id] = valor;
    salvarCartoes(cartoes);
    console.log("Salvo! O programa já usa esse cartão, não precisa reiniciar.");
  }
}

main().catch((erro) => {
  console.error("Erro:", erro instanceof Error ? erro.message : erro);
  sair();
});
