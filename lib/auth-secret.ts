const DEVELOPMENT_SECRET = "the-watcher-local-development-only-secret";

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();

  if (secret) return secret;

  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be configured in production");
  }

  return DEVELOPMENT_SECRET;
}

export function getJwtSecretBytes(): Uint8Array {
  return new TextEncoder().encode(getJwtSecret());
}
