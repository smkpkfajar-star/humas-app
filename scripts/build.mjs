// Menyusun situs statis: menggabungkan src/ (halaman, css, js) dan public/ (aset statis)
// ke dist/ dengan struktur URL yang sama seperti sebelumnya. Tanpa dependensi.
// Jalankan: node scripts/build.mjs   (Vercel menjalankannya lewat buildCommand di vercel.json)
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const akar = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(akar, 'dist');

// Berkas pengembangan yang tidak perlu ikut tampil di situs.
const lewati = (src) => {
  const n = basename(src);
  return !(['tools', 'docs', '__pycache__'].includes(n) || n === 'README.md' || n.endsWith('.pyc'));
};

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const d of ['public', 'src']) cpSync(join(akar, d), dist, { recursive: true, filter: lewati });
console.log('Selesai: dist/ siap disajikan.');
