import crypto from "crypto";

/** The SHA-256 of a value, as hex: how tokens and secrets are stored. */
export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}
