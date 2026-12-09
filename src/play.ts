import {
  getDevices,
  play,
  setShuffle,
  getContextType,
} from "./spotifyClient.js";
import { getValidAccessToken } from "./tokenStore.js";

function resolveShuffle(uri: string, args: string[]): boolean {
  if (args.includes("--shuffle")) return true;
  if (args.includes("--no-shuffle")) return false;
  return getContextType(uri) === "playlist";
}

async function main() {
  const contextUri = process.argv[2];
  if (!contextUri) {
    console.error(
      "Uso: npm run play -- spotify:album:XXXXXXXXXXXXXXXXXXXXXX [--shuffle|--no-shuffle]",
    );
    process.exit(1);
  }

  const accessToken = await getValidAccessToken();

  const devices = await getDevices(accessToken);
  if (devices.length === 0) {
    console.error(
      "Nenhum dispositivo Spotify ativo. Abra o Spotify em algum aparelho e toque algo antes de rodar de novo.",
    );
    process.exit(1);
  }

  console.log("Dispositivos encontrados:");
  devices.forEach((d, i) => console.log(`  [${i}] ${d.name} (${d.type})`));

  const device = devices.find((d) => d.is_active) ?? devices[0];
  const shuffle = resolveShuffle(contextUri, process.argv.slice(3));

  console.log(
    `\nTocando em: ${device.name} (shuffle: ${shuffle ? "on" : "off"})`,
  );

  await setShuffle(accessToken, device.id, shuffle);
  await play(accessToken, device.id, contextUri);
  console.log("Comando enviado. Confira o dispositivo.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
