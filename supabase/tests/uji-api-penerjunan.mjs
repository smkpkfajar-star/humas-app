// Uji RLS nyata untuk sistem kontrol penerjunan, lewat API Supabase dengan akun dummy.
// Prasyarat: schema.sql, migrasi-monitoring.sql, migrasi-penerjunan.sql, dummy-akun.sql, data-contoh-uji.sql.
// Jalankan: node supabase/tests/uji-api-penerjunan.mjs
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
  if (!j.access_token) return null;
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
const patch = (a, tabel, id, isi) => rest(a, `${tabel}?id=eq.${id}`, { method: 'PATCH', headers: REP, body: JSON.stringify(isi) });
const hariIni = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();

const pem1 = await masuk('pem-uji');
const pem2 = await masuk('pem-uji2');
if (!pem1 || !pem2) { console.log('Akun dummy pem-uji/pem-uji2 tidak bisa login. Jalankan dummy-akun.sql dulu.'); process.exit(1); }

// (a) Visibilitas
let r = await rest(pem1, 'siswa?select=id,nama,tempat_id,kelas,bpjs&order=nama');
const nama1 = Array.isArray(r.body) ? r.body.map((x) => x.nama).join(',') : JSON.stringify(r.body);
cek('guru 1 melihat tepat murid miliknya (A, A2)', nama1 === 'Siswa Contoh A,Siswa Contoh A2', r.s + ' ' + nama1);
const A = r.body && r.body.find((x) => x.nama === 'Siswa Contoh A');
r = await rest(pem2, 'siswa?select=id,nama,tempat_id');
const B = r.body && r.body[0];
cek('guru 2 melihat tepat 1 murid (B)', Array.isArray(r.body) && r.body.length === 1 && B.nama === 'Siswa Contoh B', JSON.stringify(r.body));
r = await rest(pem1, 'tempat_pkl?select=id,nama');
cek('guru 1 hanya melihat tempat muridnya', Array.isArray(r.body) && r.body.length === 1 && r.body[0].nama === 'PT Contoh Teknologi', JSON.stringify(r.body));
r = await rest(pem2, `tempat_pkl?id=eq.${A.tempat_id}&select=id`);
cek('guru 2 tidak melihat tempat milik murid guru 1', kosong(r), JSON.stringify(r.body));

// (b) Guru mengisi kolom kontrol
const sebelum = (await rest(pem1, `siswa?id=eq.${A.id}&select=diperbarui_pada`)).body[0].diperbarui_pada;
r = await patch(pem1, 'siswa', A.id, { status_pkl: 'Sudah mulai PKL', buku_jurnal: 'Sudah', kendala: 'Uji kendala', tgl_mulai_pkl: '2026-11-23', mou: 'Belum' });
cek('guru mengisi kolom kontrol muridnya', r.s === 200 && r.body.length === 1 && r.body[0].status_pkl === 'Sudah mulai PKL', r.s + JSON.stringify(r.body));
cek('diperbarui_pada maju & diperbarui_oleh = guru', r.body[0] && new Date(r.body[0].diperbarui_pada) >= new Date(sebelum) && r.body[0].diperbarui_oleh === pem1.uid, JSON.stringify(r.body));

// (c) Kolom milik panitia/identitas
const terlarang = [
  ['bpjs', { bpjs: 'Terdaftar' }], ['kelas', { kelas: 'XII PALSU' }], ['nama', { nama: 'Palsu' }],
  ['prodi', { prodi: 'DKV' }], ['tempat_id', { tempat_id: null }], ['pembimbing_id', { pembimbing_id: pem2.uid }]
];
for (const [k, isi] of terlarang) {
  r = await patch(pem1, 'siswa', A.id, isi);
  cek('guru DITOLAK mengubah ' + k, ditolak(r), r.s + JSON.stringify(r.body));
}
r = await rest(pem1, `siswa?id=eq.${A.id}&select=nama,kelas,prodi,tempat_id,pembimbing_id,bpjs`);
const x = r.body[0];
cek('identitas, tempat, penugasan, BPJS tetap utuh', x.nama === 'Siswa Contoh A' && x.kelas === A.kelas && x.tempat_id === A.tempat_id && x.pembimbing_id === pem1.uid && x.bpjs === A.bpjs, JSON.stringify(x));

