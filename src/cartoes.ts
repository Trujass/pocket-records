import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * O cartoes.json liga o número de cada cartão a uma coisa:
 *
 *   "1111111111": "spotify:album:4LH4d3cOWNNsVw41Gqt2kv"   → toca esse álbum
 *   "2222222222": "spotify:playlist:37i9dQZF1DXcBWIGoYBM5M" → toca essa playlist
 *   "3333333333": "acao:pausar"                              → cartão de controle
 */

export const CAMINHO_DOS_CARTOES = new URL("../cartoes.json", import.meta.url);

/** Cartões de controle: em vez de um álbum, o cartão aciona uma ação. */
export const ACOES = ["pausar", "pular", "voltar"] as const;
export type Acao = (typeof ACOES)[number];

/**
 * Lê o cartoes.json. Se o arquivo ainda não existe, devolve vazio.
 * Se existe mas está com erro de sintaxe, lança o erro (para o cadastro
 * nunca sobrescrever um arquivo que você estava editando na mão).
 */
export function carregarCartoes(): Record<string, string> {
  let texto: string;
  try {
    texto = readFileSync(CAMINHO_DOS_CARTOES, "utf-8");
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw erro;
  }
  return JSON.parse(texto);
}

/**
 * Salva o cartoes.json. Escreve num arquivo temporário e depois renomeia,
 * assim o programa que está rodando nunca lê o arquivo pela metade.
 */
export function salvarCartoes(cartoes: Record<string, string>): void {
  const destino = fileURLToPath(CAMINHO_DOS_CARTOES);
  const temporario = `${destino}.tmp`;
  writeFileSync(temporario, JSON.stringify(cartoes, null, 2) + "\n");
  renameSync(temporario, destino);
}

/** Se o valor do cartão for "acao:pausar" (etc.), devolve a ação. Senão, null. */
export function lerAcao(valor: string): Acao | null {
  const match = valor
    .trim()
    .toLowerCase()
    .match(/^acao:([a-z]+)$/);
  const nome = match?.[1];
  return ACOES.find((a) => a === nome) ?? null;
}

// Aceita o link de compartilhar (com ou sem "intl-pt/" e "?si=...")
// e o formato spotify:album:ID. Todo ID do Spotify tem 22 caracteres.
const PADRAO_DO_LINK =
  /(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?|spotify:)(album|playlist|artist)[/:]([A-Za-z0-9]{22})(?![A-Za-z0-9])/;

/**
 * Transforma o que a pessoa colou no valor que vai para o cartoes.json:
 * link ou URI do Spotify vira "spotify:tipo:id"; as palavras pausar, pular
 * e voltar viram "acao:...". Devolve null se não reconhecer nada.
 */
export function interpretarEntrada(texto: string): string | null {
  const limpo = texto.trim();

  const acao = lerAcao(limpo) ?? ACOES.find((a) => a === limpo.toLowerCase());
  if (acao) return `acao:${acao}`;

  const match = limpo.match(PADRAO_DO_LINK);
  return match ? `spotify:${match[1]}:${match[2]}` : null;
}
