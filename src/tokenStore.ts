import { readFileSync, writeFileSync } from "node:fs";

interface Config {
  clientId: string;
  redirectUri: string;
}

export interface StoredTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
  /** Timestamp (ms) de quando este access_token foi obtido. */
  obtained_at: number;
}

const config: Config = JSON.parse(
  readFileSync(new URL("../config.json", import.meta.url), "utf-8"),
);

const TOKENS_PATH = new URL("../tokens.json", import.meta.url);

// Renova um pouco antes do expira de verdade, para nunca correr o risco
// de mandar uma chamada com um token que expirou no meio do caminho.
const REFRESH_MARGIN_MS = 60_000;

export function loadTokens(): StoredTokens {
  return JSON.parse(readFileSync(TOKENS_PATH, "utf-8"));
}

function saveTokens(tokens: StoredTokens): void {
  writeFileSync(TOKENS_PATH, JSON.stringify(tokens, null, 2));
}

function isExpired(tokens: StoredTokens): boolean {
  const expiresAt = tokens.obtained_at + tokens.expires_in * 1000;
  return Date.now() > expiresAt - REFRESH_MARGIN_MS;
}

async function refreshAccessToken(refreshToken: string) {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: config.clientId,
  });

  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!response.ok) {
    throw new Error(
      `Falha ao renovar token: ${response.status} ${await response.text()}`,
    );
  }

  return response.json();
}

/**
 * Devolve um access_token válido. Se o salvo já tiver expirado (ou estiver
 * perto disso), renova sozinho usando o refresh_token e salva o resultado.
 */
export async function getValidAccessToken(): Promise<string> {
  const tokens = loadTokens();

  if (!isExpired(tokens)) {
    return tokens.access_token;
  }

  console.log("Access token expirado, renovando...");
  const refreshed = await refreshAccessToken(tokens.refresh_token);

  const updated: StoredTokens = {
    ...tokens,
    ...refreshed,
    // O Spotify nem sempre devolve um novo refresh_token; se não vier, mantém o antigo.
    refresh_token: refreshed.refresh_token ?? tokens.refresh_token,
    obtained_at: Date.now(),
  };

  saveTokens(updated);
  return updated.access_token;
}
