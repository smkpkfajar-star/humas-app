/* ==========================================================================
   Akses data layanan PKL — window.PKLData (butuh pkl/auth.js)
   Pembatasan siapa boleh apa dijaga RLS di server; di sini hanya memanggil
   dan menerjemahkan galat. Pembaruan yang ditolak RLS "diam-diam" (0 baris)
   diubah menjadi Error berpesan jelas.
   ========================================================================== */
(function (root) {
  'use strict';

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

  /* ---------- Skema terpadu: baris baru diterjemahkan oleh pkl/bentuk.js ---------- */
  function B() { return root.PKLBentuk; }
  var PILIH_PENEMPATAN = '*, keanggotaan_kelas!inner(murid(id, nama, nis, jurusan), kelas!inner(id, nama, jurusan, tahun_ajaran!inner(aktif)))';
  var AKTIF = 'keanggotaan_kelas.kelas.tahun_ajaran.aktif';
  var KOLOM_TEMPAT = '*';
  var KOLOM_KUNJUNGAN = '*';
  var KOLOM_KEJADIAN = 'id, tanggal, penempatan_id, guru_id, kejadian, tindakan, butuh_bantuan, status, tanggapan_panitia, dibuat_pada, diubah_pada';
  var HALAMAN = 1000;
  var ID_PER_KUERI = 60;

  /**
   * Penempatan PKL tahun ajaran aktif. Guru hanya mendapat murid bimbingannya: sebagai wali kelas ia juga
   * boleh membaca penempatan lain di kelasnya, tetapi itu bukan bimbingannya.
   */
  async function kueriPenempatan(saring) {
    var saya = await root.PKLAuth.profil();
    var q = c().from('pkl_penempatan').select(PILIH_PENEMPATAN).eq(AKTIF, true);
    if (!saya || saya.peran !== 'admin') q = q.eq('guru_id', saya ? saya.id : await uid());
    return cek(await (saring ? saring(q) : q));
  }

  /** Semua baris `tabel` untuk daftar id penempatan; dipecah agar alamat dan batas 1000 baris tidak terlampaui. */
  async function menurutPenempatan(tabel, kolom, ids, urut) {
    var hasil = [];
    for (var i = 0; i < ids.length; i += ID_PER_KUERI) {
      var kelompokId = ids.slice(i, i + ID_PER_KUERI);
      for (var dari = 0; ; dari += HALAMAN) {
        var baris = cek(await urut(c().from(tabel).select(kolom).in('penempatan_id', kelompokId)).range(dari, dari + HALAMAN - 1)) || [];
        hasil = hasil.concat(baris);
        if (baris.length < HALAMAN) break;
      }
    }
    return hasil;
  }

  function urutKunjungan(q) {
    return q.order('tanggal', { ascending: false }).order('dibuat_pada', { ascending: false });
  }
  function urutKejadian(q) { return q.order('tanggal', { ascending: false }); }

  async function kunjunganUntuk(ids) { return (await menurutPenempatan('pkl_kunjungan', KOLOM_KUNJUNGAN, ids, urutKunjungan)).map(B().kunjungan); }
  async function kejadianUntuk(ids) { return (await menurutPenempatan('pkl_kejadian', KOLOM_KEJADIAN, ids, urutKejadian)).map(B().kejadian); }

  function urutMurid(a, b) {
    return String(a.kelas).localeCompare(String(b.kelas), 'id', { numeric: true }) || String(a.nama).localeCompare(String(b.nama), 'id');
  }

  /**
   * Memuat masa PKL, batas kunjungan, dan jadwal tiap kelas lalu menerapkannya ke PKLMonitor/PKLKontrol.
   * Mengembalikan periode yang paling umum, atau null bila belum ada kelas PKL.
   */
  async function muatPeriode() {
    var peta = await dariCache('periode', ambilPeriode, false);
    peta = peta || {};
    var umum = B().periodeUmum(peta);
    if (root.PKLMonitor) root.PKLMonitor.aturPeriodeKelas(peta);
    if (root.PKLKontrol) root.PKLKontrol.aturPeriodeKelas(peta);
    if (!umum) return null;
    if (root.PKLMonitor) root.PKLMonitor.aturPeriode({ mulai: umum.mulai, selesai: umum.selesai, maks: umum.maks_kunjungan, jadwal: jadwalDari(umum) });
    if (root.PKLKontrol) root.PKLKontrol.aturPeriode({ mulai: umum.mulai, selesai: umum.selesai });
    return umum;
  }

  /** Baris periode (+ jadwal_monitoring: [{urutan, mulai, selesai}]) -> { penerjunan, penarikan, monitoring: {urutan: rentang} }. */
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
    var r = await c().from('program_kelas')
      .select('kelas_id, mulai, selesai, pengaturan, program!inner(kode), kelas!inner(tahun_ajaran!inner(aktif))')
      .eq('program.kode', 'pkl').eq('aktif', true).eq('kelas.tahun_ajaran.aktif', true);
    if (r.error || !r.data || !r.data.length) return null;
    var jm = await c().from('pkl_jadwal').select('kelas_id, urutan, mulai, selesai').order('urutan');
    return B().periodePerKelas(r.data, jm.error ? [] : jm.data);
  }

  /* ---------- Foto bukti kunjungan (Storage privat 'pkl-bukti') ---------- */
  var BUKET_BUKTI = 'pkl-bukti';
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
    if (error && error.code === '23514' && /kuota|masa PKL|menjalankan PKL|penerjunan|penarikan|monitoring/i.test(m)) return m;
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
    var murid = ((await kueriPenempatan()) || []).map(B().murid).sort(urutMurid);
    if (!murid.length) return [];
    var ids = murid.map(function (m) { return m.id; });
    /* tiga permintaan berjalan bersamaan (bukan berurutan) agar halaman lebih cepat */
    var hasil = await Promise.all([c().from('pkl_tempat').select(KOLOM_TEMPAT), kunjunganUntuk(ids), kejadianUntuk(ids)]);
    var petaTempat = {};
    (cek(hasil[0]) || []).forEach(function (t) { petaTempat[t.id] = t; });
    var petaKun = kelompok(hasil[1]);
    var petaKej = kelompok(hasil[2]);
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
          .map(function (x) { return { id: x.murid.id, nama: x.murid.nama, kelas: x.murid.kelas, kelas_id: x.murid.kelas_id, pembimbing_id: x.murid.pembimbing_id, kunjungan: (x.kunjungan || []).map(function (k) { return { id: k.id, siswa_id: k.siswa_id, tanggal: k.tanggal, jenis: k.jenis }; }) }; })
          .sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama)); });
        return { murid: item.murid, tempat: item.tempat, kunjungan: item.kunjungan || [], kejadian: item.kejadian || [], temanSatuTempat: teman };
      }
    } catch (e) { /* cache rusak: lanjut ke jaringan */ }
    var baris = await kueriPenempatan(function (q) { return q.eq('id', id).maybeSingle(); });
    if (!baris) return null;
    var murid = B().murid(baris);
    var tempat = null;
    var teman = [];
    if (murid.tempat_id) {
      tempat = cek(await c().from('pkl_tempat').select(KOLOM_TEMPAT).eq('id', murid.tempat_id).maybeSingle());
      teman = ((await kueriPenempatan(function (q) { return q.eq('tempat_id', murid.tempat_id).neq('id', id); })) || []).map(B().murid).sort(urutMurid);
      if (teman.length) {
        /* kunjungan teman satu tempat untuk memeriksa kuota sebelum menyimpan */
        var petaTm = kelompok(await kunjunganUntuk(teman.map(function (t) { return t.id; })));
        teman = teman.map(function (t) { return { id: t.id, nama: t.nama, kelas: t.kelas, kelas_id: t.kelas_id, pembimbing_id: t.pembimbing_id, kunjungan: petaTm[t.id] || [] }; });
      }
    }
    var kun = await kunjunganUntuk([id]);
    var kej = await kejadianUntuk([id]);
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
    return panggil('pkl_tabel_kontrol', 'Tabel belum aktif. Pasang skema database terbaru di Supabase.');
  }

  async function panggil(fungsi, pesanBelumAda) {
    var r = await c().rpc(fungsi);
    if (r.error) {
      if (/schema cache/i.test(r.error.message || '')) throw new Error(pesanBelumAda);
      throw new Error(r.error.message);
    }
    return (r.data || []).map(B().barisRpc);
  }

  /**
   * Progres PKL murid: HANYA tahap penerjunan, monitoring, dan penarikan (tanpa catatan kunjungan).
   * Pembimbing: murid bimbingannya + murid kelas yang ia walasi; admin: semua. Dijaga fungsi database progres_pkl().
   */
  async function progresPkl(opsi) {
    return dariCache('progres', ambilProgresPkl, opsi && opsi.segar);
  }
  async function ambilProgresPkl() {
    return panggil('pkl_progres', 'Progres belum aktif. Pasang skema database terbaru di Supabase.');
  }

  /**
   * Wali kelas: berkas (status PKL, jurnal, MoU, BA), catatan pembimbing, dan catatan wali kelas
   * untuk murid di kelas yang diwalasi. Tidak di-cache: catatan bisa baru saja diubah.
   */
  async function berkasWalas() {
    return panggil('pkl_berkas_walas', 'Fitur berkas & catatan wali kelas belum aktif. Jalankan supabase/skema/11-pkl-walas.sql di Supabase.');
  }

  /** Wali kelas menyimpan catatannya untuk satu murid (id penempatan). -> waktu simpan (ISO). */
  async function simpanCatatanWalas(penempatanId, catatan) {
    var r = await c().rpc('pkl_simpan_catatan_walas', { p_penempatan: penempatanId, p_catatan: String(catatan == null ? '' : catatan) });
    if (r.error) {
      var m = r.error.message || '';
      if (/schema cache/i.test(m)) throw new Error('Fitur catatan wali kelas belum aktif. Hubungi Humas.');
      if (r.error.code === '42501') throw new Error('Hanya wali kelas murid ini yang boleh menulis catatan.');
      if (r.error.code === '22001') throw new Error('Catatan paling panjang 2000 karakter.');
      throw new Error('Catatan belum bisa disimpan. Periksa koneksi lalu coba lagi.');
    }
    return r.data;
  }

  /** Wali kelas mengubah status PKL satu murid (id penempatan); '' = kosongkan. -> waktu simpan (ISO). */
  async function simpanStatusWalas(penempatanId, status) {
    var r = await c().rpc('pkl_simpan_status_walas', { p_penempatan: penempatanId, p_status: String(status == null ? '' : status) });
    if (r.error) {
      var m = r.error.message || '';
      if (/schema cache/i.test(m)) throw new Error('Fitur ubah status oleh wali kelas belum aktif. Jalankan ulang supabase/skema/11-pkl-walas.sql di Supabase.');
      if (r.error.code === '42501') throw new Error('Hanya wali kelas murid ini yang boleh mengubah status PKL.');
      if (r.error.code === '23514') throw new Error('Pilihan status belum dikenal database. Jalankan ulang supabase/skema/11-pkl-walas.sql di Supabase.');
      throw new Error('Status belum bisa disimpan. Periksa koneksi lalu coba lagi.');
    }
    buangCache('siswa');
    return r.data;
  }

  /**
   * Kelas tahun ajaran aktif yang diwalasi pengguna (kelas.wali_id).
   * -> ['XII RPL 1', ...]; kosong bila bukan wali kelas.
   */
  async function kelasWalasSaya(opsi) {
    return dariCache('walas', ambilKelasWalas, opsi && opsi.segar);
  }
  async function ambilKelasWalas() {
    var r = await c().from('kelas').select('nama, tahun_ajaran!inner(aktif)').eq('wali_id', await uid()).eq('tahun_ajaran.aktif', true).order('nama');
    if (r.error) throw new Error(r.error.message);
    return (r.data || []).map(function (x) { return x.nama; });
  }

  /** Guru: simpan kolom kontrol (hanya kolom milik guru yang diterima server). */
  async function simpanKontrol(siswaId, nilai) {
    var r = await c().from('pkl_penempatan').update(nilai).eq('id', siswaId).select(PILIH_PENEMPATAN);
    if (r.error) throw new Error(pesanData(r.error, 'data murid'));
    if (!r.data.length) throw new Error('Data murid tidak dapat diubah.');
    await Promise.all([buangCache('tabel'), buangCache('bimbingan')]);
    return B().murid(r.data[0]);
  }

  /** Guru melengkapi data tempat PKL (alamat, kontak, pendamping) tempat muridnya. */
  async function simpanTempat(id, nilai) {
    var r = await c().from('pkl_tempat').update(nilai).eq('id', id).select(KOLOM_TEMPAT);
    if (r.error) throw new Error(pesanData(r.error, 'data tempat'));
    if (!r.data.length) throw new Error('Data tempat tidak dapat diubah.');
    await buangCache('bimbingan');
    return r.data[0];
  }

  /** Tambah (tanpa kejadianId) atau perbarui kejadian milik guru. */
  async function simpanKejadian(siswaId, nilai, kejadianId) {
    var r;
    if (kejadianId) {
      r = await c().from('pkl_kejadian').update(B().kejadianKeDb(nilai)).eq('id', kejadianId).select(KOLOM_KEJADIAN);
      if (r.error) throw new Error(pesanData(r.error, 'kejadian'));
      if (!r.data.length) throw new Error('Kejadian tidak dapat diubah.');
      await buangCache('bimbingan');
      return B().kejadian(r.data[0]);
    }
    var baris = B().kejadianKeDb(Object.assign({}, nilai, { siswa_id: siswaId, pembimbing_id: await uid() }));
    r = await c().from('pkl_kejadian').insert(baris).select(KOLOM_KEJADIAN);
    if (r.error) throw new Error(pesanData(r.error, 'kejadian'));
    await buangCache('bimbingan');
    return B().kejadian(r.data[0]);
  }

  /** Tambah (tanpa kunjunganId) atau perbarui kunjungan; mengembalikan barisnya. */
  async function simpanKunjungan(siswaId, nilai, kunjunganId) {
    var r;
    if (kunjunganId) {
      r = await c().from('pkl_kunjungan').update(B().kunjunganKeDb(nilai)).eq('id', kunjunganId).select(KOLOM_KUNJUNGAN);
      if (r.error) throw new Error(pesanData(r.error, 'kunjungan'));
      if (!r.data.length) throw new Error('Kunjungan tidak dapat diubah.');
    } else {
      var baris = B().kunjunganKeDb(Object.assign({}, nilai, { siswa_id: siswaId, pembimbing_id: await uid() }));
      r = await c().from('pkl_kunjungan').insert(baris).select(KOLOM_KUNJUNGAN);
      if (r.error) throw new Error(pesanData(r.error, 'kunjungan'));
    }
    await Promise.all([buangCache('progres'), buangCache('bimbingan')]);
    return B().kunjungan(r.data[0]);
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
    var baris = ids.map(function (sid) { return B().kunjunganKeDb(Object.assign({}, nilai, { siswa_id: sid, pembimbing_id: peta ? peta[sid] : pembimbing })); });
    var r = await c().from('pkl_kunjungan').insert(baris).select('id');
    if (r.error) throw new Error(pesanData(r.error, 'kunjungan'));
    await Promise.all([buangCache('progres'), buangCache('bimbingan')]);
    return r.data.length;
  }

  /* Alur laporan siswa (disembunyikan) belum dipindahkan ke skema terpadu. */
  async function belumTersedia() { throw new Error('Fitur laporan siswa belum tersedia.'); }

  root.PKLData = {
    daftarSiswaBimbingan: daftarSiswaBimbingan, daftarSiswaBimbinganLama: belumTersedia,
    simpanTempat: simpanTempat, muatPeriode: muatPeriode, unggahBukti: unggahBukti, urlBukti: urlBukti, ambilSiswa: ambilSiswa, tabelKontrol: tabelKontrol, progresPkl: progresPkl, berkasWalas: berkasWalas, simpanCatatanWalas: simpanCatatanWalas, simpanStatusWalas: simpanStatusWalas, kelasWalasSaya: kelasWalasSaya, waktuCache: waktuCache, buangCache: buangCache, simpanKontrol: simpanKontrol, simpanKejadian: simpanKejadian,
    simpanKunjungan: simpanKunjungan, simpanKunjunganBanyak: simpanKunjunganBanyak, ambilLaporan: belumTersedia,
    tambahCatatan: belumTersedia, ubahStatus: belumTersedia, urlBerkas: belumTersedia,
    kirimLaporan: belumTersedia, punyaPembimbing: belumTersedia, statusLaporanSaya: belumTersedia
  };
})(window);
