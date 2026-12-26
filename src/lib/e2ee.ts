import { db } from "./data";

/**
 * Client-side End-to-End Encryption using Web Crypto API:
 * - Identity / key agreement: ECDH (P-256)
 * - Key derivation: HKDF-SHA-256
 * - Authenticated encryption: AES-256-GCM with 96-bit random IV per message
 */

const KEY_STORAGE_PREFIX = "usoo.e2ee.device.";
const VERIFY_STORAGE_PREFIX = "usoo.e2ee.verified.";
const PARTNER_KEY_PREFIX = "usoo.e2ee.remote.";

export interface StoredDeviceKey {
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
  fingerprint: string;
}

export interface EncryptedEnvelope {
  v: 1;
  alg: "ECDH-P256-AES256GCM";
  iv: string;
  ct: string;
}

export interface E2EEState {
  supported: boolean;
  ready: boolean;
  myFingerprint: string;
  partnerFingerprint: string | null;
  safetyCode: string | null;
  verified: boolean;
  keyChanged: boolean;
  partnerPublicJwk: JsonWebKey | null;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function computeFingerprint(jwk: JsonWebKey): Promise<string> {
  const canonical = JSON.stringify({
    crv: jwk.crv,
    kty: jwk.kty,
    x: jwk.x,
    y: jwk.y,
  });
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical),
  );
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function computeSafetyCode(
  fpA: string,
  fpB: string,
): Promise<string> {
  const ordered = [fpA, fpB].sort().join(":");
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(ordered),
  );
  const bytes = new Uint8Array(hash);
  const groups: string[] = [];
  for (let i = 0; i < 24; i += 2) {
    const val = ((bytes[i] << 8) | bytes[i + 1]) % 100000;
    groups.push(String(val).padStart(5, "0"));
  }
  return groups.join(" ");
}

export async function getOrCreateDeviceKey(
  space: string,
  user: string,
): Promise<StoredDeviceKey | null> {
  if (!crypto?.subtle) return null;
  const storageKey = `${KEY_STORAGE_PREFIX}${space}.${user}`;
  const raw = localStorage.getItem(storageKey);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as StoredDeviceKey;
      if (parsed.publicJwk && parsed.privateJwk && parsed.fingerprint) {
        return parsed;
      }
    } catch {
      /* Regenerate if corrupted */
    }
  }
  const pair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const fingerprint = await computeFingerprint(publicJwk);
  const record: StoredDeviceKey = { publicJwk, privateJwk, fingerprint };
  localStorage.setItem(storageKey, JSON.stringify(record));
  return record;
}

export async function publishAndReadKeys(
  space: string,
  user: string,
  partnerId?: string,
): Promise<E2EEState> {
  if (!crypto?.subtle) {
    return {
      supported: false,
      ready: false,
      myFingerprint: "",
      partnerFingerprint: null,
      safetyCode: null,
      verified: false,
      keyChanged: false,
      partnerPublicJwk: null,
    };
  }
  const mine = await getOrCreateDeviceKey(space, user);
  if (!mine) {
    return {
      supported: false,
      ready: false,
      myFingerprint: "",
      partnerFingerprint: null,
      safetyCode: null,
      verified: false,
      keyChanged: false,
      partnerPublicJwk: null,
    };
  }

  let partnerKey: { public_key_jwk: JsonWebKey; fingerprint: string } | null =
    null;

  if (db) {
    await db.from("conversation_keys").upsert({
      user_id: user,
      workspace_id: space,
      public_key_jwk: mine.publicJwk,
      fingerprint: mine.fingerprint,
      updated_at: new Date().toISOString(),
    });
    const { data } = await db
      .from("conversation_keys")
      .select("user_id,public_key_jwk,fingerprint")
      .eq("workspace_id", space)
      .neq("user_id", user)
      .maybeSingle();
    if (data) {
      partnerKey = {
        public_key_jwk: data.public_key_jwk as JsonWebKey,
        fingerprint: String(data.fingerprint),
      };
    }
  } else {
    const localKeysKey = `usoo.e2ee.space.${space}`;
    const map = JSON.parse(localStorage.getItem(localKeysKey) || "{}") as Record<
      string,
      { public_key_jwk: JsonWebKey; fingerprint: string }
    >;
    if (
      !map[user] ||
      map[user].fingerprint !== mine.fingerprint
    ) {
      map[user] = {
        public_key_jwk: mine.publicJwk,
        fingerprint: mine.fingerprint,
      };
      localStorage.setItem(localKeysKey, JSON.stringify(map));
    }
    const otherId =
      partnerId || Object.keys(map).find((id) => id !== user);
    if (otherId && map[otherId]) partnerKey = map[otherId];
  }

  if (!partnerKey) {
    return {
      supported: true,
      ready: false,
      myFingerprint: mine.fingerprint,
      partnerFingerprint: null,
      safetyCode: null,
      verified: false,
      keyChanged: false,
      partnerPublicJwk: null,
    };
  }

  const knownKeyStorage = `${PARTNER_KEY_PREFIX}${space}.${user}`;
  const prevFingerprint = localStorage.getItem(knownKeyStorage);
  const keyChanged =
    Boolean(prevFingerprint) && prevFingerprint !== partnerKey.fingerprint;
  if (keyChanged) {
    localStorage.removeItem(`${VERIFY_STORAGE_PREFIX}${space}.${user}`);
  }
  localStorage.setItem(knownKeyStorage, partnerKey.fingerprint);

  const safetyCode = await computeSafetyCode(
    mine.fingerprint,
    partnerKey.fingerprint,
  );
  const verifiedFp = localStorage.getItem(
    `${VERIFY_STORAGE_PREFIX}${space}.${user}`,
  );
  const verified = verifiedFp === partnerKey.fingerprint;

  return {
    supported: true,
    ready: true,
    myFingerprint: mine.fingerprint,
    partnerFingerprint: partnerKey.fingerprint,
    safetyCode,
    verified,
    keyChanged,
    partnerPublicJwk: partnerKey.public_key_jwk,
  };
}

