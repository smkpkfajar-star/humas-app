/* Harness uji DOM: menjalankan halaman PKL asli di jsdom dengan klien Supabase palsu di memori
   (tanpa jaringan, tanpa akun sungguhan). Dipakai oleh *.test.js di folder ini. */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..').replace(/\\/g, '/');
/* Waktu dibekukan agar uji tidak bergantung pada tanggal sebenarnya. */
const SEKARANG = Date.parse('2026-12-20T03:00:00Z');
const HARI_INI = '2026-12-20';

const hasil = [];
const cek = (nama, ok, info) => hasil.push([ok ? 'LOLOS' : 'GAGAL', nama, info === undefined ? '' : String(info).slice(0, 160)].join(' | '));
const tunda = (ms) => new Promise((r) => setTimeout(r, ms));
async function tunggu(kondisi, ms) {
  const akhir = Date.now() + (ms || 2500);
  while (Date.now() < akhir) { try { if (kondisi()) return true; } catch (e) { /* belum siap */ } await tunda(25); }
  return false;
}

/* ---------------- data palsu ---------------- */
function buatDb() {
  const idx = { n: 1000 };
  const db = {
    _id: () => 'id-' + (++idx.n),
    profil: [
      { id: 'a1', nama: 'Super Admin', peran: 'admin', nomor_induk: 'superadmin', prodi: null },
      { id: 'g1', nama: 'Sumirah, S.Pd.', peran: 'pembimbing', nomor_induk: 'sumirah', prodi: null },
      { id: 'g2', nama: 'Pak Budi', peran: 'pembimbing', nomor_induk: 'budi', prodi: null }
    ],
    tempat_pkl: [
      { id: 't1', nama: 'CV Maju', alamat: 'Jl. Kenanga 1', kontak: '081234567890', pendamping: 'Pak Joko', jabatan_pendamping: null, email: null, bidang_usaha: null, jam_kerja: null },
      { id: 't2', nama: 'PT Sinar', alamat: null, kontak: null, pendamping: null, jabatan_pendamping: null, email: null, bidang_usaha: null, jam_kerja: null },
      { id: 't3', nama: 'Bengkel Z', alamat: 'Jl. Z', kontak: '0274 123456', pendamping: 'Bu Y', jabatan_pendamping: null, email: null, bidang_usaha: null, jam_kerja: null }
    ],
    siswa: [
      { id: 's1', nama: 'Andi', kelas: 'XII RPL 1', prodi: 'RPL', nis: null, pembimbing_id: 'g1', tempat_id: 't1', buku_jurnal: 'Sudah', status_pkl: 'Sudah mulai PKL', mou: 'Sudah TTD dan kembali', ba: 'Sudah', bpjs: 'Terdaftar', kendala: null, tindak_lanjut: null, tgl_mulai_pkl: null, tgl_ambil_jurnal: null, penyerahan_resmi: null, tgl_penyerahan: null, diperbarui_pada: '2026-11-25T00:00:00Z' },
      { id: 's2', nama: 'Citra', kelas: 'XII RPL 2', prodi: 'RPL', nis: null, pembimbing_id: 'g1', tempat_id: 't1', buku_jurnal: null, status_pkl: null, mou: null, ba: null, bpjs: 'Belum terdaftar', kendala: 'Jarak jauh', tindak_lanjut: null, tgl_mulai_pkl: null, tgl_ambil_jurnal: null, penyerahan_resmi: null, tgl_penyerahan: null, diperbarui_pada: '2026-11-25T00:00:00Z' },
      { id: 's3', nama: 'Dewi', kelas: 'XII DKV 1', prodi: 'DKV', nis: null, pembimbing_id: 'g1', tempat_id: 't2', buku_jurnal: 'Belum', status_pkl: 'Sudah mulai PKL', mou: 'Belum', ba: 'Belum', bpjs: 'Terdaftar', kendala: null, tindak_lanjut: null, tgl_mulai_pkl: null, tgl_ambil_jurnal: null, penyerahan_resmi: null, tgl_penyerahan: null, diperbarui_pada: '2026-11-25T00:00:00Z' },
      { id: 's4', nama: 'Eko', kelas: 'XII TKR 1', prodi: 'TKR', nis: null, pembimbing_id: 'g2', tempat_id: 't3', buku_jurnal: 'Sudah', status_pkl: 'Sudah mulai PKL', mou: 'Sudah TTD dan kembali', ba: 'Sudah', bpjs: 'Terdaftar', kendala: null, tindak_lanjut: null, tgl_mulai_pkl: null, tgl_ambil_jurnal: null, penyerahan_resmi: null, tgl_penyerahan: null, diperbarui_pada: '2026-11-25T00:00:00Z' },
      { id: 's5', nama: 'Fani', kelas: 'XII TKR 2', prodi: 'TKR', nis: null, pembimbing_id: 'g2', tempat_id: null, buku_jurnal: null, status_pkl: null, mou: null, ba: null, bpjs: null, kendala: null, tindak_lanjut: null, tgl_mulai_pkl: null, tgl_ambil_jurnal: null, penyerahan_resmi: null, tgl_penyerahan: null, diperbarui_pada: '2026-11-25T00:00:00Z' }
    ],
    walas_kelas: [],
    kunjungan: [
      { id: 'k1', siswa_id: 's1', pembimbing_id: 'g1', tanggal: '2026-11-23', jenis: 'penerjunan', kehadiran: 'hadir', sikap: 3, kesesuaian: 3, catatan: '', tindak_lanjut: '', bukti_path: 'u/x.jpg', dibuat_pada: '2026-11-23T01:00:00Z', diubah_pada: '2026-11-23T01:00:00Z' },
      { id: 'k2', siswa_id: 's1', pembimbing_id: 'g1', tanggal: '2026-12-10', jenis: 'monitoring', kehadiran: 'hadir', sikap: 4, kesesuaian: 3, catatan: 'Baik', tindak_lanjut: '', bukti_path: null, dibuat_pada: '2026-12-10T01:00:00Z', diubah_pada: '2026-12-10T01:00:00Z' },
      { id: 'k3', siswa_id: 's2', pembimbing_id: 'g1', tanggal: '2026-11-23', jenis: 'penerjunan', kehadiran: 'hadir', sikap: 3, kesesuaian: 3, catatan: '', tindak_lanjut: '', bukti_path: null, dibuat_pada: '2026-11-23T01:00:00Z', diubah_pada: '2026-11-23T01:00:00Z' },
      { id: 'k4', siswa_id: 's4', pembimbing_id: 'g2', tanggal: '2026-11-23', jenis: 'penerjunan', kehadiran: 'hadir', sikap: 3, kesesuaian: 3, catatan: '', tindak_lanjut: '', bukti_path: null, dibuat_pada: '2026-11-23T01:00:00Z', diubah_pada: '2026-11-23T01:00:00Z' },
      { id: 'k5', siswa_id: 's4', pembimbing_id: 'g2', tanggal: '2026-12-20', jenis: 'penarikan', kehadiran: 'hadir', sikap: 3, kesesuaian: 3, catatan: '', tindak_lanjut: '', bukti_path: null, dibuat_pada: '2026-12-20T01:00:00Z', diubah_pada: '2026-12-20T01:00:00Z' }
    ],
    log_kejadian: [
      { id: 'j1', tanggal: '2026-11-25', siswa_id: 's2', pembimbing_id: 'g1', kejadian: 'Tempat PKL jauh dari rumah', tindakan: 'Koordinasi', butuh_bantuan: true, status: 'Proses', tanggapan_panitia: '', dibuat_pada: '2026-11-25T00:00:00Z', diubah_pada: '2026-11-25T00:00:00Z' },
      { id: 'j2', tanggal: '2026-11-26', siswa_id: 's1', pembimbing_id: 'g1', kejadian: 'Izin sakit', tindakan: '', butuh_bantuan: true, status: 'Selesai', tanggapan_panitia: 'Sudah ditangani', dibuat_pada: '2026-11-26T00:00:00Z', diubah_pada: '2026-11-27T00:00:00Z' }
    ],
    laporan: [], catatan: [], bimbingan: [],
    pkl_periode: [{ id: true, mulai: '2026-10-01', selesai: '2027-05-23', maks_kunjungan: 10, jadwal_penerjunan_mulai: null, jadwal_penerjunan_selesai: null, jadwal_monitoring_mulai: null, jadwal_monitoring_selesai: null, jadwal_penarikan_mulai: null, jadwal_penarikan_selesai: null }],
    tempat_tautan: [],
    audit_log: [
      { id: 1, waktu: '2026-12-01T03:00:00Z', pelaku: 'a1', pelaku_nama: 'Super Admin', aksi: 'UPDATE', tabel: 'siswa', baris_id: 's1', subjek: 'Andi', perubahan: { pembimbing_id: ['g2', 'g1'] }, data: null },
      { id: 2, waktu: '2026-12-02T03:00:00Z', pelaku: 'g1', pelaku_nama: 'Sumirah, S.Pd.', aksi: 'INSERT', tabel: 'kunjungan', baris_id: 'k2', subjek: 'Andi', perubahan: null, data: {} }
    ]
  };
  return db;
}

