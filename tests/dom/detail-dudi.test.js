const H = require('./harness.js');
const { cek, tunggu, tunda, buatDb, bukaHalaman, ketik, klik, hasil } = H;

(async () => {
  /* ============ halaman publik DUDI ============ */
  {
    const db = buatDb();
    const tempatDb = db.pkl_tempat[1];
    let diisi = null;
    const html = 'src/PKL/dudi/index.html';
    const kunjungi = async (token) => {
      const klienDudi = {
        rpc: async (fn, args) => {
          if (fn === 'pkl_dudi_ambil') return args.p_token === 'TOKEN_SAH_TOKEN_SAH_1234' ? { data: Object.assign({}, tempatDb, { kedaluwarsa: '2026-12-20T00:00:00Z' }), error: null } : { data: null, error: { message: 'Tautan tidak berlaku', code: 'P0002' } };
          if (fn === 'pkl_dudi_isi') { diisi = args; return { error: null }; }
          return { error: null };
        }
      };
      const r = await bukaHalaman({ file: html, url: 'https://situs.uji/PKL/dudi/?t=' + token, pengguna: { id: 'x', peran: 'admin' }, db, skrip: ['src/assets/js/pkl/kontrol.js'] });
      r.w.supabase = { createClient: () => klienDudi };
      r.w.eval(require('fs').readFileSync(H.ROOT + '/src/assets/js/pkl/dudi.js', 'utf8'));
      return r;
    };
    let r = await kunjungi('TOKEN_SAH_TOKEN_SAH_1234');
    cek('DUDI: formulir tampil untuk token sah', await tunggu(() => r.d.getElementById('formulir').hidden === false, 3000));
    cek('DUDI: nama tempat dan masa berlaku tampil', r.d.getElementById('nama-tempat').textContent === 'PT Sinar' && /Tautan ini berlaku sampai/.test(r.d.getElementById('berlaku').textContent), r.d.getElementById('berlaku').textContent);
    cek('DUDI: shimmer hilang', r.d.getElementById('memuat').hidden === true);
    ketik(r.w, r.d.getElementById('f-email'), 'salah');
    r.d.getElementById('form-dudi').dispatchEvent(new r.w.Event('submit', { bubbles: true, cancelable: true }));
    cek('DUDI: email salah ditolak', !r.d.getElementById('e-email').hidden && diisi === null);
    ketik(r.w, r.d.getElementById('f-email'), 'a@b.co');
    ketik(r.w, r.d.getElementById('f-alamat'), 'Jl. DUDI 1');
    ketik(r.w, r.d.getElementById('f-kontak'), '081200000001');
    r.d.getElementById('form-dudi').dispatchEvent(new r.w.Event('submit', { bubbles: true, cancelable: true }));
    cek('DUDI: pengiriman memanggil dudi_isi dengan token dan isian', await tunggu(() => diisi !== null, 2500) && diisi.p_token === 'TOKEN_SAH_TOKEN_SAH_1234' && diisi.p_alamat === 'Jl. DUDI 1' && diisi.p_email === 'a@b.co' && diisi.p_pendamping === null, JSON.stringify(diisi));
    cek('DUDI: layar terima kasih tampil', await tunggu(() => r.d.getElementById('selesai').hidden === false, 2000));
    klik(r.w, r.d.getElementById('ubah-lagi'));
    cek('DUDI: "Ubah data lagi" menampilkan formulir kembali', r.d.getElementById('formulir').hidden === false);
    cek('DUDI: tanpa galat JavaScript', r.galat.length === 0, r.galat.join(' || '));
    r = await kunjungi('TOKEN_PALSU_TOKEN_PALSU_12');
    cek('DUDI: token palsu menampilkan "Tautan tidak berlaku"', await tunggu(() => r.d.getElementById('tidak-berlaku').hidden === false, 3000));
    r = await kunjungi('x');
    cek('DUDI: token terlalu pendek langsung ditolak tanpa memanggil server', await tunggu(() => r.d.getElementById('tidak-berlaku').hidden === false, 2000));
  }

  console.log(hasil.join('\n'));
  console.log('Lolos: ' + hasil.filter((x) => x.startsWith('LOLOS')).length + ' / ' + hasil.length);
  process.exit(hasil.some((x) => x.startsWith('GAGAL')) ? 1 : 0);
})().catch((e) => { console.log(hasil.join('\n')); console.log('GALAT HARNESS:', e && e.stack); process.exit(1); });
