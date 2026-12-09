import http from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { generateCodeVerifier, generateCodeChallenge } from "./pkce.js";

interface Config {
  clientId: string;
  redirectUri: string;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
}

const config: Config = JSON.parse(
  readFileSync(new URL("../config.json", import.meta.url), "utf-8"),
);

// Escopos mínimos para ler e controlar a reprodução.
const SCOPES = ["user-read-playback-state", "user-modify-playback-state"].join(
  " ",
);

async function main() {
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);

  const authUrl = new URL("https://accounts.spotify.com/authorize");
  authUrl.searchParams.set("client_id", config.clientId);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("redirect_uri", config.redirectUri);
  authUrl.searchParams.set("scope", SCOPES);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("code_challenge", codeChallenge);

  console.log("\nAbra este link no navegador e autorize o app:\n");
  console.log(authUrl.toString());
  console.log("\nAguardando você autorizar...\n");

  const code = await waitForCallback(config.redirectUri);
  const tokens = await exchangeCodeForTokens(code, codeVerifier);

  writeFileSync(
    new URL("../tokens.json", import.meta.url),
    JSON.stringify({ ...tokens, obtained_at: Date.now() }, null, 2),
  );
  console.log("Pronto! Tokens salvos em tokens.json.");
}

/**
 * Sobe um servidor local só para capturar o redirect que o Spotify faz
 * de volta para a nossa Redirect URI, pega o "code" da query string,
 * e se desliga sozinho assim que responde.
 */
function waitForCallback(redirectUri: string): Promise<string> {
  const { port, pathname } = new URL(redirectUri);

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? "", redirectUri);
      if (url.pathname !== pathname) {
        res.writeHead(404);
        res.end();
        return;
      }

      const code = url.searchParams.get("code");
      const error = url.searchParams.get("error");

      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        error
          ? "<h1>Falhou.</h1><p>Pode fechar essa aba.</p>"
          : "<h1>Autorizado!</h1><p>Pode fechar essa aba e voltar pro terminal.</p>",
      );

      server.close();

      if (error) reject(new Error(error));
      else if (code) resolve(code);
      else reject(new Error("Callback sem código nem erro."));
    });

    server.listen(Number(port));
  });
}

async function exchangeCodeForTokens(
  code: string,
  codeVerifier: string,
): Promise<TokenResponse> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: config.redirectUri,
    client_id: config.clientId,
    code_verifier: codeVerifier,
  });

  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!response.ok) {
    throw new Error(
      `Falha ao trocar código por token: ${response.status} ${await response.text()}`,
    );
  }

  return response.json();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
