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

/** Pula para a próxima faixa do dispositivo. */
export async function skipToNext(
  accessToken: string,
  deviceId: string,
): Promise<void> {
  const res = await fetch(`${PLAYER_URL}/next?device_id=${deviceId}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok && res.status !== 204) {
    throw new Error(`Falha ao pular faixa: ${res.status} ${await res.text()}`);
  }
}

/** Volta para a faixa anterior (ou para o começo da atual, se ela já passou de uns segundos). */
export async function skipToPrevious(
  accessToken: string,
  deviceId: string,
): Promise<void> {
  const res = await fetch(`${PLAYER_URL}/previous?device_id=${deviceId}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok && res.status !== 204) {
    throw new Error(`Falha ao voltar faixa: ${res.status} ${await res.text()}`);
  }
}

/** Pausa a reprodução no dispositivo. */
export async function pause(
  accessToken: string,
  deviceId: string,
): Promise<void> {
  const res = await fetch(`${PLAYER_URL}/pause?device_id=${deviceId}`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok && res.status !== 204) {
    throw new Error(`Falha ao pausar: ${res.status} ${await res.text()}`);
  }
}

/**
 * Retoma de onde parou. É o mesmo endpoint de tocar, mas sem dizer o que
 * tocar: sem corpo na requisição, o Spotify só continua a faixa atual.
 */
export async function resume(
  accessToken: string,
  deviceId: string,
): Promise<void> {
  const res = await fetch(`${PLAYER_URL}/play?device_id=${deviceId}`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok && res.status !== 204) {
    throw new Error(`Falha ao retomar: ${res.status} ${await res.text()}`);
  }
}

export interface EstadoDoPlayer {
  tocando: boolean;
  /** Em qual aparelho está a reprodução (null se o Spotify não disser). */
  aparelhoId: string | null;
}

/**
 * Pergunta ao Spotify o que está acontecendo agora.
 * Devolve null se não houver nenhum player ativo ou se a consulta falhar.
 */
export async function getPlayerState(
  accessToken: string,
): Promise<EstadoDoPlayer | null> {
  const res = await fetch(PLAYER_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok || res.status === 204) return null;

  const data = await res.json();
  return {
    tocando: data.is_playing === true,
    aparelhoId: data.device?.id ?? null,
  };
}

/**
 * Busca um nome legível para um álbum, playlist ou artista, para mostrar
 * na hora de cadastrar. Devolve null se o Spotify não deixar ler.
 */
export async function getContextName(
  accessToken: string,
  contextUri: string,
): Promise<string | null> {
  const match = contextUri.match(
    /^spotify:(album|playlist|artist):([A-Za-z0-9]+)$/,
  );
  if (!match) return null;
  const [, tipo, id] = match;

  // Em playlists pedimos só o nome, para não baixar a playlist inteira.
  const filtro = tipo === "playlist" ? "?fields=name" : "";
  const res = await fetch(
    `https://api.spotify.com/v1/${tipo}s/${id}${filtro}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!res.ok) return null;

  const data = await res.json();
  if (typeof data?.name !== "string") return null;

  const artista = tipo === "album" ? data.artists?.[0]?.name : null;
  return artista ? `${artista} - ${data.name}` : data.name;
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
 * Descobre quantas faixas a playlist tem. Devolve null se o Spotify não
 * deixar ler (por exemplo, playlists que não são suas).
 */
export async function getPlaylistTotal(
  accessToken: string,
  contextUri: string,
): Promise<number | null> {
  const id = contextUri.split(":").pop();
  const res = await fetch(
    `https://api.spotify.com/v1/playlists/${id}?fields=tracks(total),items(total)`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) return null;

  const data = await res.json();
  const total = data?.tracks?.total ?? data?.items?.total;
  return typeof total === "number" && total > 0 ? total : null;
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
 * - Sem shuffle (álbuns): começa sempre na faixa 1 (offset 0).
 * - Com shuffle em playlist: o Spotify costuma começar sempre pela mesma
 *   faixa e só embaralhar o resto, então a gente sorteia a faixa inicial.
 *   Se não der para ler o tamanho da playlist, toca e pula uma vez.
 * - O shuffle é pedido antes e confirmado depois do play, e no fim o
 *   Spotify é consultado para mostrar o que ele realmente informa.
 */
export async function playWithShuffle(
  accessToken: string,
  deviceId: string,
  contextUri: string,
  shuffle: boolean,
): Promise<void> {
  let offset: number | undefined;
  let precisaPular = false;

  if (!shuffle) {
    offset = 0;
  } else if (getContextType(contextUri) === "playlist") {
    const total = await getPlaylistTotal(accessToken, contextUri);
    if (total) {
      offset = Math.floor(Math.random() * total);
      console.log(
        `Playlist com ${total} faixas: começando na posição ${offset + 1}`,
      );
    } else {
      precisaPular = true;
    }
  } else {
    precisaPular = true;
  }

  await setShuffle(accessToken, deviceId, shuffle);
  await play(accessToken, deviceId, contextUri, offset);

  await sleep(800);
  await setShuffle(accessToken, deviceId, shuffle);

  if (precisaPular) {
    console.log("Não deu para sortear a faixa inicial: pulando uma vez.");
    await skipToNext(accessToken, deviceId);
  }

  await sleep(400);
  const state = await getShuffleState(accessToken);
  const informado = state === null ? "?" : state ? "ligado" : "desligado";
  console.log(
    `Shuffle pedido: ${shuffle ? "ligado" : "desligado"} | Spotify informa: ${informado}`,
  );
}
