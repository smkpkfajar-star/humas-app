/* ==========================================================================
   Grafik bersama panel — window.PKLGrafik
   Dipakai halaman pembimbing dan Ringkasan admin: donat, batang progres, grafik batang per bulan (SVG),
   dan panel dengan tampilan yang bisa diganti. Semua teks lewat textContent.
   ========================================================================== */
(function (root) {
  'use strict';
  if (typeof document === 'undefined') return;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var WARNA_BATANG = ['#171717', '#2563EB', '#16A34A', '#9333EA', '#EA580C'];
  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function svg(tag, atr) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(atr || {}).forEach(function (k) { e.setAttribute(k, atr[k]); });
    return e;
  }

  /** Jumlah per bulan untuk n bulan terakhir dari daftar tanggal 'YYYY-MM-DD': [{ kunci, label, jumlah }]. */
  function hitungBulan(tanggalList, hariIni, n) {
    var jumlah = n || 6;
    var y = Number(String(hariIni).slice(0, 4)), m = Number(String(hariIni).slice(5, 7)) - 1;
    var daftar = [], peta = {};
    for (var i = jumlah - 1; i >= 0; i--) {
      var mm = m - i, yy = y;
      while (mm < 0) { mm += 12; yy--; }
      var d = { kunci: yy + '-' + String(mm + 1).padStart(2, '0'), label: BULAN[mm], jumlah: 0 };
      daftar.push(d); peta[d.kunci] = d;
    }
    (tanggalList || []).forEach(function (t) { var d = peta[String(t).slice(0, 7)]; if (d) d.jumlah++; });
    return daftar;
  }

  /** Donat tiga ruas (lengkap hijau, sebagian kuning, belum abu); persen lengkap di tengah. */
  function donat(bagi, total) {
    var wadah = el('div', 'donat');
    var s = svg('svg', { viewBox: '0 0 120 120', 'class': 'donat__svg', role: 'img', 'aria-label': bagi.lengkap + ' dari ' + total + ' lengkap' });
    var R_ = 46, K_ = 2 * Math.PI * R_;
    s.appendChild(svg('circle', { cx: 60, cy: 60, r: R_, fill: 'none', stroke: '#EEF0F2', 'stroke-width': 14 }));
    var mulai = 0;
    [['lengkap', '#16A34A'], ['sebagian', '#F2B53A'], ['belum', '#D4D4D8']].forEach(function (r) {
      var n = bagi[r[0]];
      if (!n || !total) return;
      var panjang = (n / total) * K_;
      s.appendChild(svg('circle', { cx: 60, cy: 60, r: R_, fill: 'none', stroke: r[1], 'stroke-width': 14, 'stroke-dasharray': Math.max(panjang - 2, 0.5) + ' ' + K_, 'stroke-dashoffset': -mulai, transform: 'rotate(-90 60 60)', 'class': 'donat__ruas' }));
      mulai += panjang;
    });
    wadah.appendChild(s);
    var tengah = el('div', 'donat__tengah');
    tengah.appendChild(el('strong', null, (total ? Math.round((bagi.lengkap / total) * 100) : 0) + '%'));
    tengah.appendChild(el('span', null, 'lengkap'));
    wadah.appendChild(tengah);
    return wadah;
  }

  /** Tampilan progres: donat + legenda di kiri, batang berwarna di kanan. rows: [{ label, n, total }]. */
  function progres(isiW, bagi, total, rows) {
    var rangka = el('div', 'wprogres');
    var kiri = el('div', 'wprogres__kiri');
    kiri.appendChild(donat(bagi, total));
    var legenda = el('ul', 'legenda');
    [['lengkap', 'Lengkap', '#16A34A'], ['sebagian', 'Sebagian', '#F2B53A'], ['belum', 'Belum mulai', '#D4D4D8']].forEach(function (x) {
      var li = el('li', 'legenda__baris');
      var tt = el('span', 'legenda__titik'); tt.style.background = x[2];
      li.appendChild(tt);
      li.appendChild(el('span', 'legenda__label', x[1]));
      li.appendChild(el('strong', 'legenda__nilai', String(bagi[x[0]])));
      legenda.appendChild(li);
    });
    kiri.appendChild(legenda);
    rangka.appendChild(kiri);
    var kanan = el('div', 'wprogres__kanan');
    rows.forEach(function (r, i) {
      var persen = r.total ? Math.round((r.n / r.total) * 100) : 0;
      var baris = el('div', 'batang');
      var atas = el('div', 'batang__atas');
      atas.appendChild(el('span', 'batang__label', r.label));
      atas.appendChild(el('span', 'batang__nilai', r.n + ' / ' + r.total + ' · ' + persen + '%'));
      baris.appendChild(atas);
      var jalur = el('div', 'batang__jalur');
      jalur.setAttribute('role', 'img');
      jalur.setAttribute('aria-label', r.label + ' ' + persen + ' persen');
      var isiB = el('span', 'batang__isi');
      isiB.style.width = persen + '%';
      isiB.style.background = WARNA_BATANG[i % WARNA_BATANG.length];
      jalur.appendChild(isiB);
      baris.appendChild(jalur);
      kanan.appendChild(baris);
    });
    rangka.appendChild(kanan);
    isiW.appendChild(rangka);
  }

  /** Grafik batang SVG per bulan dengan garis bantu dan angka di atas batang. data6: hasil hitungBulan. */
  function bulanan(isiW, data6, ket) {
    var maks = Math.max.apply(null, data6.map(function (d) { return d.jumlah; }).concat([4]));
    var puncak = Math.ceil(maks / 4) * 4;
    var W_ = 420, H_ = 190, kiri = 30, bawah = 26, atas = 14, lebarBatang = 34;
    var area = H_ - bawah - atas;
    var s = svg('svg', { viewBox: '0 0 ' + W_ + ' ' + H_, 'class': 'grafik', role: 'img', 'aria-label': 'Jumlah per bulan: ' + data6.map(function (d) { return d.label + ' ' + d.jumlah; }).join(', ') });
    var defs = svg('defs');
    [['gradBatang', '#2563EB', '#93C5FD'], ['gradIni', '#171717', '#525252']].forEach(function (g) {
      var lg = svg('linearGradient', { id: g[0], x1: 0, y1: 0, x2: 0, y2: 1 });
      lg.appendChild(svg('stop', { offset: '0%', 'stop-color': g[1] }));
      lg.appendChild(svg('stop', { offset: '100%', 'stop-color': g[2] }));
      defs.appendChild(lg);
    });
    s.appendChild(defs);
    [0, 0.5, 1].forEach(function (f) {
      var y = atas + area - f * area;
      s.appendChild(svg('line', { x1: kiri, x2: W_ - 6, y1: y, y2: y, stroke: '#E5E7EB', 'stroke-dasharray': f === 0 ? '0' : '3 4' }));
      var t = svg('text', { x: kiri - 6, y: y + 3, 'text-anchor': 'end', 'class': 'grafik__sumbu' });
      t.textContent = String(Math.round(puncak * f));
      s.appendChild(t);
    });
    var jarak = (W_ - kiri - 6) / data6.length;
    data6.forEach(function (d, i) {
      var tinggi = Math.max(d.jumlah ? 4 : 0, (d.jumlah / puncak) * area);
      var x = kiri + i * jarak + (jarak - lebarBatang) / 2;
      var terakhir = i === data6.length - 1;
      var r = svg('rect', { x: x, y: atas + area - tinggi, width: lebarBatang, height: tinggi, rx: 5, fill: terakhir ? 'url(#gradIni)' : 'url(#gradBatang)', 'class': 'grafik__batang' });
      r.style.animationDelay = (i * 50) + 'ms';
      s.appendChild(r);
      if (d.jumlah) {
        var v = svg('text', { x: x + lebarBatang / 2, y: atas + area - tinggi - 5, 'text-anchor': 'middle', 'class': 'grafik__nilai' });
        v.textContent = String(d.jumlah);
        s.appendChild(v);
      }
      var l = svg('text', { x: x + lebarBatang / 2, y: H_ - 8, 'text-anchor': 'middle', 'class': 'grafik__label' + (terakhir ? ' grafik__label--ini' : '') });
      l.textContent = d.label;
      s.appendChild(l);
    });
    isiW.appendChild(s);
    var total = data6.reduce(function (a, d) { return a + d.jumlah; }, 0);
    isiW.appendChild(el('p', 'wcard__kosong', total + ' ' + (ket || 'kunjungan') + ' dalam 6 bulan terakhir. Batang hitam = bulan ini.'));
  }

  /**
   * Panel dengan tampilan yang bisa diganti. tampilan: [{ id, label, render(isiEl) }]; ingat: objek penyimpan pilihan; kunci: nama kunci.
   */
  function panel(judul, tampilan, ingat, kunci) {
    var pilih = ingat[kunci];
    if (!tampilan.some(function (x) { return x.id === pilih; })) pilih = tampilan[0].id;
    var kartu = el('section', 'wpanel');
    var kep = el('header', 'wpanel__kepala');
    kep.appendChild(el('h3', 'wcard__judul', judul));
    var seg = el('div', 'wsegmen');
    seg.setAttribute('role', 'tablist');
    seg.setAttribute('aria-label', 'Tampilan ringkasan');
    var isiW = el('div', 'wpanel__isi');
    isiW.setAttribute('role', 'tabpanel');
    function render() {
      isiW.textContent = '';
      Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute('aria-selected', b.getAttribute('data-w') === pilih ? 'true' : 'false'); });
      tampilan.filter(function (x) { return x.id === pilih; })[0].render(isiW);
    }
    tampilan.forEach(function (x) {
      var b = el('button', 'wsegmen__tombol', x.label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('data-w', x.id);
      b.addEventListener('click', function () { pilih = x.id; ingat[kunci] = pilih; render(); });
      seg.appendChild(b);
    });
    kep.appendChild(seg);
    kartu.appendChild(kep);
    kartu.appendChild(isiW);
    render();
    return kartu;
  }

  /** Kartu info kecil dengan daftar pintasan: baris: [{ teks, href, nilai, tingkat }]. */
  function kartuPintasan(judul, ket, baris) {
    var k = el('section', 'scard');
    var kep = el('header', 'scard__kepala');
    kep.appendChild(el('h3', 'scard__judul', judul));
    if (ket) kep.appendChild(el('span', 'scard__ket', ket));
    k.appendChild(kep);
    var ul = el('ul', 'spintas');
    baris.forEach(function (b) {
      var li = el('li');
      var a = el('a', 'spintas__tautan');
      a.href = b.href;
      a.appendChild(el('span', null, b.teks));
      a.appendChild(el('span', 'wdaftar__lencana wdaftar__lencana--' + b.tingkat, b.nilai ? String(b.nilai) : '✓'));
      li.appendChild(a);
      ul.appendChild(li);
    });
    k.appendChild(ul);
    return k;
  }

  root.PKLGrafik = { donat: donat, progres: progres, bulanan: bulanan, panel: panel, hitungBulan: hitungBulan, kartuPintasan: kartuPintasan };
})(window);
