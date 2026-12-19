export interface Device {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
}

export async function getDevices(accessToken: string): Promise<Device[]> {
  const res = await fetch("https://api.spotify.com/v1/me/player/devices", {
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
    `https://api.spotify.com/v1/me/player/shuffle?state=${state}&device_id=${deviceId}`,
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

export async function play(
  accessToken: string,
  deviceId: string,
  contextUri: string,
): Promise<void> {
  const res = await fetch(
    `https://api.spotify.com/v1/me/player/play?device_id=${deviceId}`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ context_uri: contextUri }),
    },
  );

  if (!res.ok && res.status !== 204) {
    throw new Error(`Falha ao tocar: ${res.status} ${await res.text()}`);
  }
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

export async function playWithShuffle(
  accessToken: string,
  deviceId: string,
  contextUri: string,
  shuffle: boolean,
): Promise<void> {
  await setShuffle(accessToken, deviceId, shuffle);
  await play(accessToken, deviceId, contextUri);

  if (shuffle) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    await setShuffle(accessToken, deviceId, true);
  }
}
