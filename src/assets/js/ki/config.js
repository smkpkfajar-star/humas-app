/* ==========================================================================
   Konfigurasi Supabase untuk layanan KI (Kunjungan Industri)
   --------------------------------------------------------------------------
   PROYEK SUPABASE TERPISAH dari PKL: jangan menyalin URL/kunci dari
   supabase-config.js. Buat proyek baru, jalankan supabase/ki/schema.sql, lalu
   isi dari Project Settings -> API:
     url     = "Project URL"
     anonKey = "anon public key"   (publik, aman di browser; data dijaga RLS)
   JANGAN PERNAH menaruh "service_role key" di file ini atau di repo.
   Selama masih kosong, halaman masuk KI menolak login dengan pesan jelas.
   ========================================================================== */
window.KI_SUPABASE = {
  url: '',
  anonKey: ''
};
