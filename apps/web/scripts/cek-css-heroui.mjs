// Cek setelah build: setiap kelas komponen HeroUI yang muncul di bundle JS harus punya selektor di CSS hasil build.
// Gagal = komponen HeroUI baru dipakai tetapi import CSS-nya belum ditambahkan di src/HeroUI.css (tampil tanpa gaya).
// Pakai: npm run build -w apps/web && npm run cek:css -w apps/web
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const dir = path.dirname(createRequire(import.meta.url).resolve('@heroui/styles/package.json'));
const comp = path.join(dir, 'dist/components');
const assets = path.resolve(import.meta.dirname, '../dist/assets');
const read = (ext) => fs.readdirSync(assets).filter((f) => f.endsWith(ext)).map((f) => fs.readFileSync(path.join(assets, f), 'utf8')).join('\n');
const js = read('.js');
const css = read('.css');
const esc = (s) => s.replace(/[-]/g, '\\-');

const missing = [];
for (const f of fs.readdirSync(comp).filter((f) => f.endsWith('.css') && f !== 'index.css')) {
  const n = f.slice(0, -4);
  const toks = new Set([...fs.readFileSync(path.join(comp, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/[^{};]*\{\s*\}/g, '').matchAll(/\.([a-z][a-z0-9-]*(?:__[a-z0-9-]+)?(?:--[a-z0-9-]+)?)/g)]
    .map((m) => m[1]).filter((t) => t === n || t.startsWith(`${n}__`) || t.startsWith(`${n}--`)));
  for (const t of toks) {
    if (new RegExp(`(?<![\\w-])${esc(t)}(?![\\w-])`).test(js) && !new RegExp(`\\.${esc(t)}(?![\\w-])`).test(css)) missing.push(`${n}: .${t}`);
  }
}
if (missing.length) {
  console.error(`Kelas HeroUI tanpa CSS (tambahkan import komponennya di src/HeroUI.css):\n  ${missing.join('\n  ')}`);
  process.exit(1);
}
console.log('ok    semua kelas HeroUI di bundle punya CSS');
