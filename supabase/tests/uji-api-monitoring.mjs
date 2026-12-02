// Uji RLS nyata untuk monitoring kunjungan, lewat API Supabase dengan akun dummy.
// Prasyarat: schema.sql, migrasi-monitoring.sql, data-contoh-uji.sql, dummy-akun.sql sudah dijalankan.
// Jalankan: node supabase/tests/uji-api-monitoring.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const akar = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cfg = readFileSync(join(akar, 'src/assets/js/supabase-config.js'), 'utf8');
const U = cfg.match(/url: '([^']+)'/)[1];
const K = cfg.match(/anonKey: '([^']+)'/)[1];
const PW = 'DummyPKL-2026!';
let gagal = 0;
const cek = (label, ok, info = '') => { if (!ok) gagal++; console.log((ok ? 'PASS' : 'FAIL') + ' : ' + label + (ok ? '' : '  ' + info)); };

async function masuk(id) {
  const r = await fetch(`${U}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: K, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${id}@pkl.humas.local`, password: PW })
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('login gagal ' + id + ': ' + JSON.stringify(j));
  return { id, token: j.access_token, uid: j.user.id };
}
const H = (a, extra = {}) => ({ apikey: K, Authorization: 'Bearer ' + (a ? a.token : K), 'Content-Type': 'application/json', ...extra });
const rest = async (a, path, opt = {}) => {
  const r = await fetch(`${U}/rest/v1/${path}`, { ...opt, headers: H(a, opt.headers) });
  let body = null; try { body = await r.json(); } catch (e) { /* kosong */ }
  return { s: r.status, body };
};
const REP = { Prefer: 'return=representation' };
const kosong = (r) => !Array.isArray(r.body) || r.body.length === 0;
const ditolak = (r) => r.s >= 400 || kosong(r);

const hariIni = new Date();
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const besok = new Date(hariIni.getTime() + 86400000 * 2);

const pem1 = await masuk('pem-uji');
const pem2 = await masuk('pem-uji2');

// (a) Visibilitas siswa
let r = await rest(pem1, 'siswa?select=id,nama,pembimbing_id,kelas&order=nama');
const namaP1 = Array.isArray(r.body) ? r.body.map((x) => x.nama).join(',') : JSON.stringify(r.body);
cek('pembimbing 1 melihat tepat murid miliknya (A, A2)', namaP1 === 'Siswa Contoh A,Siswa Contoh A2', r.s + ' ' + namaP1);
const sis1 = r.body && r.body.find((x) => x.nama === 'Siswa Contoh A');
r = await rest(pem2, 'siswa?select=id,nama');
cek('pembimbing 2 melihat tepat 1 murid (B)', Array.isArray(r.body) && r.body.length === 1 && r.body[0].nama === 'Siswa Contoh B', r.s + JSON.stringify(r.body));
const sis2 = r.body && r.body[0];
r = await rest(pem2, `siswa?id=eq.${sis1.id}&select=id`);
cek('pembimbing 2 tidak bisa membuka murid pembimbing 1 lewat id', kosong(r), JSON.stringify(r.body));

