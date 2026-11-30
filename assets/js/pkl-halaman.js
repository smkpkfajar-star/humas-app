/* ==========================================================================
   Pagination bersama — window.PKLHalaman
   Bagian murni (hitung, nomor, potong) juga bisa dimuat Node untuk diuji
   (tests/pkl-halaman.test.js). pasang() menggambar navigasi halaman ke sebuah
   wadah; semua teks lewat textContent.
   ========================================================================== */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PKLHalaman = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /** total baris, halaman (mulai 1), ukuran per halaman -> posisi yang sudah dibatasi. */
  function hitung(total, halaman, ukuran) {
    var t = Math.max(0, Math.floor(Number(total) || 0));
    var u = Math.max(1, Math.floor(Number(ukuran) || 1));
    var jumlah = Math.max(1, Math.ceil(t / u));
    var h = Math.min(Math.max(1, Math.floor(Number(halaman) || 1)), jumlah);
    var dari = (h - 1) * u;
    var sampai = Math.min(t, dari + u);
    return { total: t, ukuran: u, halaman: h, jumlahHalaman: jumlah, dari: dari, sampai: sampai, awal: t ? dari + 1 : 0, akhir: sampai };
  }

  /** Nomor halaman yang ditampilkan, mis. [1, '…', 4, 5, 6, '…', 20]. */
  function nomor(jumlahHalaman, halaman) {
    var n = Math.max(1, jumlahHalaman | 0), h = Math.min(Math.max(1, halaman | 0), n);
    var tampil = {};
    [1, n, h - 1, h, h + 1].forEach(function (x) { if (x >= 1 && x <= n) tampil[x] = true; });
    var urut = Object.keys(tampil).map(Number).sort(function (a, b) { return a - b; });
    var hasil = [];
    urut.forEach(function (x, i) {
      if (i && x - urut[i - 1] === 2) hasil.push(x - 1);
      else if (i && x - urut[i - 1] > 2) hasil.push('…');
      hasil.push(x);
    });
    return hasil;
  }

  /** -> { baris, info } : potongan untuk halaman itu. */
  function potong(daftar, halaman, ukuran) {
    var d = daftar || [];
    var info = hitung(d.length, halaman, ukuran);
    return { baris: d.slice(info.dari, info.sampai), info: info };
  }

  var api = { hitung: hitung, nomor: nomor, potong: potong, pasang: function () {} };
  if (typeof document === 'undefined') return api;

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }

  /**
   * o: { total, halaman, ukuran, satuan, pilihanUkuran?, onGanti(halaman, ukuran) }.
   * Tidak menggambar apa pun bila tidak ada data.
   */
  api.pasang = function (wadah, o) {
    wadah.textContent = '';
    var p = hitung(o.total, o.halaman, o.ukuran);
    wadah.hidden = p.total === 0;
    if (!p.total) return;
    var satuan = o.satuan || 'baris';
    var nav = el('nav', 'halaman');
    nav.setAttribute('aria-label', 'Halaman daftar');
    nav.appendChild(el('span', 'halaman__info', 'Menampilkan ' + p.awal + '–' + p.akhir + ' dari ' + p.total + ' ' + satuan));

    var kanan = el('div', 'halaman__kanan');
    if (o.pilihanUkuran && o.pilihanUkuran.length && p.total > o.pilihanUkuran[0]) {
      var lab = el('label', 'halaman__ukuran');
      lab.appendChild(document.createTextNode('Per halaman '));
      var s = el('select');
      o.pilihanUkuran.forEach(function (u) {
        var op = el('option', null, String(u));
        op.value = String(u);
        s.appendChild(op);
      });
      s.value = String(p.ukuran);
      s.addEventListener('change', function () { o.onGanti(1, Number(s.value)); });
      lab.appendChild(s);
      kanan.appendChild(lab);
    }
    if (p.jumlahHalaman > 1) {
      var ul = el('div', 'halaman__tombol');
      var tb = function (teks, h, label, aktif, mati) {
        var b = el('button', 'halaman__btn' + (aktif ? ' halaman__btn--aktif' : ''), teks);
        b.type = 'button';
        if (label) b.setAttribute('aria-label', label);
        if (aktif) b.setAttribute('aria-current', 'page');
        if (mati) b.disabled = true;
        else b.addEventListener('click', function () { o.onGanti(h, p.ukuran); });
        return b;
      };
      ul.appendChild(tb('‹', p.halaman - 1, 'Halaman sebelumnya', false, p.halaman === 1));
      nomor(p.jumlahHalaman, p.halaman).forEach(function (x) {
        if (x === '…') ul.appendChild(el('span', 'halaman__titik', '…'));
        else ul.appendChild(tb(String(x), x, 'Halaman ' + x, x === p.halaman, false));
      });
      ul.appendChild(tb('›', p.halaman + 1, 'Halaman berikutnya', false, p.halaman === p.jumlahHalaman));
      kanan.appendChild(ul);
    }
    nav.appendChild(kanan);
    wadah.appendChild(nav);
  };

  return api;
});
