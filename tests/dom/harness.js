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
    pkl_jadwal_monitoring: [],
    pkl_periode: [{ id: true, mulai: '2026-10-01', selesai: '2027-05-23', maks_kunjungan: 10, jadwal_penerjunan_mulai: null, jadwal_penerjunan_selesai: null, jadwal_penarikan_mulai: null, jadwal_penarikan_selesai: null }],
    tempat_tautan: [],
    audit_log: [
      { id: 1, waktu: '2026-12-01T03:00:00Z', pelaku: 'a1', pelaku_nama: 'Super Admin', aksi: 'UPDATE', tabel: 'siswa', baris_id: 's1', subjek: 'Andi', perubahan: { pembimbing_id: ['g2', 'g1'] }, data: null },
      { id: 2, waktu: '2026-12-02T03:00:00Z', pelaku: 'g1', pelaku_nama: 'Sumirah, S.Pd.', aksi: 'INSERT', tabel: 'kunjungan', baris_id: 'k2', subjek: 'Andi', perubahan: null, data: {} }
    ]
  };
  return keSkemaBaru(db);
}

/* Data contoh ditulis ringkas (bentuk satu tabel murid), lalu dipecah ke tabel skema terpadu.
   Id penempatan = id contoh (s1..s5) agar skenario mudah dibaca. */
function keSkemaBaru(lama) {
  const KONTROL = ['buku_jurnal', 'tgl_ambil_jurnal', 'status_pkl', 'tgl_mulai_pkl', 'penyerahan_resmi', 'tgl_penyerahan', 'mou', 'ba', 'bpjs', 'kendala', 'tindak_lanjut'];
  const namaKelas = [...new Set(lama.siswa.map((s) => s.kelas))];
  const idKelas = (n) => 'kl' + (namaKelas.indexOf(n) + 1);
  const dariKunjungan = (k) => { const h = Object.assign({}, k, { penempatan_id: k.siswa_id, guru_id: k.pembimbing_id }); delete h.siswa_id; delete h.pembimbing_id; return h; };
  return {
    _id: lama._id,
    tahun_ajaran: [{ id: 'ta1', nama: '2026/2027', aktif: true }],
    akun: lama.profil.map((p) => ({ id: p.id, nama: p.nama, peran: p.peran === 'pembimbing' ? 'guru' : p.peran, nomor_induk: p.nomor_induk })),
    program: [{ id: 'pr-pkl', kode: 'pkl' }],
    kelas: namaKelas.map((n) => ({ id: idKelas(n), tahun_ajaran_id: 'ta1', tingkat: 12, nama: n, jurusan: n.split(' ')[1], wali_id: null })),
    program_kelas: namaKelas.map((n) => ({ program_id: 'pr-pkl', kelas_id: idKelas(n), aktif: true, mulai: '2026-10-01', selesai: '2027-05-23', pengaturan: { maks_kunjungan: 10 } })),
    pkl_jadwal: [],
    murid: lama.siswa.map((s) => ({ id: 'm-' + s.id, nama: s.nama, nis: s.nis, jurusan: s.prodi })),
    keanggotaan_kelas: lama.siswa.map((s) => ({ murid_id: 'm-' + s.id, kelas_id: idKelas(s.kelas) })),
    pkl_penempatan: lama.siswa.map((s) => {
      const p = { id: s.id, murid_id: 'm-' + s.id, kelas_id: idKelas(s.kelas), guru_id: s.pembimbing_id, tempat_id: s.tempat_id, diperbarui_pada: s.diperbarui_pada };
      KONTROL.forEach((k) => { p[k] = s[k]; });
      return p;
    }),
    pkl_tempat: lama.tempat_pkl,
    pkl_kunjungan: lama.kunjungan.map(dariKunjungan),
    pkl_kejadian: lama.log_kejadian.map(dariKunjungan),
    pkl_tempat_tautan: [],
    jejak_audit: [
      { id: 1, waktu: '2026-12-01T03:00:00Z', pelaku: 'a1', pelaku_nama: 'Super Admin', aksi: 'UPDATE', tabel: 'pkl_penempatan', baris_id: 's1', subjek: 'Andi', perubahan: { guru_id: ['g2', 'g1'] }, data: null },
      { id: 2, waktu: '2026-12-02T03:00:00Z', pelaku: 'g1', pelaku_nama: 'Sumirah, S.Pd.', aksi: 'INSERT', tabel: 'pkl_kunjungan', baris_id: 'k2', subjek: 'Andi', perubahan: null, data: {} }
    ]
  };
}

