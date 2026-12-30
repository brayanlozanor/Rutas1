// RFC 8291 Web Push encryption (aes128gcm) + ES256 VAPID JWT using pure Web Crypto API.

const textEncoder = new TextEncoder();

export function encodeBase64UrlBytes(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < arr.length; i += 1) binary += String.fromCharCode(arr[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeBase64UrlBytes(input) {
  const normalized = String(input || '').trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function concatBytes(...chunks) {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

async function hmacSha256(keyBytes, dataBytes) {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, dataBytes));
}

async function importVapidPrivateKey(publicKeyB64Url, privateKeyB64Url) {
  const privBytes = decodeBase64UrlBytes(privateKeyB64Url);
  if (privBytes.length === 32) {
    const pubBytes = decodeBase64UrlBytes(publicKeyB64Url);
    if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
      throw new Error('VAPID_PUBLIC_KEY debe tener 65 bytes sin comprimir (0x04...).');
    }
    const jwk = {
      kty: 'EC',
      crv: 'P-256',
      x: encodeBase64UrlBytes(pubBytes.slice(1, 33)),
      y: encodeBase64UrlBytes(pubBytes.slice(33, 65)),
      d: encodeBase64UrlBytes(privBytes),
      ext: true
    };
    return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  }
  return crypto.subtle.importKey('pkcs8', privBytes, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
}

export async function buildVapidHeaders(endpoint, { publicKey, privateKey, subject = 'mailto:soporte@wifimex.local', ttlSeconds = 43200 } = {}) {
  const origin = new URL(endpoint).origin;
  const exp = Math.floor(Date.now() / 1000) + Math.max(60, Math.min(86400, Number(ttlSeconds) || 43200));
  const header = encodeBase64UrlBytes(textEncoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = encodeBase64UrlBytes(textEncoder.encode(JSON.stringify({ aud: origin, exp, sub: subject })));
  const signingInput = `${header}.${claims}`;
  const key = await importVapidPrivateKey(publicKey, privateKey);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, textEncoder.encode(signingInput)));
  const jwt = `${signingInput}.${encodeBase64UrlBytes(sig)}`;
  return {
    Authorization: `vapid t=${jwt}, k=${publicKey}`
  };
}

export async function encryptWebPushPayload(payloadInput, p256dhB64Url, authB64Url) {
  const payloadText = typeof payloadInput === 'string' ? payloadInput : JSON.stringify(payloadInput || {});
  const plaintext = concatBytes(textEncoder.encode(payloadText), new Uint8Array([0x02]));
  const uaPublicBytes = decodeBase64UrlBytes(p256dhB64Url);
  const authSecret = decodeBase64UrlBytes(authB64Url);
  if (uaPublicBytes.length !== 65 || uaPublicBytes[0] !== 0x04) {
    throw new Error('Suscripción Web Push con p256dh inválido');
  }
  if (authSecret.length !== 16) {
    throw new Error('Suscripción Web Push con auth secreto inválido');
  }

  const uaPublicKey = await crypto.subtle.importKey('raw', uaPublicBytes, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ephemeralPair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublicBytes = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeralPair.publicKey));
  const sharedSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaPublicKey }, ephemeralPair.privateKey, 256));

  const prkKey = await hmacSha256(authSecret, sharedSecret);
  const keyInfo = concatBytes(textEncoder.encode('WebPush: info\x00'), uaPublicBytes, asPublicBytes, new Uint8Array([0x01]));
  const ikm = await hmacSha256(prkKey, keyInfo);

  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);

  const prk = await hmacSha256(salt, ikm);
  const cek = (await hmacSha256(prk, textEncoder.encode('Content-Encoding: aes128gcm\x00\x01'))).slice(0, 16);
  const nonce = (await hmacSha256(prk, textEncoder.encode('Content-Encoding: nonce\x00\x01'))).slice(0, 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext));

  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, 4096, false);
  const idLen = new Uint8Array([asPublicBytes.length]);
  return concatBytes(salt, recordSize, idLen, asPublicBytes, ciphertext);
}

export async function sendEncryptedWebPush(subscription, payload, vapidConfig) {
  if (!subscription?.endpoint || !subscription?.p256dh || !subscription?.auth) {
    throw new Error('Suscripción push incompleta');
  }
  const url = new URL(subscription.endpoint);
  if (url.protocol !== 'https:') {
    throw new Error('Endpoint push no seguro');
  }
  const [vapidHeaders, encryptedBody] = await Promise.all([
    buildVapidHeaders(subscription.endpoint, vapidConfig),
    encryptWebPushPayload(payload, subscription.p256dh, subscription.auth)
  ]);
  const res = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      ...vapidHeaders,
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      TTL: '86400',
      Urgency: 'high'
    },
    body: encryptedBody
  });
  return {
    ok: res.ok,
    status: res.status,
    gone: res.status === 404 || res.status === 410
  };
}
