# Ganti sandi semua guru sekaligus (superadmin PKL)

## Tujuan
Admin mengganti kata sandi semua akun guru dalam satu langkah, tanpa mengulang satu per satu.

## Cakupan
- Kena: semua akun berperan `guru`, termasuk yang nonaktif.
- Tidak kena: admin, guru yang merangkap admin (`ki_akses_admin`), dan siswa.
- Tidak termasuk: menu Ganti Sandi di panel pembimbing PKL, dan paksaan ganti sandi saat masuk.

## Pilihan cara
- **A (dipilih):** satu sandi sama, diketik admin. Mudah diumumkan; guru bisa saling masuk ke akun lain.
- B: sandi acak per guru dengan daftar unduhan. Lebih aman, tetapi pembagiannya lebih repot.

## Perilaku
1. Menu Akun superadmin PKL mendapat tombol **Ganti sandi semua guru**.
2. Jendela berisi isian sandi baru dan ulangi sandi (minimal 8 karakter), serta keterangan siapa yang kena.
3. Konfirmasi: sandi lama tidak berlaku lagi, dan sandi ini juga dipakai untuk masuk KI.
4. Sesudah berhasil, tampil jumlah akun yang diganti.
5. Guru yang sedang masuk dikeluarkan sesinya.
6. Setiap akun yang diganti tercatat di jejak audit (aksi `SANDI`).

## Teknis
- Berkas baru `supabase/skema/12-pkl-sandi-guru.sql`: fungsi `app_ganti_sandi_semua_guru(p_sandi text)`
  yang mengembalikan jumlah akun. Hanya admin; diperiksa di server. Aman diulang, dijalankan setelah `11`.
- Uji `supabase/skema/tests/uji-pkl-sandi-guru.sql`, dijalankan manual di SQL Editor.
- Tombol dan jendela di `src/assets/js/pkl/admin.js`, uji di `tests/unit/admin.test.js`.
- Sandi tidak disimpan di berkas, git, maupun jejak audit.

## Langkah manual pemilik
Jalankan `12-pkl-sandi-guru.sql` di Supabase SQL Editor. Sebelum itu tombolnya menampilkan pesan gagal.