function buatKlien(db, pengguna) {
  const rls = (tabel, baris) => {
    if (pengguna.peran !== 'pembimbing') return baris;
    if (tabel === 'siswa') return baris.filter((r) => r.pembimbing_id === pengguna.id);
    if (tabel === 'walas_kelas') return baris.filter((r) => r.wali_id === pengguna.id);
    if (tabel === 'kunjungan' || tabel === 'log_kejadian') return baris.filter((r) => { const s = db.siswa.find((x) => x.id === r.siswa_id); return s && s.pembimbing_id === pengguna.id; });
    return baris;
  };
  const norm = (k) => String(k == null ? '' : k).trim().toLowerCase().replace(/\s+/g, ' ');   /* sama dengan norm_kelas di SQL */
  function from(tabel) {
    db._from = db._from || {};
    db._from[tabel] = (db._from[tabel] || 0) + 1;
    const st = { op: 'select', filt: [], urut: [], payload: null, tunggal: false, batas: null, rentang: null };
    const q = {};
    q.select = () => q;
    q.eq = (k, v) => { st.filt.push((r) => String(r[k]) === String(v)); return q; };
    q.neq = (k, v) => { st.filt.push((r) => String(r[k]) !== String(v)); return q; };
    q.in = (k, a) => { st.filt.push((r) => a.map(String).includes(String(r[k]))); return q; };
    q.like = (k, pola) => { const re = new RegExp('^' + String(pola).replace(/\*/g, '.*') + '$'); st.filt.push((r) => re.test(String(r[k]))); return q; };
    q.order = (k, o) => { st.urut.push([k, !(o && o.ascending === false)]); return q; };
    q.range = (a, b) => { st.rentang = [a, b]; return q; };
    q.limit = (n) => { st.batas = n; return q; };
    q.update = (p) => { st.op = 'update'; st.payload = p; return q; };
    q.insert = (p) => { st.op = 'insert'; st.payload = p; return q; };
    q.upsert = (p) => { st.op = 'upsert'; st.payload = p; return q; };
    q.delete = () => { st.op = 'delete'; return q; };
    q.maybeSingle = () => { st.tunggal = true; return q; };
    q.single = () => { st.tunggal = true; return q; };
    q.then = (ok, no) => Promise.resolve().then(jalan).then(ok, no);
    function jalan() {
      if (tabel === 'walas_kelas' && db._walasGagal) return { data: null, error: { message: 'relation "public.walas_kelas" does not exist', code: '42P01' } };
      const semua = db[tabel] || (db[tabel] = []);
      if (st.op === 'insert') {
        const arr = Array.isArray(st.payload) ? st.payload : [st.payload];
        const baru = arr.map((p) => Object.assign({ id: db._id() }, p));
        baru.forEach((b) => semua.push(b));
        return { data: JSON.parse(JSON.stringify(baru)), error: null };
      }
      if (st.op === 'upsert') {
        const kunci = st.payload.id !== undefined ? 'id' : 'kelas';
        const ada = semua.find((r) => r[kunci] === st.payload[kunci]);
        if (ada) Object.assign(ada, st.payload); else semua.push(Object.assign({ id: db._id() }, st.payload));
        return { data: JSON.parse(JSON.stringify([ada || semua[semua.length - 1]])), error: null };
      }
      let baris = rls(tabel, semua).filter((r) => st.filt.every((f) => f(r)));
      if (st.op === 'update') { baris.forEach((r) => Object.assign(r, st.payload)); return { data: JSON.parse(JSON.stringify(baris)), error: null }; }
      if (st.op === 'delete') { baris.forEach((r) => semua.splice(semua.indexOf(r), 1)); return { data: JSON.parse(JSON.stringify(baris)), error: null }; }
      st.urut.slice().reverse().forEach(([k, naik]) => { baris = baris.slice().sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (naik ? 1 : -1)); });
      if (st.rentang) baris = baris.slice(st.rentang[0], st.rentang[1] + 1);
      if (st.batas != null) baris = baris.slice(0, st.batas);
      const salin = JSON.parse(JSON.stringify(baris));
      return { data: st.tunggal ? (salin[0] || null) : salin, error: null };
    }
    return q;
  }
  return {
    from,
    auth: { getUser: async () => ({ data: { user: { id: pengguna.id } }, error: null }), getSession: async () => ({ data: { session: { user: { id: pengguna.id } } } }) },
    storage: { from: () => ({ upload: async () => ({ error: null }), createSignedUrl: async () => ({ data: { signedUrl: 'https://contoh/foto.jpg' }, error: null }) }) },
    rpc: async (fn, args) => {
      db._rpc = db._rpc || {};
      db._rpc[fn] = (db._rpc[fn] || 0) + 1;
      if (fn === 'tautan_dudi_buat') {
        const t = { id: db._id(), tempat_id: args.p_tempat, token: 'TOKENUJI' + 'x'.repeat(24), kedaluwarsa: new Date(SEKARANG + args.p_hari * 86400000).toISOString(), dicabut: false, dipakai_pada: null, dibuat_pada: new Date().toISOString() };
        db.tempat_tautan.forEach((x) => { x.dicabut = true; });
        db.tempat_tautan.unshift(t);
        return { data: [{ token: t.token, kedaluwarsa: t.kedaluwarsa }], error: null };
      }
      if (fn === 'tabel_kontrol') {
        if (pengguna.peran !== 'admin' && pengguna.peran !== 'pembimbing') return { data: [], error: null };
        const semua = db.siswa.filter((s) => pengguna.peran === 'admin' || s.pembimbing_id === pengguna.id).map((s) => Object.assign({}, s, {
          pembimbing_nama: (db.profil.find((p) => p.id === s.pembimbing_id) || {}).nama || null,
          tempat_nama: (db.tempat_pkl.find((t) => t.id === s.tempat_id) || {}).nama || null
        })).sort((a, b) => (a.kelas < b.kelas ? -1 : a.kelas > b.kelas ? 1 : a.nama < b.nama ? -1 : 1));
        return { data: JSON.parse(JSON.stringify(semua)), error: null };
      }
      if (fn === 'progres_pkl' && db._progresGagal) return { data: null, error: { message: 'Could not find the function public.progres_pkl in the schema cache' } };
      if (fn === 'progres_pkl') {
        if (pengguna.peran !== 'admin' && pengguna.peran !== 'pembimbing') return { data: [], error: null };
        const kelasWali = db.walas_kelas.filter((w) => w.wali_id === pengguna.id).map((w) => norm(w.kelas));
        const hasilProgres = db.siswa.filter((s) => pengguna.peran === 'admin' || s.pembimbing_id === pengguna.id || (norm(s.kelas) !== '' && kelasWali.includes(norm(s.kelas)))).map((s) => {
          const kj = db.kunjungan.filter((k) => k.siswa_id === s.id);
          const jenis = (j) => kj.filter((k) => k.jenis === j).map((k) => k.tanggal).sort();
          const bimbing = s.pembimbing_id === pengguna.id;
          const wali = norm(s.kelas) !== '' && kelasWali.includes(norm(s.kelas));
          return {
            id: s.id, nama: s.nama, kelas: s.kelas, prodi: s.prodi, pembimbing_id: s.pembimbing_id,
            pembimbing_nama: (db.profil.find((p) => p.id === s.pembimbing_id) || {}).nama || null,
            tempat_nama: (db.tempat_pkl.find((t) => t.id === s.tempat_id) || {}).nama || null,
            hubungan: pengguna.peran === 'admin' ? 'semua' : (bimbing && wali ? 'bimbingan+walas' : bimbing ? 'bimbingan' : 'walas'),
            penerjunan_tgl: jenis('penerjunan')[0] || null, monitoring_jumlah: jenis('monitoring').length,
            monitoring_terakhir: jenis('monitoring').slice(-1)[0] || null, monitoring_maks: 8, penarikan_tgl: jenis('penarikan').slice(-1)[0] || null
          };
        }).sort((a, b) => (a.kelas < b.kelas ? -1 : a.kelas > b.kelas ? 1 : a.nama < b.nama ? -1 : 1));
        return { data: JSON.parse(JSON.stringify(hasilProgres)), error: null };
      }
      if (fn === 'tautan_dudi_cabut') { db.tempat_tautan.forEach((x) => { x.dicabut = true; }); return { data: null, error: null }; }
      if (fn === 'admin_buat_akun') { db.profil.push({ id: db._id(), nama: args.p_nama, peran: args.p_peran, nomor_induk: args.p_username, prodi: null }); return { data: 'baru', error: null }; }
      return { data: null, error: null };
    }
  };
}

