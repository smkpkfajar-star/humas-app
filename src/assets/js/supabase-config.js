/* ==========================================================================
   Konfigurasi Supabase untuk layanan PKL (login pembimbing & pengiriman laporan) dan KI.
   KI memakai proyek yang sama, tetapi tabel sendiri berawalan ki_ (lihat supabase/ki/schema.sql).
   --------------------------------------------------------------------------
   Isi dengan "Project URL" dan "anon public key" dari Supabase:
     Project Settings → API.
   Kedua nilai ini memang PUBLIK (aman ada di browser); keamanan data dijaga
   oleh RLS di supabase/schema.sql.
   JANGAN PERNAH menaruh "service_role key" di file ini atau di repo.
   ========================================================================== */
window.PKL_SUPABASE = {
  url: 'https://sztjfaesnfoijaghqjks.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN6dGpmYWVzbmZvaWphZ2hxamtzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwMjU3NzIsImV4cCI6MjExMTYwMTc3Mn0.CCLVLofif6n0fX5MrabziYHA5Y15d3X169F2o0U-kYc'  // kunci "anon public" (publik)
};
