import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";
import {
  getDevices,
  play,
  setShuffle,
  getContextType,
} from "./spotifyClient.js";
import { getValidAccessToken } from "./tokenStore.js";

// cartoes.json: { "id-do-cartao": "spotify:album:xxxxxxxxxxxxxxxxxxxxxx" }
const cartoes: Record<string, string> = JSON.parse(
  readFileSync(new URL("../cartoes.json", import.meta.url), "utf-8"),
);

async function main() {
  const accessToken = await getValidAccessToken();
  const devices = await getDevices(accessToken);
  const device = devices.find((d) => d.is_active) ?? devices[0];

  if (!device) {
    console.error(
      "Nenhum dispositivo Spotify ativo. Abra o Spotify em algum aparelho e toque algo antes.",
    );
    process.exit(1);
  }

  console.log(`Player pronto. Vai tocar em: ${device.name}`);
  console.log(
    "Ainda sem o leitor USB, então simule: digite um ID de cartoes.json e aperte Enter.\n",
  );

  // O leitor USB, quando chegar, "digita" o ID aqui dentro exatamente
  // do mesmo jeito que você digitando à mão — por isso esse loop já
  // funciona sem mudar nada quando o hardware chegar.
  const rl = createInterface({ input: process.stdin });

  rl.on("line", async (linha) => {
    const id = linha.trim();
    await tocarCartao(id, device.id);
  });
}

async function tocarCartao(id: string, deviceId: string): Promise<void> {
  const albumUri = cartoes[id];

  if (!albumUri) {
    console.log(`Cartão "${id}" não está em cartoes.json.`);
    return;
  }

  try {
    // Pede um token válido de novo a cada cartão lido — se o programa
    // já estiver rodando há mais de 1h, ele renova sozinho aqui.
    const accessToken = await getValidAccessToken();
    const shuffle = getContextType(albumUri) === "playlist";
    await setShuffle(accessToken, deviceId, shuffle);
    await play(accessToken, deviceId, albumUri);
    console.log(`Tocando: ${albumUri}`);
  } catch (err) {
    console.error(err);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
