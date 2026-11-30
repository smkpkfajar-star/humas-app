/* ==========================================================================
   Konfigurasi Supabase untuk layanan PKL (login pembimbing & pengiriman laporan)
   --------------------------------------------------------------------------
   Isi dengan "Project URL" dan "anon public key" dari Supabase:
     Project Settings → API.
   Kedua nilai ini memang PUBLIK (aman ada di browser); keamanan data dijaga
   oleh RLS di supabase/schema.sql.
   JANGAN PERNAH menaruh "service_role key" di file ini atau di repo.
   ========================================================================== */
window.PKL_SUPABASE = {
  url: '',      // contoh: 'https://abcdxyz.supabase.co'
  anonKey: ''   // kunci "anon public"
};