/* ---------------- membuka halaman ---------------- */
async function bukaHalaman({ file, url, skrip, pengguna, db }) {
  const galat = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => galat.push('jsdomError: ' + (e.detail && e.detail.message ? e.detail.message : e.message)));
  vc.on('error', (...a) => galat.push('console.error: ' + a.map(String).join(' ')));
  const html = fs.readFileSync(ROOT + '/' + file, 'utf8');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  const DateAsli = w.Date;
  class DateBeku extends DateAsli {
    constructor(...a) { if (a.length === 0) super(SEKARANG); else super(...a); }
    static now() { return SEKARANG; }
  }
  w.Date = DateBeku;
  w.addEventListener('error', (e) => galat.push('window.error: ' + e.message));
  w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); };
  w.scrollTo = () => {};
  w.HTMLCanvasElement.prototype.getContext = function () { return null; };   /* jsdom tanpa paket canvas (dipakai jsPDF saat dimuat) */
  w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {} }));
  w.URL.createObjectURL = () => 'blob:uji';
  w.URL.revokeObjectURL = () => {};
  w.print = () => { w._dicetak = true; };
  w.PKL_SUPABASE = { url: 'https://uji.supabase.co', anonKey: 'anon' };
  const klien = buatKlien(db, pengguna);
  w.supabase = { createClient: () => klien };
  w.PKLAuth = {
    klien: () => klien,
    wajibPeran: async (peran) => { const boleh = [].concat(peran); if (!boleh.includes(pengguna.peran)) throw new Error('peran tidak sesuai'); return pengguna; },
    profil: async () => pengguna,
    keluar: async () => { w._keluar = true; }
  };
  for (const s of skrip) w.eval(fs.readFileSync(ROOT + '/' + s, 'utf8') + '\n//# sourceURL=' + s);
  return { w, dom, galat, d: w.document, klien };
}

