/* ==========================================================================
   Akses data layanan PKL — window.PKLData (butuh pkl/auth.js)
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

  /* ---------- Cache sekali muat (pkl/cache.js): data yang sama tidak diminta ke Supabase berulang kali ---------- */
  var sedangMuat = {};

  /** Id akun dari sesi di browser (tanpa permintaan jaringan, berbeda dengan uid()). */
  async function idLokal() {
    var r = await c().auth.getSession();
    return r && r.data && r.data.session && r.data.session.user ? r.data.session.user.id : null;
  }

  /**
   * Mengembalikan data dari cache bila masih segar; kalau tidak, memanggil ambil() sekali lalu menyimpannya.
   * Dua pemanggil bersamaan berbagi satu permintaan. segar = true memaksa permintaan baru.
   */
  async function dariCache(nama, ambil, segar) {
    var id = await idLokal();
    if (!id || !root.PKLCache) return ambil();
    if (!segar) {
      var hit = root.PKLCache.baca(id, nama);
      if (hit) return hit.data;
    }
    var k = id + ':' + nama;
    if (!sedangMuat[k]) {
      var p = Promise.resolve().then(ambil).then(function (data) { if (data != null) root.PKLCache.tulis(id, nama, data); return data; });
      var bersih = function () { delete sedangMuat[k]; };
      p.then(bersih, bersih);
      sedangMuat[k] = p;
    }
    return sedangMuat[k];
  }

  /** Membuang cache satu jenis data (dipanggil setelah data itu berubah). Tidak pernah melempar galat. */
  async function buangCache(nama) {
    try {
      var id = await idLokal();
      if (id && root.PKLCache) root.PKLCache.hapus(id, nama);
    } catch (e) { /* abaikan */ }
  }

  /** Waktu (ms) data di cache terakhir diambil, atau null. Untuk tulisan "Diperbarui 10.42". */
  async function waktuCache(nama) {
    try {
      var id = await idLokal();
      var hit = id && root.PKLCache ? root.PKLCache.baca(id, nama) : null;
      return hit ? hit.waktu : null;
    } catch (e) { return null; }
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

  /* ---------- Kontrol penerjunan & monitoring (murid = data, bukan akun) ---------- */
  var KOLOM_MURID = 'id, nama, kelas, prodi, nis, pembimbing_id, tempat_id, buku_jurnal, tgl_ambil_jurnal, status_pkl, ' +
    'tgl_mulai_pkl, penyerahan_resmi, tgl_penyerahan, mou, ba, bpjs, kendala, tindak_lanjut, diperbarui_pada';
  var KOLOM_TEMPAT = '*'; /* semua kolom: juga isian tambahan DUDI bila migrasi sudah dijalankan */
  var KOLOM_KUNJUNGAN = '*'; /* semua kolom: juga bukti_path bila migrasi foto sudah dijalankan */
  var KOLOM_KEJADIAN = 'id, tanggal, siswa_id, pembimbing_id, kejadian, tindakan, butuh_bantuan, status, tanggapan_panitia, dibuat_pada, diubah_pada';

  function urutKunjungan(q) {
    return q.order('tanggal', { ascending: false }).order('dibuat_pada', { ascending: false });
  }

  /**
   * Memuat masa PKL dan batas kunjungan dari database lalu menerapkannya ke PKLMonitor/PKLKontrol.
   * Tanpa tabel/baris (migrasi belum dijalankan) dipakai nilai bawaan. Mengembalikan baris atau null.
   */
  async function muatPeriode() {
    var p = await dariCache('periode', ambilPeriode, false);
    if (!p) return null;
    if (root.PKLMonitor) root.PKLMonitor.aturPeriode({ mulai: p.mulai, selesai: p.selesai, maks: p.maks_kunjungan, jadwal: jadwalDari(p) });
    if (root.PKLKontrol) root.PKLKontrol.aturPeriode({ mulai: p.mulai, selesai: p.selesai });
    return p;
  }
  var KOLOM_JADWAL = 'jadwal_penerjunan_mulai, jadwal_penerjunan_selesai, jadwal_penarikan_mulai, jadwal_penarikan_selesai';

  /** Baris pkl_periode (+ jadwal_monitoring: [{urutan, mulai, selesai}]) -> { penerjunan, penarikan, monitoring: {urutan: rentang} }. */
  function jadwalDari(p) {
    var hasil = { monitoring: {} };
    ['penerjunan', 'penarikan'].forEach(function (j) {
      var m = p && p['jadwal_' + j + '_mulai'], s = p && p['jadwal_' + j + '_selesai'];
      hasil[j] = m && s ? { mulai: String(m), selesai: String(s) } : null;
    });
    ((p && p.jadwal_monitoring) || []).forEach(function (r) { hasil.monitoring[r.urutan] = { mulai: String(r.mulai), selesai: String(r.selesai) }; });
    return hasil;
  }

  async function ambilPeriode() {
    var r = await c().from('pkl_periode').select('mulai, selesai, maks_kunjungan, ' + KOLOM_JADWAL).limit(1);
    if (r.error) r = await c().from('pkl_periode').select('mulai, selesai, maks_kunjungan').limit(1); /* migrasi jadwal belum dijalankan */
    if (r.error || !r.data || !r.data.length) return null;
    var p = Object.assign({}, r.data[0]);
    var jm = await c().from('pkl_jadwal_monitoring').select('urutan, mulai, selesai').order('urutan');
    p.jadwal_monitoring = jm.error ? [] : (jm.data || []);
    return p;
  }

  /* ---------- Foto bukti kunjungan (Storage privat 'bukti-kunjungan') ---------- */
  var BUKET_BUKTI = 'bukti-kunjungan';
  var SISI_FOTO_MAKS = 1280;

  /** Mengecilkan foto (sisi terpanjang 1280px, JPEG) agar hemat kuota dan cepat terkirim. -> Promise<Blob> */
  function kecilkanFoto(file) {
    return new Promise(function (ok, gagal) {
      if (!file || !/^image\//.test(file.type)) { gagal(new Error('Berkas harus berupa foto.')); return; }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var skala = Math.min(1, SISI_FOTO_MAKS / Math.max(img.naturalWidth, img.naturalHeight));
        var kanvas = document.createElement('canvas');
        kanvas.width = Math.max(1, Math.round(img.naturalWidth * skala));
        kanvas.height = Math.max(1, Math.round(img.naturalHeight * skala));
        kanvas.getContext('2d').drawImage(img, 0, 0, kanvas.width, kanvas.height);
        kanvas.toBlob(function (b) { if (b) ok(b); else gagal(new Error('Foto tidak dapat diproses.')); }, 'image/jpeg', 0.8);
      };
      img.onerror = function () { URL.revokeObjectURL(url); gagal(new Error('Foto tidak dapat dibaca. Coba foto lain.')); };
      img.src = url;
    });
  }

  /** Mengunggah satu foto bukti ke folder milik pengguna. -> path di Storage */
  async function unggahBukti(file) {
    var blob = await kecilkanFoto(file);
    var path = (await uid()) + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
    var up = await c().storage.from(BUKET_BUKTI).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (up.error) throw new Error('Foto belum bisa diunggah. Hapus foto atau coba lagi.');
    return path;
  }

  /** Alamat sementara (1 jam) untuk melihat foto bukti. */
  async function urlBukti(path) {
    var r = await c().storage.from(BUKET_BUKTI).createSignedUrl(path, 3600);
    if (r.error || !r.data) throw new Error('Foto belum bisa dibuka.');
    return r.data.signedUrl;
  }

  /** Terjemahan galat basis data menjadi pesan yang bisa dibaca pengguna. */
  function pesanData(error, subjek) {
    var m = (error && error.message) || '';
    if (/masa depan/i.test(m)) return 'Tanggal tidak boleh di masa depan.';
    if (error && error.code === '23514' && /kuota|masa PKL|penerjunan|penarikan|monitoring/i.test(m)) return m;
    if (error && (error.code === '42501' || /permission denied|row-level security|hanya dapat diubah panitia|diisi panitia/i.test(m))) {
      return 'Anda tidak berhak mengubah ' + subjek + ' ini.';
    }
    if (error && error.code === '23514') return 'Isian tidak memenuhi aturan. Periksa kembali isian Anda.';
    return 'Data belum bisa disimpan. Periksa koneksi lalu coba lagi.';
  }

  /** Mengelompokkan baris per siswa_id (urutan baris dipertahankan). */
  function kelompok(baris) {
    var peta = {};
    baris.forEach(function (b) { (peta[b.siswa_id] = peta[b.siswa_id] || []).push(b); });
    return peta;
  }

  /**
   * Murid yang boleh dilihat pengguna (guru: muridnya; panitia: semua), urut kelas lalu nama.
   * Pembatasan dilakukan RLS, jadi kueri tanpa filter id.
   */
  async function daftarSiswaBimbingan(opsi) {
    return dariCache('bimbingan', ambilDaftarSiswaBimbingan, opsi && opsi.segar);
  }
  async function ambilDaftarSiswaBimbingan() {
    var murid = cek(await c().from('siswa').select(KOLOM_MURID).order('kelas').order('nama'));
    if (!murid.length) return [];
    /* tiga permintaan berjalan bersamaan (bukan berurutan) agar halaman lebih cepat */
    var hasil = await Promise.all([
      c().from('tempat_pkl').select(KOLOM_TEMPAT),
      urutKunjungan(c().from('kunjungan').select(KOLOM_KUNJUNGAN)),
      c().from('log_kejadian').select(KOLOM_KEJADIAN).order('tanggal', { ascending: false })
    ]);
    var tempat = cek(hasil[0]), kun = cek(hasil[1]), kej = cek(hasil[2]);
    var petaTempat = {};
    tempat.forEach(function (t) { petaTempat[t.id] = t; });
    var petaKun = kelompok(kun);
    var petaKej = kelompok(kej);
    return murid.map(function (m) {
      return { murid: m, tempat: (m.tempat_id && petaTempat[m.tempat_id]) || null, kunjungan: petaKun[m.id] || [], kejadian: petaKej[m.id] || [] };
    });
  }

  /** null bila murid tidak ada atau bukan milik pengguna ini. Id bukan UUID melempar Error. */
  async function ambilSiswa(id) {
    /* Sudah ada di daftar bimbingan (cache dari beranda)? Pakai itu, tanpa permintaan jaringan. */
    try {
      var uidLokal = await idLokal();
      var hit = uidLokal && root.PKLCache ? root.PKLCache.baca(uidLokal, 'bimbingan') : null;
      var daftar = hit && Array.isArray(hit.data) ? hit.data : null;
      var item = daftar ? daftar.filter(function (x) { return x.murid && x.murid.id === id; })[0] : null;
      if (item) {
        var teman = daftar.filter(function (x) { return x.murid.id !== id && item.murid.tempat_id && x.murid.tempat_id === item.murid.tempat_id; })
          .map(function (x) { return { id: x.murid.id, nama: x.murid.nama, kelas: x.murid.kelas, pembimbing_id: x.murid.pembimbing_id, kunjungan: (x.kunjungan || []).map(function (k) { return { id: k.id, siswa_id: k.siswa_id, tanggal: k.tanggal, jenis: k.jenis }; }) }; })
          .sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama)); });
        return { murid: item.murid, tempat: item.tempat, kunjungan: item.kunjungan || [], kejadian: item.kejadian || [], temanSatuTempat: teman };
      }
    } catch (e) { /* cache rusak: lanjut ke jaringan */ }
    var murid = cek(await c().from('siswa').select(KOLOM_MURID).eq('id', id).maybeSingle());
    if (!murid) return null;
    var tempat = null;
    var teman = [];
    if (murid.tempat_id) {
      tempat = cek(await c().from('tempat_pkl').select(KOLOM_TEMPAT).eq('id', murid.tempat_id).maybeSingle());
      teman = cek(await c().from('siswa').select('id, nama, kelas, pembimbing_id').eq('tempat_id', murid.tempat_id).neq('id', id).order('nama'));
      if (teman.length) {
        /* kunjungan teman satu tempat (yang terlihat oleh pengguna) untuk memeriksa kuota sebelum menyimpan */
        var ktm = cek(await c().from('kunjungan').select('id, siswa_id, tanggal, jenis').in('siswa_id', teman.map(function (t) { return t.id; })));
        var petaTm = kelompok(ktm);
        teman = teman.map(function (t) { return Object.assign({}, t, { kunjungan: petaTm[t.id] || [] }); });
      }
    }
    var kun = cek(await urutKunjungan(c().from('kunjungan').select(KOLOM_KUNJUNGAN).eq('siswa_id', id)));
    var kej = cek(await c().from('log_kejadian').select(KOLOM_KEJADIAN).eq('siswa_id', id).order('tanggal', { ascending: false }));
    return { murid: murid, tempat: tempat, kunjungan: kun, kejadian: kej, temanSatuTempat: teman };
  }

  /**
   * Semua murid untuk tabel kontrol (dilihat semua pembimbing dan panitia), urut kelas lalu nama.
   * Lewat fungsi database tabel_kontrol() yang hanya mengembalikan kolom kontrol; tabel siswa tidak dibuka.
   */
  async function tabelKontrol(opsi) {
    return dariCache('tabel', ambilTabelKontrol, opsi && opsi.segar);
  }
  async function ambilTabelKontrol() {
    var r = await c().rpc('tabel_kontrol');
    if (r.error) {
      if (/tabel_kontrol|schema cache/i.test(r.error.message || '')) throw new Error('Tabel belum aktif. Jalankan migrasi-tabel.sql di Supabase.');
      throw new Error(r.error.message);
    }
    return r.data || [];
  }

  /**
   * Progres PKL murid: HANYA tahap penerjunan, monitoring, dan penarikan (tanpa catatan kunjungan).
   * Pembimbing: murid bimbingannya + murid kelas yang ia walasi; admin: semua. Dijaga fungsi database progres_pkl().
   */
  async function progresPkl(opsi) {
    return dariCache('progres', ambilProgresPkl, opsi && opsi.segar);
  }
  async function ambilProgresPkl() {
    var r = await c().rpc('progres_pkl');
    if (r.error) {
      if (/progres_pkl|schema cache/i.test(r.error.message || '')) throw new Error('Progres belum aktif. Jalankan migrasi-walas.sql di Supabase.');
      throw new Error(r.error.message);
    }
    return r.data || [];
  }

  /**
   * Kelas yang diwalasi pengguna (penetapan superadmin), dari tabel walas_kelas: wali kelas hanya bisa membaca barisnya sendiri.
   * -> ['XII RPL 1', ...]; kosong bila bukan wali kelas. Galat (mis. migrasi belum dijalankan) dilempar.
   */
  async function kelasWalasSaya(opsi) {
    return dariCache('walas', ambilKelasWalas, opsi && opsi.segar);
  }
  async function ambilKelasWalas() {
    var r = await c().from('walas_kelas').select('kelas').order('kelas');
    if (r.error) throw new Error(r.error.message);
    return (r.data || []).map(function (x) { return x.kelas; });
  }

  /** Guru: simpan kolom kontrol (hanya kolom milik guru yang diterima server). */
  async function simpanKontrol(siswaId, nilai) {
    var r = await c().from('siswa').update(nilai).eq('id', siswaId).select(KOLOM_MURID);
    if (r.error) throw new Error(pesanData(r.error, 'data murid'));
    if (!r.data.length) throw new Error('Data murid tidak dapat diubah.');
    await Promise.all([buangCache('tabel'), buangCache('bimbingan')]);
    return r.data[0];
  }

  /** Guru melengkapi data tempat PKL (alamat, kontak, pendamping) tempat muridnya. */
  async function simpanTempat(id, nilai) {
    var r = await c().from('tempat_pkl').update(nilai).eq('id', id).select(KOLOM_TEMPAT);
    if (r.error) throw new Error(pesanData(r.error, 'data tempat'));
    if (!r.data.length) throw new Error('Data tempat tidak dapat diubah. Pastikan migrasi-tempat-guru.sql sudah dijalankan.');
    await buangCache('bimbingan');
    return r.data[0];
  }

  /** Tambah (tanpa kejadianId) atau perbarui kejadian milik guru. */
  async function simpanKejadian(siswaId, nilai, kejadianId) {
    var r;
    if (kejadianId) {
      r = await c().from('log_kejadian').update(nilai).eq('id', kejadianId).select(KOLOM_KEJADIAN);
      if (r.error) throw new Error(pesanData(r.error, 'kejadian'));
      if (!r.data.length) throw new Error('Kejadian tidak dapat diubah.');
      await buangCache('bimbingan');
      return r.data[0];
    }
    var baris = Object.assign({}, nilai, { siswa_id: siswaId, pembimbing_id: await uid() });
    r = await c().from('log_kejadian').insert(baris).select(KOLOM_KEJADIAN);
    if (r.error) throw new Error(pesanData(r.error, 'kejadian'));
    await buangCache('bimbingan');
    return r.data[0];
  }

  /** Tambah (tanpa kunjunganId) atau perbarui kunjungan; mengembalikan barisnya. */
  async function simpanKunjungan(siswaId, nilai, kunjunganId) {
    var r;
    if (kunjunganId) {
      r = await c().from('kunjungan').update(nilai).eq('id', kunjunganId).select(KOLOM_KUNJUNGAN);
      if (r.error) throw new Error(pesanData(r.error, 'kunjungan'));
      if (!r.data.length) throw new Error('Kunjungan tidak dapat diubah.');
      await Promise.all([buangCache('progres'), buangCache('bimbingan')]);
      return r.data[0];
    }
    var baris = Object.assign({}, nilai, { siswa_id: siswaId, pembimbing_id: await uid() });
    r = await c().from('kunjungan').insert(baris).select(KOLOM_KUNJUNGAN);
    if (r.error) throw new Error(pesanData(r.error, 'kunjungan'));
    await Promise.all([buangCache('progres'), buangCache('bimbingan')]);
    return r.data[0];
  }

  /**
   * Satu kunjungan dengan isi sama untuk beberapa murid (mis. satu tempat PKL).
   * Satu insert: bila salah satu ditolak, semuanya batal. Mengembalikan jumlah baris tersimpan.
   */
  async function simpanKunjunganBanyak(siswaIds, nilai, pembimbingPerSiswa) {
    var ids = (siswaIds || []).filter(function (id, i, a) { return id && a.indexOf(id) === i; });
    if (!ids.length) throw new Error('Pilih minimal satu murid.');
    var peta = pembimbingPerSiswa || null; /* admin: tiap kunjungan atas nama pembimbing murid itu */
    var pembimbing = peta ? null : await uid();
    var baris = ids.map(function (sid) { return Object.assign({}, nilai, { siswa_id: sid, pembimbing_id: peta ? peta[sid] : pembimbing }); });
    var r = await c().from('kunjungan').insert(baris).select('id');
    if (r.error) throw new Error(pesanData(r.error, 'kunjungan'));
    await Promise.all([buangCache('progres'), buangCache('bimbingan')]);
    return r.data.length;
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
    simpanTempat: simpanTempat, muatPeriode: muatPeriode, unggahBukti: unggahBukti, urlBukti: urlBukti, ambilSiswa: ambilSiswa, tabelKontrol: tabelKontrol, progresPkl: progresPkl, kelasWalasSaya: kelasWalasSaya, waktuCache: waktuCache, buangCache: buangCache, simpanKontrol: simpanKontrol, simpanKejadian: simpanKejadian,
    simpanKunjungan: simpanKunjungan, simpanKunjunganBanyak: simpanKunjunganBanyak, ambilLaporan: ambilLaporan,
    tambahCatatan: tambahCatatan, ubahStatus: ubahStatus, urlBerkas: urlBerkas,
    kirimLaporan: kirimLaporan, punyaPembimbing: punyaPembimbing, statusLaporanSaya: statusLaporanSaya
  };
})(window);