/* Penyematan relasi seperti yang diminta halaman lewat select(...). */
function sematkan(db, tabel, r) {
  const kelas = (id) => { const k = db.kelas.find((x) => x.id === id) || {}; return Object.assign({}, k, { tahun_ajaran: db.tahun_ajaran.find((t) => t.id === k.tahun_ajaran_id), program_kelas: db.program_kelas.filter((p) => p.kelas_id === id).map((p) => Object.assign({}, p, { program: db.program.find((q) => q.id === p.program_id) })) }); };
  const murid = (id) => db.murid.find((m) => m.id === id);
  if (tabel === 'pkl_penempatan') return Object.assign({}, r, { keanggotaan_kelas: { murid: murid(r.murid_id), kelas: kelas(r.kelas_id) } });
  if (tabel === 'keanggotaan_kelas') return Object.assign({}, r, { murid: murid(r.murid_id), kelas: kelas(r.kelas_id) });
  if (tabel === 'kelas') return kelas(r.id);
  if (tabel === 'program_kelas') return Object.assign({}, r, { program: db.program.find((p) => p.id === r.program_id), kelas: kelas(r.kelas_id) });
  return r;
}
const nilaiJalur = (r, jalur) => jalur.split('.').reduce((o, k) => (o == null ? o : o[k]), r);