function ketik(w, el, nilai) { el.value = nilai; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); }
function klik(w, el) { el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })); }

/* ---------- PDF: pustaka dan pembaca isi (jsPDF menyimpan operator halaman sebelum dikompres) ---------- */
const PDF_LIB = ['assets/vendor/jspdf/jspdf.umd.min.js', 'assets/vendor/jspdf/jspdf.plugin.autotable.min.js', 'assets/js/pkl-laporan.js'];
/** Mengganti save() agar PDF tidak diunduh, tetapi ditangkap di w._pdf = { nama, doc, halaman, kepala }. */
function tangkapPdf(w) {
  w._pdf = null;
  w.jspdf.jsPDF.API.save = function (nama) {
    w._pdf = { nama, doc: this, halaman: this.getNumberOfPages(), kepala: Buffer.from(this.output('arraybuffer')).slice(0, 5).toString() };
    return this;
  };
}
function itemTeksPdf(doc, halaman) {
  const mentah = (doc.internal.pages[halaman] || []).join('\n');
  const item = [];
  const re = /\(((?:\\.|[^\\()])*)\)/g;
  let m;
  while ((m = re.exec(mentah))) item.push(m[1].replace(/\\([()\\])/g, '$1'));
  return item;
}
function semuaTeksPdf(doc) {
  let semua = [];
  for (let i = 1; i <= doc.getNumberOfPages(); i++) semua = semua.concat(itemTeksPdf(doc, i));
  return semua;
}

/** Seluruh teks PDF digabung jadi satu kalimat (sel yang panjang dipecah ke beberapa baris di PDF). */
function gabungTeksPdf(doc) { return semuaTeksPdf(doc).join(' ').replace(/\s+/g, ' '); }

module.exports = { gabungTeksPdf, ROOT, SEKARANG, HARI_INI, hasil, cek, tunggu, tunda, buatDb, bukaHalaman, ketik, klik, PDF_LIB, tangkapPdf, itemTeksPdf, semuaTeksPdf };
