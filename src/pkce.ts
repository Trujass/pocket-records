import { randomBytes, createHash } from "node:crypto";

/**
 * O code_verifier é um segredo aleatório que só existe nesta execução.
 * Ele nunca é enviado na URL de autorização, só na troca final por token.
 */
export function generateCodeVerifier(): string {
  return randomBytes(64).toString("base64url");
}

/**
 * O code_challenge é o hash SHA-256 do verifier, codificado em base64url.
 * É esse valor que vai na URL de autorização.
 */
export function generateCodeChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}