function buatKlien(db, pengguna) {
  const penempatanTerbaca = (p) => {
    if (p.guru_id === pengguna.id) return true;
    const k = db.kelas.find((x) => x.id === p.kelas_id);
    return !!k && k.wali_id === pengguna.id;
  };
  const rls = (tabel, baris) => {
    if (pengguna.peran !== 'guru') return baris;
    if (tabel === 'pkl_penempatan') return baris.filter(penempatanTerbaca);
    if (tabel === 'pkl_kunjungan' || tabel === 'pkl_kejadian') return baris.filter((r) => { const p = db.pkl_penempatan.find((x) => x.id === r.penempatan_id); return p && penempatanTerbaca(p); });
    return baris;
  };
  function from(tabel) {
    db._from = db._from || {};
    db._from[tabel] = (db._from[tabel] || 0) + 1;
    const st = { op: 'select', filt: [], urut: [], payload: null, tunggal: false, batas: null, rentang: null };
    const q = {};
    q.select = () => q;
    q.eq = (k, v) => { st.filt.push((r) => String(nilaiJalur(r, k)) === String(v)); return q; };
    q.neq = (k, v) => { st.filt.push((r) => String(nilaiJalur(r, k)) !== String(v)); return q; };
    q.in = (k, a) => { st.filt.push((r) => a.map(String).includes(String(nilaiJalur(r, k)))); return q; };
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
      const semua = db[tabel] || (db[tabel] = []);
      if (st.op === 'insert') {
        const arr = Array.isArray(st.payload) ? st.payload : [st.payload];
        const baru = arr.map((p) => Object.assign({ id: db._id() }, p));
        baru.forEach((b) => semua.push(b));
        return { data: JSON.parse(JSON.stringify(baru)), error: null };
      }
      const pasangan = rls(tabel, semua).map((asli) => ({ asli, lengkap: sematkan(db, tabel, asli) })).filter((x) => st.filt.every((f) => f(x.lengkap)));
      let baris = pasangan.map((x) => x.asli);
      if (st.op === 'update') { baris.forEach((r) => Object.assign(r, st.payload)); return { data: JSON.parse(JSON.stringify(baris.map((r) => sematkan(db, tabel, r)))), error: null }; }
      if (st.op === 'delete') { baris.forEach((r) => semua.splice(semua.indexOf(r), 1)); return { data: JSON.parse(JSON.stringify(baris)), error: null }; }
      st.urut.slice().reverse().forEach(([k, naik]) => { baris = baris.slice().sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (naik ? 1 : -1)); });
      if (st.rentang) baris = baris.slice(st.rentang[0], st.rentang[1] + 1);
      if (st.batas != null) baris = baris.slice(0, st.batas);
      const salin = JSON.parse(JSON.stringify(baris.map((r) => sematkan(db, tabel, r))));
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
      const salin = (v) => ({ data: JSON.parse(JSON.stringify(v)), error: null });
      const milik = () => db.pkl_penempatan.filter((p) => pengguna.peran === 'admin' || (pengguna.peran === 'guru' && penempatanTerbaca(p)));
      const info = (p) => {
        const k = db.kelas.find((x) => x.id === p.kelas_id), m = db.murid.find((x) => x.id === p.murid_id);
        return { id: p.id, murid_id: p.murid_id, nama: m.nama, kelas: k.nama, jurusan: m.jurusan, guru_id: p.guru_id,
          guru_nama: (db.akun.find((a) => a.id === p.guru_id) || {}).nama || null,
          tempat_nama: (db.pkl_tempat.find((t) => t.id === p.tempat_id) || {}).nama || null, wali: k.wali_id === pengguna.id };
      };
      const urut = (a, b) => (a.kelas < b.kelas ? -1 : a.kelas > b.kelas ? 1 : a.nama < b.nama ? -1 : 1);
      if (fn === 'pkl_tautan_buat') {
        const t = { id: db._id(), tempat_id: args.p_tempat, token: 'TOKENUJI' + 'x'.repeat(24), kedaluwarsa: new Date(SEKARANG + args.p_hari * 86400000).toISOString(), dicabut: false, dipakai_pada: null, dibuat_pada: new Date().toISOString() };
        db.pkl_tempat_tautan.forEach((x) => { x.dicabut = true; });
        db.pkl_tempat_tautan.unshift(t);
        return { data: [{ token: t.token, kedaluwarsa: t.kedaluwarsa }], error: null };
      }
      if (fn === 'pkl_tautan_cabut') { db.pkl_tempat_tautan.forEach((x) => { x.dicabut = true; }); return { data: null, error: null }; }
      if (fn === 'pkl_tabel_kontrol') {
        return salin(db.pkl_penempatan.filter((p) => pengguna.peran === 'admin' || p.guru_id === pengguna.id).map((p) => Object.assign({}, p, info(p))).sort(urut));
      }
      if (fn === 'pkl_berkas_walas' && db._berkasBelumAda) return { data: null, error: { message: 'Could not find the function public.pkl_berkas_walas in the schema cache' } };
      if (fn === 'pkl_berkas_walas') {
        db.pkl_catatan_walas = db.pkl_catatan_walas || [];
        return salin(db.pkl_penempatan.filter((p) => pengguna.peran === 'admin' || (pengguna.peran === 'guru' && info(p).wali)).map((p) => {
          const kj = db.pkl_kunjungan.filter((k) => k.penempatan_id === p.id && ((k.catatan || '').trim() || (k.tindak_lanjut || '').trim()))
            .sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1))[0];
          const cw = db.pkl_catatan_walas.find((x) => x.penempatan_id === p.id);
          const i = info(p);
          return { id: p.id, nama: i.nama, kelas: i.kelas, guru_id: p.guru_id, guru_nama: i.guru_nama, tempat_nama: i.tempat_nama,
            status_pkl: p.status_pkl, buku_jurnal: p.buku_jurnal, mou: p.mou, ba: p.ba, bpjs: p.bpjs, kendala: p.kendala, tindak_lanjut: p.tindak_lanjut,
            kunjungan_tgl: kj ? kj.tanggal : null, kunjungan_jenis: kj ? kj.jenis : null, kunjungan_catatan: kj ? kj.catatan : null, kunjungan_tindak_lanjut: kj ? kj.tindak_lanjut : null,
            catatan_walas: cw ? cw.catatan : null, catatan_walas_pada: cw ? cw.diubah_pada : null };
        }).sort(urut));
      }
      if (fn === 'pkl_simpan_catatan_walas') {
        db.pkl_catatan_walas = db.pkl_catatan_walas || [];
        const p = db.pkl_penempatan.find((x) => x.id === args.p_penempatan);
        if (!p) return { data: null, error: { code: 'P0002', message: 'Murid tidak ditemukan' } };
        if (pengguna.peran !== 'guru' || !info(p).wali) return { data: null, error: { code: '42501', message: 'Hanya wali kelas' } };
        const waktu = new Date(SEKARANG).toISOString();
        const ada = db.pkl_catatan_walas.find((x) => x.penempatan_id === p.id);
        if (ada) Object.assign(ada, { catatan: args.p_catatan.trim(), diubah_pada: waktu });
        else db.pkl_catatan_walas.push({ penempatan_id: p.id, catatan: args.p_catatan.trim(), diubah_pada: waktu });
        return { data: waktu, error: null };
      }
      if (fn === 'pkl_simpan_status_walas') {
        const p = db.pkl_penempatan.find((x) => x.id === args.p_penempatan);
        if (!p) return { data: null, error: { code: 'P0002', message: 'Murid tidak ditemukan' } };
        if (pengguna.peran !== 'guru' || !info(p).wali) return { data: null, error: { code: '42501', message: 'Hanya wali kelas' } };
        p.status_pkl = args.p_status.trim() || null;
        return { data: new Date(SEKARANG).toISOString(), error: null };
      }
      if (fn === 'pkl_progres' && db._progresGagal) return { data: null, error: { message: 'Could not find the function public.pkl_progres in the schema cache' } };
      if (fn === 'pkl_progres') {
        return salin(milik().map((p) => {
          const kj = db.pkl_kunjungan.filter((k) => k.penempatan_id === p.id);
          const jenis = (j) => kj.filter((k) => k.jenis === j).map((k) => k.tanggal).sort();
          const i = info(p), bimbing = p.guru_id === pengguna.id;
          return Object.assign(i, {
            hubungan: pengguna.peran === 'admin' ? 'semua' : (bimbing && i.wali ? 'bimbingan+walas' : bimbing ? 'bimbingan' : 'walas'),
            penerjunan_tgl: jenis('penerjunan')[0] || null, monitoring_jumlah: jenis('monitoring').length,
            monitoring_terakhir: jenis('monitoring').slice(-1)[0] || null, monitoring_maks: 8, penarikan_tgl: jenis('penarikan').slice(-1)[0] || null
          });
        }).sort(urut));
      }
      if (fn === 'app_akun_buat') { db.akun.push({ id: db._id(), nama: args.p_nama, peran: args.p_peran, nomor_induk: args.p_nomor_induk }); return { data: 'baru', error: null }; }
      if (fn === 'pkl_pindah_pembimbing') {
        db.pkl_penempatan.filter((p) => args.p_murid_ids.includes(p.murid_id)).forEach((p) => { p.guru_id = args.p_guru; });
        return { data: args.p_murid_ids.length, error: null };
      }
      if (fn === 'pkl_pengaturan_simpan') {
        const kena = db.program_kelas.filter((p) => !args.p_kelas_id || p.kelas_id === args.p_kelas_id);
        kena.forEach((p) => {
          p.mulai = args.p_mulai; p.selesai = args.p_selesai;
          p.pengaturan = Object.assign({ maks_kunjungan: args.p_maks }, args.p_jadwal);
          db.pkl_jadwal = db.pkl_jadwal.filter((j) => j.kelas_id !== p.kelas_id).concat(args.p_monitoring.map((j) => Object.assign({ kelas_id: p.kelas_id }, j)));
        });
        return { data: kena.length, error: null };
      }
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
const PDF_LIB = ['public/assets/vendor/jspdf/jspdf.umd.min.js', 'public/assets/vendor/jspdf/jspdf.plugin.autotable.min.js', 'src/assets/js/pkl/laporan.js'];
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
