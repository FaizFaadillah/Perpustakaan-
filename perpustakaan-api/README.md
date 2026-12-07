# Backend SI Perpustakaan (Laravel 12 REST API)

Backend untuk **Sistem Informasi Perpustakaan Berbasis Web** — UAS Praktikum Pemrograman.
Backend ini hanya menyediakan **API JSON**; tampilan (HTML/CSS/JS) dikerjakan terpisah dan
memanggil API dengan `fetch`. Daftar lengkap endpoint ada di [`docs/API.md`](docs/API.md).

- Framework: Laravel 12 + Laravel Sanctum (token login)
- Database: MySQL/MariaDB dari XAMPP, memakai `db_perpustakaan` sesuai ERD kelompok (7 tabel)
- Semua aturan bisnis BR-01 s.d. BR-14 dari dokumen rancangan sudah diterapkan

---

## 1. Persiapan (sekali saja)

1. **XAMPP dengan PHP 8.2 atau lebih baru.** Cek di terminal VS Code:
   ```
   php -v
   ```
   Jika perintah tidak dikenal, tambahkan `C:\xampp\php` ke *Environment Variables → Path*.
   Jika versinya 8.1 ke bawah, perbarui XAMPP.
2. **Composer.** Unduh *Composer-Setup.exe* dari getcomposer.org, saat ditanya lokasi PHP pilih
   `C:\xampp\php\php.exe`. Cek dengan `composer -V`.
3. Buka `C:\xampp\php\php.ini` (XAMPP Control Panel → Apache → Config → PHP (php.ini)), pastikan
   baris berikut **tidak** diawali titik koma `;`:
   ```
   extension=fileinfo
   extension=pdo_mysql
   extension=zip
   ```

## 2. Menjalankan backend

1. Salin folder `perpustakaan-api` ke mana saja (misalnya `C:\xampp\htdocs\perpustakaan-api`),
   lalu buka foldernya di VS Code.
2. Nyalakan **MySQL** di XAMPP Control Panel.
3. **Import database** lewat phpMyAdmin (`http://localhost/phpmyadmin`) → tab *Import* →
   pilih `database/sql/db_perpustakaan_laravel.sql` → *Go*.

   > ⚠️ File ini menghapus lalu membuat ulang `db_perpustakaan`. Jika database kelompok sudah
   > terlanjur berisi data, jangan import file itu — jalankan `database/sql/patch_untuk_db_lama.sql`
   > di tab *SQL* saja (data tidak hilang).

4. **Cek port MySQL XAMPP** di XAMPP Control Panel, kolom *Port(s)* pada baris MySQL.
   Bawaannya 3306, tetapi bisa berbeda (misalnya 8111) bila port 3306 sudah dipakai program lain.
5. Di terminal VS Code (folder proyek):
   ```
   composer install --no-dev
   copy .env.example .env
   ```
   Buka `.env`, sesuaikan `DB_PORT=` dengan port dari langkah 4 (dan `DB_PASSWORD=` bila root
   MySQL Anda memakai password), lalu:
   ```
   php artisan key:generate
   php artisan serve
   ```
   (Di Git Bash / Mac / Linux, ganti `copy` dengan `cp`.)
6. Backend berjalan di **http://127.0.0.1:8000**. Buka `http://127.0.0.1:8000/api/katalog` —
   jika muncul `{"status":false,"message":"Silakan login terlebih dahulu."}`, API hidup.
   Biarkan terminal ini tetap terbuka selama dipakai.

Akun awal (segera ganti password setelah login):

| Peran | Email | Password |
|---|---|---|
| Admin | admin@perpus.test | password123 |
| Pustakawan | pustakawan@perpus.test | password123 |

Akun anggota dibuat oleh admin/pustakawan lewat `POST /api/anggota`.

## 3. Mencoba API tanpa frontend

**Pilihan A — Thunder Client** (ekstensi VS Code, perlu akun gratis)

1. Thunder Client → *Collections* → ≡ → *Import* → pilih
   `docs/SI_Perpustakaan.postman_collection.json`.
2. Variabel dari file Postman **tidak ikut ter-import**, jadi buat sendiri: tab *Env* → ≡ →
   *New Environment* bernama `Perpustakaan`, isi `base_url` = `http://127.0.0.1:8000/api`,
   `token` (kosong), `id_kategori`, `id_buku`, `id_anggota`, `id_peminjaman`, `id_pengembalian`
   (masing-masing `1`), `id_pengguna` = `3`. Simpan, lalu klik ⋯ → *Set Active*.
   Jangan centang *Link to .env file*.
3. Di request **Login Admin**, **Login Pustakawan**, dan **Login Anggota**: buka *Tests* →
   *Scripting*, hapus seluruh kode bawaan; lalu di sub-tab *Tests* isi baris pertama
   `json.data.token` → **setTo** → `{{token}}`. Setiap kali login, token di environment
   otomatis berganti.
4. Setelah membuat data (buku, anggota, pengajuan), salin id dari respons ke variabel
   environment yang sesuai, lalu Ctrl + S.

**Pilihan B — REST Client** (ekstensi VS Code karya Huachao Mao, tanpa akun)

Buka `docs/uji-api.http`, lalu klik *Send Request* di atas setiap request **berurutan dari atas**.
Token dan id terisi otomatis dari request sebelumnya.

Urutan alur demo: login admin → tambah kategori & buku → tambah anggota → login anggota →
ajukan → login pustakawan → setujui → cek denda → kembalikan → login admin → dashboard & laporan.

