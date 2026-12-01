/* ==========================================================================
   Tabel kontrol murid (/PKL/pembimbing/tabel/) — window.PKLTabel
   Bergaya spreadsheet: satu baris per murid, dilihat semua pembimbing dan panitia.
   Hanya pembimbing murid itu yang bisa mengubah selnya (sel lain berupa teks biasa);
   pengaman sebenarnya adalah RLS + pemicu siswa_kontrol di database, bukan halaman ini.
   Bagian murni (bolehUbah, saring, hitung) juga bisa dimuat Node untuk uji (tests/pkl-tabel.test.js).
   Semua teks dari database masuk lewat textContent.
   Butuh (di browser): pkl-auth.js, pkl-data.js, pkl-kontrol.js, pkl-kepala.js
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

  function isi(v) { return String(v == null ? '' : v).trim(); }

  /** Hanya pembimbing yang id-nya = pembimbing murid itu. Panitia dan pembimbing lain hanya melihat. */
  function bolehUbah(baris, profil) {
    return !!(baris && profil && profil.peran === 'pembimbing' && profil.id && baris.pembimbing_id === profil.id);
  }

  /**
   * Menyaring baris. opsi: { kata, saya (true = hanya murid milik profil), profil }.
   * Pencarian teks biasa (bukan regex) pada nama, kelas, pembimbing, dan tempat.
   */
  function saring(daftar, opsi) {
    var o = opsi || {};
    var q = isi(o.kata).toLowerCase();
    return (daftar || []).filter(function (b) {
      if (o.saya && !(o.profil && b.pembimbing_id === o.profil.id)) return false;
      if (!q) return true;
      return [b.nama, b.kelas, b.pembimbing_nama, b.tempat_nama].some(function (x) { return String(x || '').toLowerCase().indexOf(q) !== -1; });
    });
  }

  /** { total, milikSaya } untuk keterangan di atas tabel. */
  function hitung(daftar, profil) {
    var r = { total: 0, milikSaya: 0 };
    (daftar || []).forEach(function (b) {
      r.total++;
      if (profil && b.pembimbing_id === profil.id && profil.peran === 'pembimbing') r.milikSaya++;
    });
    return r;
  }

  function tglId(iso) { var a = String(iso || '').split('-'); return a.length === 3 ? a[2] + '/' + a[1] + '/' + a[0] : ''; }

  var api = { KOLOM: KOLOM, bolehUbah: bolehUbah, saring: saring, hitung: hitung, tglId: tglId };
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
  function galat(pesan) { if (pesan) $('memuat').hidden = true; $('galat').textContent = pesan || ''; $('galat').hidden = !pesan; }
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

  function gambar() {
    var daftar = saring(baris, { kata: $('cari').value, saya: $('saring').value === 'saya', profil: profilSaya });
    var t = $('tabel-kontrol');
    t.textContent = '';
    var cap = el('caption', 'sr-only', 'Tabel kontrol penerjunan murid PKL');
    t.appendChild(cap);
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
      var r = el('tr', milik ? 'tabel__saya' : null);
      KOLOM.forEach(function (k) {
        var td = el('td', k.tetap ? 'tabel__tetap' : null);
        if (k.k === 'nama') {
          td.appendChild(el('strong', null, b.nama));
          if (milik) td.appendChild(el('span', 'tag tag--ok tabel__tanda', 'Murid saya'));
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

    var n = hitung(baris, profilSaya);
    $('ringkas').textContent = 'Menampilkan ' + daftar.length + ' dari ' + n.total + ' murid' +
      (profilSaya.peran === 'pembimbing' ? ' · ' + n.milikSaya + ' murid bimbingan Anda' : '') + '.';
    $('kosong').hidden = daftar.length > 0;
    $('tabel-bungkus').hidden = daftar.length === 0;
  }

  function mulai(profil) {
    profilSaya = profil;
    var pembimbing = profil.peran === 'pembimbing';
    $('petunjuk').textContent = pembimbing
      ? 'Semua murid ditampilkan. Anda hanya bisa mengubah baris murid bimbingan Anda (berlatar hijau); perubahan langsung tersimpan.'
      : 'Anda masuk sebagai panitia: tabel ini hanya untuk dilihat. Perubahan dilakukan oleh pembimbing masing-masing murid.';
    if (!pembimbing) {
      $('saring').value = 'semua';
      $('saring-wadah').hidden = true;
    }
    return root.PKLData.tabelKontrol().then(function (data) {
      baris = data;
      $('memuat').hidden = true;
      $('isi-halaman').hidden = false;
      gambar();
    });
  }

  $('cari').addEventListener('input', gambar);
  $('saring').addEventListener('change', gambar);

  root.PKLAuth.wajibPeran(['pembimbing', 'admin']).then(function (profil) {
    root.PKLKepala.pasang(profil);
    return mulai(profil);
  }).catch(function (err) {
    galat(err && /migrasi-tabel/.test(err.message) ? err.message : 'Tabel belum bisa dimuat. Periksa koneksi Anda lalu muat ulang halaman.');
  });

  return api;
});
