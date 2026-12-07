import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Criptografia simétrica para segredos que a equipe precisa ler depois
 * (ex.: senha do Wi-Fi para configurar o roteador). Por isso é criptografia
 * reversível (AES-256-GCM) e não hash. A chave vem do ambiente e nunca vai
 * para o frontend. Sem chave válida, a operação falha — não há fallback.
 *
 * Formato: v1.<iv>.<tag>.<ciphertext>  (base64url)
 */

const VERSION = "v1";

export class MissingEncryptionKeyError extends Error {
  constructor() {
    super("WIFI_ENCRYPTION_KEY ausente ou inválida (esperado: 32 bytes em base64).");
    this.name = "MissingEncryptionKeyError";
  }
}

export function loadKey(raw: string | undefined = process.env.WIFI_ENCRYPTION_KEY): Buffer {
  if (!raw) throw new MissingEncryptionKeyError();
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new MissingEncryptionKeyError();
  return key;
}

export function encryptSecret(plaintext: string, key: Buffer = loadKey()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function decryptSecret(payload: string, key: Buffer = loadKey()): string {
  const [version, iv, tag, ciphertext] = payload.split(".");
  if (version !== VERSION || !iv || !tag || !ciphertext) throw new Error("Formato de segredo inválido.");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
}