**Tips menguji kasus waktu (black box minggu 7)** — ubah langsung di phpMyAdmin:
- Simulasi **terlambat & denda**: tabel `peminjaman`, ubah `tanggal_jatuh_tempo` transaksi
  berstatus `dipinjam` menjadi beberapa hari lalu, lalu proses pengembalian.
- Simulasi **kedaluwarsa 24 jam**: ubah `tanggal_pengajuan` pengajuan yang menunggu menjadi
  kemarin, lalu buka katalog/riwayat — statusnya otomatis berubah dan stok kembali.

## 4. Struktur kode & pembagian modul

| File | Isi | Kebutuhan / Use case |
|---|---|---|
| `routes/api.php` | Daftar semua endpoint + hak akses per peran | Matriks hak akses (Bab 6) |
| `app/Http/Middleware/CekPeran.php` | Membatasi akses sesuai peran | NF-01 |
| `app/Http/Controllers/Api/AuthController.php` | Login, logout, profil, ubah password | F-01, F-14 · UC-01, 02, 14 |
| `.../PenggunaController.php` | Kelola pengguna (admin) | F-02 · UC-03 |
| `.../KategoriController.php` | Kelola kategori | F-03 · UC-04 |
| `.../BukuController.php` | Kelola buku, stok, nonaktifkan | F-04 · UC-05 · BR-09 |
| `.../KatalogController.php` | Katalog & pencarian | F-10 · UC-10 |
| `.../AnggotaController.php` | Kelola anggota | F-05 · UC-06 |
| `.../PeminjamanController.php` | Pengajuan, pembatalan, konfirmasi, perpanjangan, riwayat | F-06, F-07, F-11 · UC-07, 08, 11 |
| `.../PengembalianController.php` | Pengembalian, hitung denda, pelunasan | F-08, F-09 · UC-09 |
| `.../DashboardController.php` | Ringkasan dashboard | F-12 · UC-12 |
| `.../LaporanController.php` | Laporan peminjaman, denda, stok, terpopuler | F-13 · UC-13 |
| `app/Services/PeminjamanService.php` | Validasi anggota, batas 3 buku, kedaluwarsa otomatis, pengembalian stok | BR-01, 04, 06, 07, 13 |
| `app/Models/*.php` | Model untuk 7 tabel ERD | – |
| `config/perpustakaan.php` | Angka aturan bisnis (maks 3 buku, 7 hari, Rp1.000, 24 jam) | BR-01, 02, 03, 08, 13 |
| `bootstrap/app.php` | Format error JSON seragam | NF-06 |
| `lang/id/validation.php` | Pesan validasi Bahasa Indonesia | NF-02 |

Keamanan & integritas data (NF-01, NF-06): password di-hash bcrypt, query lewat Eloquent
(parameter binding → aman dari SQL injection), output JSON (escape XSS dilakukan frontend saat
menampilkan — gunakan `textContent`, bukan `innerHTML`), dan setiap perubahan stok + status
dijalankan dalam satu *database transaction* dengan penguncian baris (`lockForUpdate`) agar stok
tidak terpakai ganda.

## 5. Masalah yang sering muncul

| Pesan | Penyebab & solusi |
|---|---|
| `vendor/autoload.php ... No such file` | `composer install` belum dijalankan |
| `Could not resolve host: repo.packagist.org` saat `composer install` | Masalah DNS/IPv6 jaringan. Di PowerShell jalankan `$env:COMPOSER_IPRESOLVE=4` lalu ulangi `composer install --no-dev` di terminal yang sama. Masih gagal → coba hotspot HP |
| `Connection was reset` / `Permission denied` saat `composer install` | Jaringan memutus unduhan besar; ulangi perintahnya. Bila tetap gagal: `Remove-Item -Recurse -Force vendor` lalu ulangi |
| `Failed to listen on 127.0.0.1:8000 (reason: ?)` pada `php artisan serve` (Windows) | Di php.ini (`php --ini` untuk lokasinya) ubah `variables_order = "EGPCS"` menjadi `"GPCS"`, buka terminal baru. Atau jalankan `php artisan serve --no-reload` |
| `Access denied for user 'root'@'localhost'` | Laravel tersambung ke MySQL yang salah (port lain) atau password salah. Samakan `DB_PORT` dengan port MySQL di XAMPP Control Panel; isi `DB_PASSWORD` bila perlu |
| `This password does not use the Bcrypt algorithm` | Database di-import dari file SQL lama → jalankan isi `database/sql/patch_untuk_db_lama.sql` di tab *SQL* phpMyAdmin |
| `could not find driver` | Aktifkan `extension=pdo_mysql` di php.ini, tutup lalu buka lagi terminal |
| `SQLSTATE[HY000] [2002]` / `No connection could be made` | MySQL di XAMPP belum dinyalakan, atau `DB_PORT` salah |
| `Unknown database 'db_perpustakaan'` | Database belum di-import ke MySQL yang dipakai (cek port-nya) |
| `No application encryption key` | Jalankan `php artisan key:generate` |
| `ext-fileinfo` / `ext-zip` saat `composer install` | Aktifkan extension di php.ini (langkah 1.3) |
| Thunder Client: `Couldn't resolve the hostname ... %7B%7Bbase_url%7D%7D` | Environment `Perpustakaan` belum dibuat/diaktifkan (bagian 3 langkah 2) |
| Thunder Client: 401 setelah login berhasil | `token` di environment kosong — pasang *Tests* `json.data.token → setTo → {{token}}` atau tempel token manual |
| Frontend kena error CORS | Pastikan memanggil `http://127.0.0.1:8000/api/...` dan backend sedang berjalan |
| Perubahan `.env` tidak terbaca | Ctrl + C, `php artisan config:clear`, lalu `php artisan serve` lagi |
