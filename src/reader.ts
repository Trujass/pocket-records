import { createReadStream, existsSync, readdirSync } from "node:fs";

/**
 * Leitura direta do leitor RFID USB no Linux.
 *
 * O leitor se comporta como um teclado. Para cada teclado, o Linux cria um
 * arquivo em /dev/input/ e escreve nele um registro (struct input_event) a
 * cada tecla apertada ou solta. Aqui a gente abre esse arquivo, junta os
 * dígitos até o Enter e entrega o número do cartão para quem chamou.
 *
 * Vantagem: funciona sem tela, sem terminal em foco e sem sessão de SSH.
 */

// Em sistemas de 64 bits, o registro tem 24 bytes: tempo (16) + tipo (2) +
// código (2) + valor (4). Em 32 bits, o tempo ocupa 8 bytes.
const TAMANHO_DO_TEMPO = process.arch === "arm" ? 8 : 16;
const TAMANHO_DO_EVENTO = TAMANHO_DO_TEMPO + 8;

const EV_KEY = 1;
const TECLA_APERTADA = 1;
const ENTER = 28;
const ENTER_DO_TECLADO_NUMERICO = 96;
const SHIFTS = new Set([42, 54]);

// Códigos das teclas de dígitos: fileira de cima e teclado numérico.
const DIGITOS: Record<number, string> = {
  2: "1",
  3: "2",
  4: "3",
  5: "4",
  6: "5",
  7: "6",
  8: "7",
  9: "8",
  10: "9",
  11: "0",
  79: "1",
  80: "2",
  81: "3",
  75: "4",
  76: "5",
  77: "6",
  71: "7",
  72: "8",
  73: "9",
  82: "0",
};

const PASTA_DOS_DISPOSITIVOS = "/dev/input/by-id";

/**
 * Descobre qual arquivo é o leitor. Prioridade:
 * 1. A variável de ambiente READER_DEVICE, se existir.
 * 2. Um teclado USB cujo nome lembre "reader", "rfid" ou "card".
 */
function descobrirCaminhoDoLeitor(): string {
  const manual = process.env.READER_DEVICE;
  if (manual) return manual;

  if (!existsSync(PASTA_DOS_DISPOSITIVOS)) {
    throw new Error(
      `A pasta ${PASTA_DOS_DISPOSITIVOS} não existe. Isto só funciona no Linux.`,
    );
  }

  const candidatos = readdirSync(PASTA_DOS_DISPOSITIVOS).filter(
    (nome) => nome.endsWith("-event-kbd") && /reader|rfid|card/i.test(nome),
  );

  if (candidatos.length === 1) {
    return `${PASTA_DOS_DISPOSITIVOS}/${candidatos[0]}`;
  }

  const todos = readdirSync(PASTA_DOS_DISPOSITIVOS).filter((n) =>
    n.endsWith("-event-kbd"),
  );
  throw new Error(
    candidatos.length === 0
      ? `Não achei o leitor automaticamente. Teclados encontrados: ${todos.join(", ") || "nenhum"}. ` +
          "Defina READER_DEVICE com o caminho certo."
      : `Achei mais de um leitor possível: ${candidatos.join(", ")}. Defina READER_DEVICE.`,
  );
}

/**
 * Começa a ouvir o leitor. Chama onCard(id) toda vez que um cartão é lido.
 * Se o leitor for desplugado, tenta reabrir sozinho a cada 3 segundos.
 */
export function startReader(onCard: (id: string) => void): void {
  const caminho = descobrirCaminhoDoLeitor();
  console.log(`Lendo o leitor em: ${caminho}`);

  let digitos = "";
  let ultimaTecla = 0;
  let sobra = Buffer.alloc(0);
  const ignoradas = new Set<number>();
  let reabrindo = false;

  function tratarEvento(evento: Buffer): void {
    const tipo = evento.readUInt16LE(TAMANHO_DO_TEMPO);
    const codigo = evento.readUInt16LE(TAMANHO_DO_TEMPO + 2);
    const valor = evento.readInt32LE(TAMANHO_DO_TEMPO + 4);

    if (tipo !== EV_KEY || valor !== TECLA_APERTADA) return;

    // Se passou muito tempo desde a última tecla, o que sobrou é lixo.
    const agora = Date.now();
    if (agora - ultimaTecla > 1000) digitos = "";
    ultimaTecla = agora;

    if (codigo === ENTER || codigo === ENTER_DO_TECLADO_NUMERICO) {
      const id = digitos;
      digitos = "";
      if (ignoradas.size > 0) {
        console.log(`Teclas ignoradas (códigos): ${[...ignoradas].join(", ")}`);
        ignoradas.clear();
      }
      if (id) onCard(id);
      return;
    }

    const digito = DIGITOS[codigo];
    if (digito !== undefined) {
      digitos += digito;
    } else if (!SHIFTS.has(codigo)) {
      ignoradas.add(codigo);
    }
  }

  function reabrirDepoisDeUmTempo(): void {
    if (reabrindo) return;
    reabrindo = true;
    setTimeout(() => {
      reabrindo = false;
      abrir();
    }, 3000);
  }

  function abrir(): void {
    const leitura = createReadStream(caminho);

    leitura.on("data", (pedaco) => {
      // Os registros podem chegar cortados, então a gente acumula e só
      // processa quando tem um registro inteiro.
      sobra = Buffer.concat([sobra, pedaco as Buffer]);
      while (sobra.length >= TAMANHO_DO_EVENTO) {
        tratarEvento(sobra.subarray(0, TAMANHO_DO_EVENTO));
        sobra = sobra.subarray(TAMANHO_DO_EVENTO);
      }
    });

    leitura.on("error", (erro) => {
      console.error(
        `Erro ao ler o leitor: ${erro.message}. Tentando de novo em 3 segundos.`,
      );
      reabrirDepoisDeUmTempo();
    });

    leitura.on("close", reabrirDepoisDeUmTempo);
  }

  abrir();
}
