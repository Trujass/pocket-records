export interface Device {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
}

const PLAYER_URL = "https://api.spotify.com/v1/me/player";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function getDevices(accessToken: string): Promise<Device[]> {
  const res = await fetch(`${PLAYER_URL}/devices`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  return data.devices ?? [];
}

export async function setShuffle(
  accessToken: string,
  deviceId: string,
  state: boolean,
): Promise<void> {
  const res = await fetch(
    `${PLAYER_URL}/shuffle?state=${state}&device_id=${deviceId}`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (!res.ok && res.status !== 204) {
    throw new Error(
      `Falha ao configurar shuffle: ${res.status} ${await res.text()}`,
    );
  }
}

/**
 * Manda tocar um álbum ou playlist. Com offsetPosition, a reprodução começa
 * naquela faixa (0 = primeira), independente do estado do shuffle.
 */
export async function play(
  accessToken: string,
  deviceId: string,
  contextUri: string,
  offsetPosition?: number,
): Promise<void> {
  const body: Record<string, unknown> = { context_uri: contextUri };
  if (offsetPosition !== undefined) {
    body.offset = { position: offsetPosition };
  }

  const res = await fetch(`${PLAYER_URL}/play?device_id=${deviceId}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok && res.status !== 204) {
    throw new Error(`Falha ao tocar: ${res.status} ${await res.text()}`);
  }
}

/**
 * Pergunta ao Spotify se o shuffle está ligado agora.
 * Devolve null se não houver reprodução ativa ou se a consulta falhar.
 */
export async function getShuffleState(
  accessToken: string,
): Promise<boolean | null> {
  const res = await fetch(PLAYER_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok || res.status === 204) return null;

  const data = await res.json();
  return typeof data.shuffle_state === "boolean" ? data.shuffle_state : null;
}

/**
 * Álbum toca em ordem (faixa 1, 2, 3...). Playlist, por padrão,
 * a gente prefere embaralhada.
 */
export function getContextType(
  uri: string,
): "album" | "playlist" | "artist" | "unknown" {
  const match = uri.match(/^spotify:(album|playlist|artist):/);
  return (match?.[1] as "album" | "playlist" | "artist") ?? "unknown";
}

/**
 * Toca um álbum/playlist garantindo o shuffle desejado.
 *
 * - O shuffle é definido antes e confirmado depois do play, porque o
 *   Spotify pode descartar ou atrasar essa configuração ao iniciar um
 *   contexto novo.
 * - Sem shuffle (álbuns), força a faixa 1 com offset 0. Assim o álbum
 *   nunca começa no meio, mesmo que o shuffle ainda esteja ligado
 *   quando o play chega.
 * - No fim, consulta o Spotify e imprime o que ele realmente informa,
 *   para dar para ver quando o pedido não é respeitado.
 */
export async function playWithShuffle(
  accessToken: string,
  deviceId: string,
  contextUri: string,
  shuffle: boolean,
): Promise<void> {
  await setShuffle(accessToken, deviceId, shuffle);
  await play(accessToken, deviceId, contextUri, shuffle ? undefined : 0);

  await sleep(800);
  await setShuffle(accessToken, deviceId, shuffle);

  await sleep(400);
  const state = await getShuffleState(accessToken);
  const informado = state === null ? "?" : state ? "ligado" : "desligado";
  console.log(
    `Shuffle pedido: ${shuffle ? "ligado" : "desligado"} | Spotify informa: ${informado}`,
  );
}
