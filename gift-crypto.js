// Cifrado del regalo (compartido por index.html y regalo/).
// Las imágenes están cifradas con AES-256-GCM. La clave se deriva de la
// contraseña con PBKDF2-SHA256, así que sin la contraseña los archivos de
// regalo/data/ son ilegibles, aunque el repositorio sea público.
// Formato de cada .bin: IV (12 bytes) + texto cifrado con su etiqueta GCM.
// Debe coincidir con tools/build-gift.mjs.
(() => {
  'use strict';

  // Fecha a partir de la cual se puede abrir el regalo: 25 dic 2026 00:00 en UTC-4
  const UNLOCK_AT = Date.UTC(2026, 11, 25, 4);
  const SESSION_KEY = 'gift:pw';

  // Más fácil de acertar: ignora mayúsculas, espacios y los signos & + - _
  const normalize = (pw) => pw.normalize('NFC').toLowerCase().replace(/[\s&+\-_]/g, '');

  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function deriveKey(password, base) {
    const meta = await (await fetch(`${base}k.json`, { cache: 'no-cache' })).json();
    const material = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(normalize(password)), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64(meta.salt), iterations: meta.iter, hash: 'SHA-256' },
      material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  }

  async function decrypt(key, buf) {
    const bytes = new Uint8Array(buf);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12));
  }

  // Descarga un .bin mostrando el progreso (onProgress recibe 0..1)
  async function fetchBin(url, onProgress) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`No se pudo descargar ${url}`);
    const total = Number(res.headers.get('content-length')) || 0;
    if (!onProgress || !total || !res.body) return res.arrayBuffer();
    const reader = res.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      onProgress(Math.min(1, got / total)); // el servidor puede comprimir: no fiarse del total
    }
    const out = new Uint8Array(got);
    let pos = 0;
    for (const c of chunks) { out.set(c, pos); pos += c.length; }
    return out.buffer;
  }

  // Devuelve { key, manifest } si la contraseña es correcta, o null si no.
  // Si falla la red lanza el error, para no decir que la contraseña está mal.
  async function unlock(password, base) {
    const key = await deriveKey(password, base);
    const sealed = await fetchBin(`${base}m.bin`);
    try {
      const plain = await decrypt(key, sealed);
      return { key, manifest: JSON.parse(new TextDecoder().decode(plain)) };
    } catch {
      return null; // GCM falla si la clave no es la correcta
    }
  }

  window.Gift = { UNLOCK_AT, SESSION_KEY, unlock, decrypt, fetchBin, isOpen: () => Date.now() >= UNLOCK_AT };
})();
