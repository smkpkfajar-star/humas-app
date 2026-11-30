/* ==========================================================================
   Akses data layanan PKL — window.PKLData (butuh pkl-auth.js)
   Pembatasan siapa boleh apa dijaga RLS di server; di sini hanya memanggil
   dan menerjemahkan galat. Pembaruan yang ditolak RLS "diam-diam" (0 baris)
   diubah menjadi Error berpesan jelas.
   ========================================================================== */
(function (root) {
  'use strict';

  var DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  function c() { return root.PKLAuth.klien(); }
  function cek(r) { if (r.error) throw new Error(r.error.message); return r.data; }
  async function uid() {
    var r = await c().auth.getUser();
    if (r.error || !r.data.user) throw new Error('Sesi berakhir, silakan masuk lagi');
    return r.data.user.id;
  }

  /** DISIMPAN (alur laporan siswa, disembunyikan): siswa bimbingan beserta laporannya. */
  async function daftarSiswaBimbinganLama() {
    var bim = cek(await c().from('bimbingan').select('siswa_id'));
    var ids = bim.map(function (b) { return b.siswa_id; });
    if (!ids.length) return [];
    var siswa = cek(await c().from('profil').select('id, nama, nomor_induk, prodi').in('id', ids).order('nama'));
    var lap = cek(await c().from('laporan').select('id, siswa_id, status, dikirim_pada').in('siswa_id', ids));
    var peta = {};
    lap.forEach(function (l) { peta[l.siswa_id] = { id: l.id, status: l.status, dikirim_pada: l.dikirim_pada }; });
    return siswa.map(function (s) { return { siswa: s, laporan: peta[s.id] || null }; });
  }

  /* ---------- Monitoring kunjungan (siswa = data, bukan akun) ---------- */
  var KOLOM_SISWA = 'id, nis, nama, kelas, prodi, tempat_nama, tempat_alamat, tempat_kontak, tempat_pendamping, periode_mulai, periode_selesai';
  var KOLOM_KUNJUNGAN = 'id, siswa_id, pembimbing_id, tanggal, kehadiran, sikap, kesesuaian, catatan, tindak_lanjut, dibuat_pada, diubah_pada';

  function urutKunjungan(q) {
    return q.order('tanggal', { ascending: false }).order('dibuat_pada', { ascending: false });
  }

  /** Terjemahan galat basis data menjadi pesan yang bisa dibaca pengguna. */
  function pesanKunjungan(error) {
    var m = (error && error.message) || '';
    if (/masa depan/i.test(m)) return 'Tanggal kunjungan tidak boleh di masa depan.';
    if (error && (error.code === '42501' || /permission denied|row-level security/i.test(m))) {
      return 'Anda tidak berhak menyimpan kunjungan untuk siswa ini.';
    }
    if (error && error.code === '23514') return 'Isian tidak memenuhi aturan. Periksa kembali isian Anda.';
    return 'Kunjungan belum bisa disimpan. Periksa koneksi lalu coba lagi.';
  }

  /** Siswa bimbingan (urut nama) beserta kunjungannya (terbaru dulu). */
  async function daftarSiswaBimbingan() {
    var siswa = cek(await c().from('siswa').select(KOLOM_SISWA).order('nama'));
    if (!siswa.length) return [];
    var ids = siswa.map(function (s) { return s.id; });
    var kun = cek(await urutKunjungan(c().from('kunjungan').select(KOLOM_KUNJUNGAN).in('siswa_id', ids)));
    var peta = {};
    kun.forEach(function (k) { (peta[k.siswa_id] = peta[k.siswa_id] || []).push(k); });
    return siswa.map(function (s) { return { siswa: s, kunjungan: peta[s.id] || [] }; });
  }

  /** null bila siswa tidak ada atau bukan bimbingan pengguna ini. Id bukan UUID melempar Error. */
  async function ambilSiswa(id) {
    var siswa = cek(await c().from('siswa').select(KOLOM_SISWA).eq('id', id).maybeSingle());
    if (!siswa) return null;
    var kun = cek(await urutKunjungan(c().from('kunjungan').select(KOLOM_KUNJUNGAN).eq('siswa_id', id)));
    return { siswa: siswa, kunjungan: kun };
  }

  /** Tambah (tanpa kunjunganId) atau perbarui kunjungan; mengembalikan barisnya. */
  async function simpanKunjungan(siswaId, nilai, kunjunganId) {
    var r;
    if (kunjunganId) {
      r = await c().from('kunjungan').update(nilai).eq('id', kunjunganId).select(KOLOM_KUNJUNGAN);
      if (r.error) throw new Error(pesanKunjungan(r.error));
      if (!r.data.length) throw new Error('Kunjungan tidak dapat diubah.');
      return r.data[0];
    }
    var baris = Object.assign({}, nilai, { siswa_id: siswaId, pembimbing_id: await uid() });
    r = await c().from('kunjungan').insert(baris).select(KOLOM_KUNJUNGAN);
    if (r.error) throw new Error(pesanKunjungan(r.error));
    return r.data[0];
  }

  /** Mengembalikan null bila laporan tidak ada atau bukan bimbingan pengguna ini. */
  async function ambilLaporan(id) {
    var laporan = cek(await c().from('laporan').select('*').eq('id', id).maybeSingle());
    if (!laporan) return null;
    var siswa = cek(await c().from('profil').select('id, nama, nomor_induk, prodi').eq('id', laporan.siswa_id).maybeSingle());
    var catatan = cek(await c().from('catatan').select('id, isi, dibuat_pada').eq('laporan_id', id).order('dibuat_pada'));
    return { laporan: laporan, siswa: siswa, catatan: catatan };
  }

  async function tambahCatatan(laporanId, isi) {
    var teks = String(isi || '').trim();
    if (!teks) throw new Error('Catatan tidak boleh kosong');
    cek(await c().from('catatan').insert({ laporan_id: laporanId, pembimbing_id: await uid(), isi: teks }));
  }

  async function ubahStatus(laporanId, status) {
    if (status !== 'perlu_revisi' && status !== 'disetujui') throw new Error('Status tidak sah');
    var rows = cek(await c().from('laporan').update({ status: status }).eq('id', laporanId).select('id'));
    if (!rows.length) throw new Error('Status laporan ini tidak dapat diubah (mungkin sudah diperiksa).');
  }

  async function urlBerkas(filePath) {
    var r = await c().storage.from('laporan').createSignedUrl(filePath, 60);
    if (r.error) throw new Error('Berkas tidak dapat dibuka');
    return r.data.signedUrl;
  }

  /** Siswa: apakah sudah ditugaskan ke pembimbing? (baris bimbingan miliknya terlihat oleh RLS) */
  async function punyaPembimbing() {
    var rows = cek(await c().from('bimbingan').select('pembimbing_id').eq('siswa_id', await uid()));
    return rows.length > 0;
  }

  /** Siswa: status laporannya sendiri ('draf' | 'dikirim' | ...) atau null bila belum ada. */
  async function statusLaporanSaya() {
    var l = cek(await c().from('laporan').select('status').eq('siswa_id', await uid()).maybeSingle());
    return l ? l.status : null;
  }

  /** Siswa: unggah .docx lalu simpan/perbarui baris laporan berstatus "dikirim". */
  async function kirimLaporan(arg) {
    var id = await uid();
    var ada = cek(await c().from('laporan').select('id, status').eq('siswa_id', id).maybeSingle());
    if (ada && ada.status !== 'draf' && ada.status !== 'perlu_revisi') {
      throw new Error(ada.status === 'disetujui'
        ? 'Laporan sudah disetujui dan tidak dapat dikirim ulang.'
        : 'Laporan sudah dikirim dan sedang diperiksa pembimbing.');
    }
    var path = id + '/laporan.docx';
    var up = await c().storage.from('laporan').upload(path, arg.blob, { upsert: true, contentType: DOCX });
    if (up.error) throw new Error('Gagal mengunggah berkas: ' + up.error.message);
    if (ada) {
      var rows = cek(await c().from('laporan').update({ isi: arg.isi, status: 'dikirim', file_path: path })
        .eq('id', ada.id).select('id'));
      if (!rows.length) throw new Error('Laporan tidak dapat diperbarui.');
    } else {
      cek(await c().from('laporan').insert({ siswa_id: id, isi: arg.isi, status: 'dikirim', file_path: path,
        dikirim_pada: new Date().toISOString() }));
    }
  }

  root.PKLData = {
    daftarSiswaBimbingan: daftarSiswaBimbingan, daftarSiswaBimbinganLama: daftarSiswaBimbinganLama,
    ambilSiswa: ambilSiswa, simpanKunjungan: simpanKunjungan, ambilLaporan: ambilLaporan,
    tambahCatatan: tambahCatatan, ubahStatus: ubahStatus, urlBerkas: urlBerkas,
    kirimLaporan: kirimLaporan, punyaPembimbing: punyaPembimbing, statusLaporanSaya: statusLaporanSaya
  };
})(window);
