// Prepara el regalo: redimensiona y cifra las imágenes con la contraseña.
//
// Uso:   node tools/build-gift.mjs "contraseña"
//
// Lee tools/gift.config.json (privado, no se sube) y las imágenes originales
// de la raíz del proyecto (tampoco se suben: ver .gitignore). Escribe en
// regalo/data/ solo archivos cifrados, que sí se pueden publicar.
//
// Por cada imagen genera:
//   N.d.bin → vista previa para pantalla (1600 px, calidad 90)
//   N.f.bin → el archivo original EXACTO (byte a byte, sin recomprimir):
//             es lo que se descarga y lo que se ve al ampliar
// Requiere Python con Pillow para redimensionar.

import { webcrypto as crypto } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'regalo', 'data');
const CACHE = join(ROOT, 'tools', '.cache');
const ITER = 250_000;

// Igual que normalize() en gift-crypto.js
const normalize = (pw) => pw.normalize('NFC').toLowerCase().replace(/[\s&+\-_]/g, '');

const password = process.argv[2];
if (!password) {
  console.error('Uso: node tools/build-gift.mjs "contraseña"');
  process.exit(1);
}

const config = JSON.parse(readFileSync(join(ROOT, 'tools', 'gift.config.json'), 'utf8'));
const items = [{ id: 't', ...config.tracklist }, ...config.tracks.map((t, i) => ({ id: String(i + 1), ...t }))];

// 1) Versiones para pantalla con Pillow
mkdirSync(CACHE, { recursive: true });
const py = `
import sys
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
fw, fh = im.size
im.thumbnail((1600, 2400), Image.LANCZOS)
im.save(dst, 'JPEG', quality=90, optimize=True, progressive=True, subsampling=0)
print(im.size[0], im.size[1], fw, fh)
`;
for (const it of items) {
  const src = join(ROOT, it.file);
  const dst = join(CACHE, `${it.id}.jpg`);
  const r = spawnSync('python', ['-c', py, src, dst], { encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(`Error redimensionando ${it.file}:\n${r.stderr}`);
    process.exit(1);
  }
  [it.w, it.h, it.fw, it.fh] = r.stdout.trim().split(' ').map(Number);
}

// 2) Clave
const salt = crypto.getRandomValues(new Uint8Array(16));
const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(normalize(password)), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey(
  { name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' },
  material, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);

async function seal(bytes, name) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  writeFileSync(join(OUT, name), out);
  return out.length;
}

// 3) Cifrado
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const entry = async (it) => {
  const full = readFileSync(join(ROOT, it.file));
  await seal(readFileSync(join(CACHE, `${it.id}.jpg`)), `${it.id}.d.bin`);
  await seal(full, `${it.id}.f.bin`);
  // fw/fh: píxeles reales del original (sus metadatos de 300 ppp harían que el navegador lo mostrara más pequeño)
  return { d: `${it.id}.d.bin`, f: `${it.id}.f.bin`, file: it.file, w: it.w, h: it.h, fw: it.fw, fh: it.fh, bytes: full.length };
};

const manifest = {
  names: config.names,
  date: config.date,
  zipName: config.zipName,
  tracklist: await entry(items[0]),
  tracks: [],
};
for (const it of items.slice(1)) {
  const { file, id, w, h, fw, fh, ...meta } = it;
  manifest.tracks.push({ ...meta, ...(await entry(it)) });
}

await seal(new TextEncoder().encode(JSON.stringify(manifest)), 'm.bin');
writeFileSync(join(OUT, 'k.json'), JSON.stringify({ v: 1, salt: Buffer.from(salt).toString('base64'), iter: ITER }));

const total = readdirSync(OUT).reduce((s, f) => s + statSync(join(OUT, f)).size, 0);
console.log(`Listo: ${items.length} imágenes cifradas en regalo/data/ (${(total / 1e6).toFixed(1)} MB)`);
