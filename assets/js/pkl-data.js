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

  /** Siswa bimbingan beserta laporannya (laporan = null bila belum mengirim). */
  async function daftarSiswaBimbingan() {
    var bim = cek(await c().from('bimbingan').select('siswa_id'));
    var ids = bim.map(function (b) { return b.siswa_id; });
    if (!ids.length) return [];
    var siswa = cek(await c().from('profil').select('id, nama, nomor_induk, prodi').in('id', ids).order('nama'));
    var lap = cek(await c().from('laporan').select('id, siswa_id, status, dikirim_pada').in('siswa_id', ids));
    var peta = {};
    lap.forEach(function (l) { peta[l.siswa_id] = { id: l.id, status: l.status, dikirim_pada: l.dikirim_pada }; });
    return siswa.map(function (s) { return { siswa: s, laporan: peta[s.id] || null }; });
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
    daftarSiswaBimbingan: daftarSiswaBimbingan, ambilLaporan: ambilLaporan,
    tambahCatatan: tambahCatatan, ubahStatus: ubahStatus, urlBerkas: urlBerkas,
    kirimLaporan: kirimLaporan, punyaPembimbing: punyaPembimbing, statusLaporanSaya: statusLaporanSaya
  };
})(window);