// (b) Penugasan & identitas tidak bisa diubah pembimbing
r = await rest(pem1, `siswa?id=eq.${sis1.id}`, { method: 'PATCH', headers: REP, body: JSON.stringify({ kelas: 'XII PALSU' }) });
cek('pembimbing DITOLAK mengubah kelas murid', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(pem2, `siswa?id=eq.${sis1.id}`, { method: 'PATCH', headers: REP, body: JSON.stringify({ pembimbing_id: pem2.uid }) });
cek('pembimbing 2 DITOLAK merebut murid pembimbing 1', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(pem1, `siswa?id=eq.${sis1.id}&select=pembimbing_id,kelas`);
cek('penugasan & kelas tetap utuh', r.body[0].pembimbing_id === pem1.uid && r.body[0].kelas === sis1.kelas, JSON.stringify(r.body));
r = await rest(pem1, 'siswa', { method: 'POST', headers: REP, body: JSON.stringify({ nama: 'Siluman', kelas: 'XII RPL', pembimbing_id: pem1.uid }) });
cek('pembimbing DITOLAK menambah murid', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(pem1, `siswa?id=eq.${sis1.id}`, { method: 'DELETE', headers: REP });
cek('pembimbing DITOLAK menghapus murid', ditolak(r), r.s + JSON.stringify(r.body));

// (c) Kunjungan sah
const sah = { siswa_id: sis1.id, pembimbing_id: pem1.uid, tanggal: iso(hariIni), kehadiran: 'hadir', sikap: 3, kesesuaian: 4, catatan: 'Baik <b>sekali</b>', tindak_lanjut: '' };
r = await rest(pem1, 'kunjungan', { method: 'POST', headers: REP, body: JSON.stringify(sah) });
cek('pembimbing 1 mencatat kunjungan sah', r.s === 201 && r.body[0], r.s + JSON.stringify(r.body));
const kun = r.body && r.body[0];

// (d) Kunjungan untuk siswa orang lain
r = await rest(pem2, 'kunjungan', { method: 'POST', headers: REP, body: JSON.stringify({ ...sah, pembimbing_id: pem2.uid }) });
cek('pembimbing 2 DITOLAK mencatat untuk siswa pembimbing 1', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(pem2, 'kunjungan', { method: 'POST', headers: REP, body: JSON.stringify({ ...sah, siswa_id: sis2.id, pembimbing_id: pem1.uid }) });
cek('pembimbing 2 DITOLAK mencatat atas nama pembimbing 1', ditolak(r), r.s + JSON.stringify(r.body));

// (e) Isian tidak sah
const buruk = [
  ['tanggal besok', { tanggal: iso(besok) }],
  ['sikap 5', { sikap: 5 }],
  ['sikap 0', { sikap: 0 }],
  ['kesesuaian 5', { kesesuaian: 5 }],
  ['kehadiran bolos', { kehadiran: 'bolos' }],
  ['catatan 4001 karakter', { catatan: 'x'.repeat(4001) }],
  ['tindak lanjut 2001 karakter', { tindak_lanjut: 'x'.repeat(2001) }]
];
for (const [nama, ubah] of buruk) {
  r = await rest(pem1, 'kunjungan', { method: 'POST', headers: REP, body: JSON.stringify({ ...sah, ...ubah }) });
  cek('kunjungan DITOLAK: ' + nama, ditolak(r), r.s + JSON.stringify(r.body));
}

// (f) Mengubah kunjungan sendiri
r = await rest(pem1, `kunjungan?id=eq.${kun.id}`, { method: 'PATCH', headers: REP, body: JSON.stringify({ catatan: 'Diperbaiki', sikap: 2 }) });
cek('pembimbing memperbaiki kunjungannya', r.s === 200 && r.body.length === 1 && r.body[0].catatan === 'Diperbaiki', r.s + JSON.stringify(r.body));
cek('diubah_pada tercatat', r.body[0] && new Date(r.body[0].diubah_pada) >= new Date(r.body[0].dibuat_pada), JSON.stringify(r.body));
r = await rest(pem1, `kunjungan?id=eq.${kun.id}`, { method: 'PATCH', headers: REP, body: JSON.stringify({ tanggal: iso(besok) }) });
cek('ubah tanggal ke masa depan DITOLAK', ditolak(r), r.s + JSON.stringify(r.body));

// (g) Identitas kunjungan tidak bisa dialihkan
r = await rest(pem1, `kunjungan?id=eq.${kun.id}`, { method: 'PATCH', headers: REP, body: JSON.stringify({ siswa_id: sis2.id }) });
cek('siswa_id kunjungan tidak bisa diganti', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(pem1, `kunjungan?id=eq.${kun.id}`, { method: 'PATCH', headers: REP, body: JSON.stringify({ pembimbing_id: pem2.uid }) });
cek('pembimbing_id kunjungan tidak bisa diganti', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(pem1, `kunjungan?id=eq.${kun.id}&select=siswa_id,pembimbing_id`);
cek('identitas kunjungan tetap utuh', r.body[0].siswa_id === sis1.id && r.body[0].pembimbing_id === pem1.uid, JSON.stringify(r.body));

// (h) Pembimbing lain tidak bisa membaca/mengubah
r = await rest(pem2, `kunjungan?id=eq.${kun.id}&select=id`);
cek('pembimbing 2 tidak melihat kunjungan itu', kosong(r), JSON.stringify(r.body));
r = await rest(pem2, `kunjungan?id=eq.${kun.id}`, { method: 'PATCH', headers: REP, body: JSON.stringify({ catatan: 'dibajak' }) });
cek('pembimbing 2 DITOLAK mengubah kunjungan itu', ditolak(r), r.s + JSON.stringify(r.body));

// (i) Tidak ada hapus
r = await rest(pem1, `kunjungan?id=eq.${kun.id}`, { method: 'DELETE', headers: REP });
cek('pembimbing DITOLAK menghapus kunjungan', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(pem1, `kunjungan?id=eq.${kun.id}&select=id`);
cek('kunjungan masih ada', Array.isArray(r.body) && r.body.length === 1, JSON.stringify(r.body));

// (j) Anon
r = await rest(null, 'siswa?select=id');
cek('anon tidak melihat siswa', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(null, 'kunjungan?select=id');
cek('anon tidak melihat kunjungan', ditolak(r), r.s + JSON.stringify(r.body));

console.log(gagal ? `\n${gagal} GAGAL` : '\nSEMUA LULUS');
process.exit(gagal ? 1 : 0);
