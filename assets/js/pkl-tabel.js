/* ==========================================================================
   Tabel kontrol murid (/PKL/pembimbing/tabel/) — window.PKLTabel
   Bergaya spreadsheet: satu baris per murid. Pembimbing hanya melihat dan mengubah murid
   bimbingannya sendiri; panitia (admin) melihat semua murid tetapi hanya untuk dilihat.
   Pembatasan sebenarnya dijaga database (fungsi tabel_kontrol, RLS, pemicu siswa_kontrol),
   bukan halaman ini.
   Bagian murni (bolehUbah, saring, opsi*, hitung) juga bisa dimuat Node untuk uji (tests/pkl-tabel.test.js).
   Semua teks dari database masuk lewat textContent.
   Butuh (di browser): pkl-auth.js, pkl-data.js, pkl-kontrol.js, pkl-saring.js, pkl-kepala.js
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLTabel = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  /* Urutan kolom. ubah: true = kolom kontrol milik pembimbing (nama kolom sama dengan KOLOM_GURU). */
  var KOLOM = [
    { k: 'nama', label: 'Nama', tetap: true },
    { k: 'kelas', label: 'Kelas' },
    { k: 'pembimbing_nama', label: 'Pembimbing' },
    { k: 'tempat_nama', label: 'Tempat PKL' },
    { k: 'buku_jurnal', label: 'Buku jurnal', ubah: true },
    { k: 'tgl_ambil_jurnal', label: 'Tgl ambil jurnal', ubah: true },
    { k: 'status_pkl', label: 'Status PKL', ubah: true },
    { k: 'tgl_mulai_pkl', label: 'Tgl mulai PKL', ubah: true },
    { k: 'penyerahan_resmi', label: 'Penyerahan resmi', ubah: true },
    { k: 'tgl_penyerahan', label: 'Tgl penyerahan', ubah: true },
    { k: 'mou', label: 'MoU', ubah: true },
    { k: 'ba', label: 'BA', ubah: true },
    { k: 'bpjs', label: 'BPJS (panitia)' },
    { k: 'kendala', label: 'Kendala', ubah: true },
    { k: 'tindak_lanjut', label: 'Tindak lanjut', ubah: true }
  ];

  /* Penyaring "perlu ditindak": menjawab "murid mana yang harus saya urus dulu". */
  var OPSI_TINDAK = [
    { nilai: 'belum-lengkap', label: 'Data kontrol belum lengkap' },
    { nilai: 'kendala', label: 'Kendala belum ditindaklanjuti' },
    { nilai: 'bpjs', label: 'BPJS belum terdaftar' },
    { nilai: 'belum-mulai', label: 'Belum mulai PKL / status kosong' }
  ];
  var STATUS_KOSONG = '__kosong';

  /* Penolong bersama (pkl-saring.js). Di browser harus dimuat sebelum berkas ini. */
  var S = root.PKLSaring || (typeof require === 'function' ? require('./pkl-saring.js') : null);
  var isi = S.isi;
  function kontrol() { return root.PKLKontrol || (typeof require === 'function' ? require('./pkl-kontrol.js') : null); }

  /** Hanya pembimbing yang id-nya = pembimbing murid itu. Panitia dan pembimbing lain hanya melihat. */
  function bolehUbah(baris, profil) {
    return !!(baris && profil && profil.peran === 'pembimbing' && profil.id && baris.pembimbing_id === profil.id);
  }

  function cocokTindak(b, jenis) {
    var K = kontrol();
    if (jenis === 'belum-lengkap') return K.kontrolBelumLengkap(b).length > 0;
    if (jenis === 'kendala') return !!isi(b.kendala) && !isi(b.tindak_lanjut);
    if (jenis === 'bpjs') return K.BPJS_BELUM.indexOf(isi(b.bpjs)) !== -1;
    if (jenis === 'belum-mulai') return K.BELUM_MULAI.indexOf(isi(b.status_pkl)) !== -1;
    return true;
  }

  /**
   * Menyaring baris; semua syarat yang diisi harus cocok (DAN).
   * opsi: { kata, kelas, status (nilai status_pkl atau STATUS_KOSONG), tindak (salah satu OPSI_TINDAK), pembimbing (id) }.
   * Kata dicari sebagai teks biasa (bukan regex) pada nama, kelas, pembimbing, dan tempat.
   */
  function saring(daftar, opsi) {
    var o = opsi || {};
    return (daftar || []).filter(function (b) {
      if (o.kelas && isi(b.kelas) !== o.kelas) return false;
      if (o.status === STATUS_KOSONG ? isi(b.status_pkl) !== '' : (o.status && isi(b.status_pkl) !== o.status)) return false;
      if (o.pembimbing && b.pembimbing_id !== o.pembimbing) return false;
      if (o.tindak && !cocokTindak(b, o.tindak)) return false;
      return S.cocokKata(o.kata, [b.nama, b.kelas, b.pembimbing_nama, b.tempat_nama]);
    });
  }

  /** true bila ada syarat saring yang aktif (untuk tombol "Atur ulang"). */
  function adaSaring(opsi) {
    var o = opsi || {};
    return !!(isi(o.kata) || o.kelas || o.status || o.tindak || o.pembimbing);
  }

  var tglId = S.tglId;
  var opsiKelas = S.opsiKelas;
  var opsiPembimbing = S.opsiPembimbing;

  var api = {
    KOLOM: KOLOM, OPSI_TINDAK: OPSI_TINDAK, STATUS_KOSONG: STATUS_KOSONG, bolehUbah: bolehUbah, saring: saring,
    opsiKelas: opsiKelas, opsiPembimbing: opsiPembimbing, adaSaring: adaSaring, tglId: tglId
  };
  if (typeof document === 'undefined') return api;

  /* ---------- Tampilan (hanya di browser) ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var profilSaya = null;
  var baris = [];
  var timerOk = {};

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function galat(pesan) {
    if (pesan) { $('memuat').hidden = true; $('petunjuk').textContent = ''; }
    $('galat').textContent = pesan || '';
    $('galat').hidden = !pesan;
  }
  function kabar(pesan) { $('kabar').textContent = pesan || ''; $('kabar').hidden = !pesan; }

  function teksSel(b, k) {
    var v = b[k.k];
    if (v == null || v === '') return '';
    return /^tgl_/.test(k.k) ? tglId(v) : String(v);
  }

  /** Kontrol sel untuk baris milik pembimbing yang sedang masuk. */
  function kontrolSel(b, k) {
    var def = root.PKLKontrol.KOLOM_GURU[k.k];
    var c;
    if (def.jenis === 'opsi') {
      c = el('select', 'sel');
      var kosong = el('option', null, '—');
      kosong.value = '';
      c.appendChild(kosong);
      root.PKLKontrol.OPSI[def.opsi].forEach(function (o) { var opt = el('option', null, o); opt.value = o; c.appendChild(opt); });
    } else if (def.jenis === 'tanggal') {
      c = el('input', 'sel');
      c.type = 'date';
    } else {
      c = el('textarea', 'sel sel--teks');
      c.rows = 2;
      c.maxLength = def.maks;
    }
    c.value = b[k.k] == null ? '' : b[k.k];
    c.setAttribute('aria-label', def.nama + ' — ' + b.nama);
    c.addEventListener('change', function () { simpan(b, k, c); });
    return c;
  }

  function tandai(c, status) {
    c.classList.remove('sel--simpan', 'sel--ok', 'sel--galat');
    if (status) c.classList.add('sel--' + status);
    c.disabled = status === 'simpan';
  }

  function simpan(b, k, c) {
    var cek = root.PKLKontrol.validasiSel(k.k, c.value);
    var semula = b[k.k] == null ? '' : b[k.k];
    if (!cek.ok) {
      c.value = semula;
      tandai(c, 'galat');
      kabar('');
      galat(cek.galat);
      return;
    }
    galat('');
    tandai(c, 'simpan');
    var isiBaru = {};
    isiBaru[k.k] = cek.nilai;
    root.PKLData.simpanKontrol(b.id, isiBaru).then(function (baru) {
      b[k.k] = baru[k.k];
      b.diperbarui_pada = baru.diperbarui_pada;
      c.value = b[k.k] == null ? '' : b[k.k];
      tandai(c, 'ok');
      kabar('Tersimpan: ' + root.PKLKontrol.KOLOM_GURU[k.k].nama + ' — ' + b.nama + '.');
      clearTimeout(timerOk[b.id + k.k]);
      timerOk[b.id + k.k] = setTimeout(function () { c.classList.remove('sel--ok'); }, 1800);
    }).catch(function (err) {
      c.value = semula;
      tandai(c, 'galat');
      kabar('');
      galat(err && err.message ? err.message : 'Data belum bisa disimpan. Periksa koneksi lalu coba lagi.');
    });
  }

  function syaratSaring() {
    return {
      kata: $('cari').value, kelas: $('f-kelas').value, status: $('f-status').value,
      tindak: $('f-tindak').value, pembimbing: $('f-pembimbing').value
    };
  }

  function gambar() {
    var syarat = syaratSaring();
    var daftar = saring(baris, syarat);
    var t = $('tabel-kontrol');
    t.textContent = '';
    t.appendChild(el('caption', 'sr-only', 'Tabel kontrol penerjunan murid PKL'));
    var kepala = el('thead');
    var tr = el('tr');
    KOLOM.forEach(function (k) {
      var th = el('th', k.tetap ? 'tabel__tetap' : null, k.label);
      th.scope = 'col';
      tr.appendChild(th);
    });
    kepala.appendChild(tr);
    t.appendChild(kepala);

    var badan = el('tbody');
    daftar.forEach(function (b) {
      var milik = bolehUbah(b, profilSaya);
      var r = el('tr');
      KOLOM.forEach(function (k) {
        var td = el('td', k.tetap ? 'tabel__tetap' : null);
        if (k.k === 'nama') {
          td.appendChild(el('strong', null, b.nama));
        } else if (k.ubah && milik) {
          td.className = 'tabel__sel';
          td.appendChild(kontrolSel(b, k));
        } else {
          var teks = teksSel(b, k);
          td.appendChild(teks ? document.createTextNode(teks) : el('span', 'tabel__kosong', '—'));
        }
        r.appendChild(td);
      });
      badan.appendChild(r);
    });
    t.appendChild(badan);

    var milikSendiri = profilSaya.peran === 'pembimbing';
    $('ringkas').textContent = 'Menampilkan ' + daftar.length + ' dari ' + baris.length + (milikSendiri ? ' murid bimbingan Anda.' : ' murid.');
    $('kosong').hidden = daftar.length > 0 || !baris.length;
    $('tabel-bungkus').hidden = daftar.length === 0;
    var aktif = S.hitungAktif(syarat);
    $('f-reset').disabled = aktif === 0;
    $('f-reset').textContent = aktif ? 'Atur ulang (' + aktif + ')' : 'Atur ulang';
  }

  /** Mengisi ulang pilihan (selain "Semua …" di urutan pertama) dan mempertahankan pilihan yang masih ada. */
  function isiPilihan(select, daftar) {
    var lama = select.value;
    while (select.options.length > 1) select.remove(1);
    daftar.forEach(function (o) { var opt = el('option', null, o.label); opt.value = o.nilai; select.appendChild(opt); });
    if ([].some.call(select.options, function (o) { return o.value === lama; })) select.value = lama;
  }

  function siapkanSaring() {
    isiPilihan($('f-kelas'), opsiKelas(baris).map(function (k) { return { nilai: k, label: k }; }));
    var K = root.PKLKontrol;
    isiPilihan($('f-status'), K.OPSI.status_pkl.map(function (s) { return { nilai: s, label: s }; })
      .concat([{ nilai: STATUS_KOSONG, label: 'Belum diisi' }]));
    isiPilihan($('f-tindak'), OPSI_TINDAK);
    if (profilSaya.peran === 'admin') {
      isiPilihan($('f-pembimbing'), opsiPembimbing(baris).map(function (p) { return { nilai: p.id, label: p.nama }; }));
    } else {
      $('f-pembimbing-wadah').hidden = true;
    }
  }

  function jamTeks(ms) {
    try { return new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  }
  function tampilWaktu() {
    root.PKLData.waktuCache('tabel').then(function (ms) { $('diperbarui').textContent = ms ? 'Diperbarui ' + jamTeks(ms) : ''; });
  }

  function aturUlang() {
    ['cari', 'f-kelas', 'f-status', 'f-tindak', 'f-pembimbing'].forEach(function (id) { $(id).value = ''; });
    gambar();
    $('cari').focus();
  }

  function mulai(profil) {
    profilSaya = profil;
    var pembimbing = profil.peran === 'pembimbing';
    $('petunjuk').textContent = pembimbing
      ? 'Murid bimbingan Anda. Perubahan pada sel langsung tersimpan; gunakan penyaring untuk menemukan murid yang perlu diurus.'
      : 'Anda masuk sebagai panitia: semua murid, hanya untuk dilihat. Perubahan dilakukan oleh pembimbing masing-masing murid.';
    return root.PKLData.tabelKontrol().then(function (data) {
      baris = data;
      $('memuat').hidden = true;
      $('isi-halaman').hidden = false;
      if (!baris.length) {
        $('kosong-awal').hidden = false;
        $('saring-area').hidden = true;
        $('ringkas').hidden = true;
        $('tabel-bungkus').hidden = true;
        return;
      }
      siapkanSaring();
      gambar();
      tampilWaktu();
    });
  }

  /** Muat ulang dari Supabase atas permintaan pengguna (data biasanya diambil sekali per sesi dan disimpan di cache). */
  function muatUlang() {
    var tombol = $('f-muat');
    tombol.disabled = true;
    tombol.textContent = 'Memuat…';
    $('galat').hidden = true;
    root.PKLData.tabelKontrol({ segar: true }).then(function (data) {
      baris = data;
      siapkanSaring();
      gambar();
      tampilWaktu();
    }).catch(function () {
      $('galat').textContent = 'Data belum bisa dimuat ulang. Periksa koneksi Anda, data yang tampil adalah data sebelumnya.';
      $('galat').hidden = false;
    }).then(function () { tombol.disabled = false; tombol.textContent = 'Muat ulang'; });
  }

  $('cari').addEventListener('input', gambar);
  ['f-kelas', 'f-status', 'f-tindak', 'f-pembimbing'].forEach(function (id) { $(id).addEventListener('change', gambar); });
  $('f-reset').addEventListener('click', aturUlang);
  $('f-muat').addEventListener('click', muatUlang);

  root.PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    root.PKLKepala.pasang(profil);
    return mulai(profil);
  }).catch(function (err) {
    galat(err && /migrasi-tabel/.test(err.message) ? err.message : 'Tabel belum bisa dimuat. Periksa koneksi Anda lalu muat ulang halaman.');
  });

  return api;
});