export function setPartnerVerified(
  space: string,
  user: string,
  partnerFingerprint: string,
  verified: boolean,
) {
  const k = `${VERIFY_STORAGE_PREFIX}${space}.${user}`;
  if (verified) localStorage.setItem(k, partnerFingerprint);
  else localStorage.removeItem(k);
}

async function deriveAesKey(
  space: string,
  privateJwk: JsonWebKey,
  partnerPublicJwk: JsonWebKey,
): Promise<CryptoKey> {
  const priv = await crypto.subtle.importKey(
    "jwk",
    privateJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveBits"],
  );
  const pub = await crypto.subtle.importKey(
    "jwk",
    partnerPublicJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const sharedBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: pub },
    priv,
    256,
  );
  const hkdfKey = await crypto.subtle.importKey(
    "raw",
    sharedBits,
    "HKDF",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new TextEncoder().encode(`usoo-chat-v1:${space}`),
      info: new TextEncoder().encode("aes-256-gcm"),
    },
    hkdfKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptForPartner(
  space: string,
  user: string,
  partnerPublicJwk: JsonWebKey,
  plaintext: string,
): Promise<string> {
  const mine = await getOrCreateDeviceKey(space, user);
  if (!mine) throw Error("Device key unavailable");
  const aes = await deriveAesKey(space, mine.privateJwk, partnerPublicJwk);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aes,
    new TextEncoder().encode(plaintext),
  );
  const envelope: EncryptedEnvelope = {
    v: 1,
    alg: "ECDH-P256-AES256GCM",
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(cipher)),
  };
  return JSON.stringify(envelope);
}

export async function decryptFromPartner(
  space: string,
  user: string,
  partnerPublicJwk: JsonWebKey | null,
  payload: string,
): Promise<{ text: string; decrypted: boolean }> {
  let envelope: EncryptedEnvelope | null = null;
  try {
    const parsed = JSON.parse(payload) as Partial<EncryptedEnvelope>;
    if (
      parsed &&
      parsed.v === 1 &&
      parsed.alg === "ECDH-P256-AES256GCM" &&
      typeof parsed.iv === "string" &&
      typeof parsed.ct === "string"
    ) {
      envelope = parsed as EncryptedEnvelope;
    }
  } catch {
    return { text: payload, decrypted: false };
  }
  if (!envelope) return { text: payload, decrypted: false };
  if (!partnerPublicJwk) {
    return {
      text: "Encrypted message (waiting for partner key)",
      decrypted: false,
    };
  }
  const mine = await getOrCreateDeviceKey(space, user);
  if (!mine) return { text: "Encrypted message", decrypted: false };
  try {
    const aes = await deriveAesKey(space, mine.privateJwk, partnerPublicJwk);
    const iv = fromBase64(envelope.iv);
    const ct = fromBase64(envelope.ct);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      aes,
      ct as BufferSource,
    );
    return { text: new TextDecoder().decode(plain), decrypted: true };
  } catch {
    return {
      text: "Could not decrypt this message on this device.",
      decrypted: false,
    };
  }
}