// (d) Guru lain
r = await patch(pem2, 'siswa', A.id, { status_pkl: 'Pindah tempat' });
cek('guru 2 DITOLAK mengubah murid guru 1', ditolak(r), r.s + JSON.stringify(r.body));

// (e) Nilai di luar daftar
for (const [label, isi] of [['status_pkl Selesai', { status_pkl: 'Selesai' }], ['mou x', { mou: 'x' }],
  ['buku_jurnal Mungkin', { buku_jurnal: 'Mungkin' }], ['penyerahan_resmi x', { penyerahan_resmi: 'x' }],
  ['ba x', { ba: 'x' }], ['tanggal bukan tanggal', { tgl_mulai_pkl: 'bukan-tanggal' }]]) {
  r = await patch(pem1, 'siswa', A.id, isi);
  cek('nilai tak sah DITOLAK: ' + label, ditolak(r), r.s + JSON.stringify(r.body));
}

// (f) Tambah/hapus murid
r = await rest(pem1, 'siswa', { method: 'POST', headers: REP, body: JSON.stringify({ nama: 'Siluman', kelas: 'XII RPL', pembimbing_id: pem1.uid }) });
cek('guru DITOLAK menambah murid', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(pem1, `siswa?id=eq.${A.id}`, { method: 'DELETE', headers: REP });
cek('guru DITOLAK menghapus murid', ditolak(r), r.s + JSON.stringify(r.body));

// (g) Kejadian
const kej = { tanggal: hariIni, siswa_id: A.id, pembimbing_id: pem1.uid, kejadian: 'Uji kejadian <b>x</b>', tindakan: 'Dihubungi', butuh_bantuan: true };
r = await rest(pem1, 'log_kejadian', { method: 'POST', headers: REP, body: JSON.stringify(kej) });
cek('guru mencatat kejadian untuk muridnya (status Proses)', r.s === 201 && r.body[0] && r.body[0].status === 'Proses', r.s + JSON.stringify(r.body));
const K1 = r.body && r.body[0];
r = await rest(pem1, 'log_kejadian', { method: 'POST', headers: REP, body: JSON.stringify({ ...kej, siswa_id: B.id }) });
cek('guru DITOLAK mencatat kejadian murid guru lain', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(pem1, 'log_kejadian', { method: 'POST', headers: REP, body: JSON.stringify({ ...kej, status: 'Selesai' }) });
cek('guru DITOLAK membuat kejadian berstatus Selesai', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(pem1, 'log_kejadian', { method: 'POST', headers: REP, body: JSON.stringify({ ...kej, tanggal: '2999-01-01' }) });
cek('kejadian bertanggal masa depan DITOLAK', ditolak(r), r.s + JSON.stringify(r.body));
r = await patch(pem1, 'log_kejadian', K1.id, { tanggapan_panitia: 'Saya sendiri' });
cek('guru DITOLAK mengisi tanggapan_panitia', ditolak(r), r.s + JSON.stringify(r.body));
r = await patch(pem1, 'log_kejadian', K1.id, { status: 'Selesai' });
cek('guru DITOLAK mengubah status kejadian', ditolak(r), r.s + JSON.stringify(r.body));
r = await patch(pem1, 'log_kejadian', K1.id, { siswa_id: B.id });
cek('siswa_id kejadian tidak bisa dialihkan', ditolak(r), r.s + JSON.stringify(r.body));
r = await patch(pem1, 'log_kejadian', K1.id, { tindakan: 'Sudah dikunjungi' });
cek('guru memperbaiki tindakan kejadiannya', r.s === 200 && r.body.length === 1 && r.body[0].tindakan === 'Sudah dikunjungi', r.s + JSON.stringify(r.body));
r = await rest(pem2, `log_kejadian?id=eq.${K1.id}&select=id`);
cek('guru 2 tidak melihat kejadian itu', kosong(r), JSON.stringify(r.body));
r = await patch(pem2, 'log_kejadian', K1.id, { tindakan: 'dibajak' });
cek('guru 2 DITOLAK mengubah kejadian itu', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(pem1, `log_kejadian?id=eq.${K1.id}`, { method: 'DELETE', headers: REP });
cek('guru DITOLAK menghapus kejadian', ditolak(r), r.s + JSON.stringify(r.body));

// (h) Tempat PKL hanya admin
r = await rest(pem1, 'tempat_pkl', { method: 'POST', headers: REP, body: JSON.stringify({ nama: 'Tempat Siluman' }) });
cek('guru DITOLAK menambah tempat PKL', ditolak(r), r.s + JSON.stringify(r.body));
r = await patch(pem1, 'tempat_pkl', A.tempat_id, { nama: 'Diganti Guru' });
cek('guru DITOLAK mengubah tempat PKL', ditolak(r), r.s + JSON.stringify(r.body));
r = await rest(pem1, `tempat_pkl?id=eq.${A.tempat_id}`, { method: 'DELETE', headers: REP });
cek('guru DITOLAK menghapus tempat PKL', ditolak(r), r.s + JSON.stringify(r.body));

// (i) Anon
for (const t of ['tempat_pkl', 'log_kejadian', 'siswa']) {
  r = await rest(null, `${t}?select=id`);
  cek(`anon tidak melihat ${t}`, ditolak(r), r.s + JSON.stringify(r.body));
}

// (j) Panitia (admin) — dilewati bila akun admin-uji belum ada
const adm = await masuk('admin-uji');
if (!adm) {
  console.log('LEWAT : akun admin-uji belum ada (jalankan dummy-akun.sql terbaru) — uji panitia dilewati');
} else {
  r = await rest(adm, 'siswa?select=id,nama');
  cek('panitia melihat semua murid (>= 3)', Array.isArray(r.body) && r.body.length >= 3, JSON.stringify(r.body));
  r = await patch(adm, 'siswa', A.id, { bpjs: 'Terdaftar' });
  cek('panitia mengisi BPJS', r.s === 200 && r.body.length === 1 && r.body[0].bpjs === 'Terdaftar', r.s + JSON.stringify(r.body));
  r = await patch(adm, 'siswa', A.id, { bpjs: 'Belum - proses Dukcapil' });
  cek('panitia mengubah BPJS lagi', r.s === 200 && r.body[0].bpjs === 'Belum - proses Dukcapil', r.s + JSON.stringify(r.body));
  r = await patch(adm, 'log_kejadian', K1.id, { tanggapan_panitia: 'Ditangani panitia', status: 'Selesai' });
  cek('panitia menanggapi dan menutup kejadian', r.s === 200 && r.body[0].status === 'Selesai' && r.body[0].tanggapan_panitia === 'Ditangani panitia', r.s + JSON.stringify(r.body));
  r = await rest(adm, 'tempat_pkl', { method: 'POST', headers: REP, body: JSON.stringify({ nama: 'Tempat Uji Panitia' }) });
  cek('panitia menambah tempat PKL', r.s === 201 && r.body[0], r.s + JSON.stringify(r.body));
  if (r.body && r.body[0]) {
    r = await rest(adm, `tempat_pkl?id=eq.${r.body[0].id}`, { method: 'DELETE', headers: REP });
    cek('panitia menghapus tempat uji', r.s === 200 && r.body.length === 1, r.s + JSON.stringify(r.body));
  }
  r = await rest(pem1, `siswa?id=eq.${A.id}&select=bpjs`);
  cek('guru bisa MELIHAT BPJS yang diisi panitia', r.body[0].bpjs === 'Belum - proses Dukcapil', JSON.stringify(r.body));
  await patch(adm, 'siswa', A.id, { bpjs: null });
}

console.log(gagal ? `\n${gagal} GAGAL` : '\nSEMUA LULUS');
process.exit(gagal ? 1 : 0);
