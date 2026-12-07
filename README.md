# Ruang Baca — Sistem Informasi Perpustakaan Berbasis Web

Proyek akhir mata kuliah **Praktikum Pemrograman 2**. Ruang Baca adalah aplikasi perpustakaan
kampus: anggota mencari buku di katalog dan mengajukan peminjaman secara daring, pustakawan
memproses pengajuan dan menyerahkan buku dengan memindai **kode QR**, sistem menghitung jatuh
tempo dan **denda** otomatis, dan admin mengelola data master serta laporan.

**Dosen pengampu:** Vearen Dika Sofirudin, S.Pd., M.Ed.

## Anggota kelompok

| Nama | NIM |
|---|---|
| Hafiz Irsyad | K3524076 |
| Aliswandani Nashifa Salsabila Putra | K3524022 |
| Merallda Prisca Daniza | K3524014 |
| Alfarani Mayra Budiyona Putri | K3524042 |
| Faiz Faadillah | K3524010 |

## Teknologi

- **Backend:** PHP 8.2+, Laravel 12, Laravel Sanctum (token Bearer)
- **Database:** MySQL / MariaDB (XAMPP)
- **Frontend:** HTML, CSS, JavaScript murni (tanpa framework), tema *Akademia*
- **Pustaka frontend (CDN):** qrcodejs, html5-qrcode

## Struktur folder

```
perpustakaan-api/   Backend REST API Laravel (controller, model, route, middleware)
  database/sql/     Skema database lengkap + patch (diimpor lewat phpMyAdmin)
  docs/             Dokumentasi endpoint (API.md) & koleksi Postman/Thunder Client
perpus-frontend/    Halaman web (18 halaman HTML, css/, js/)
database/           Skema ERD awal (7 tabel) + data contoh
```

## Fitur utama

| Peran | Fitur |
|---|---|
| Anggota | Katalog & pencarian, keranjang (maks. 3 buku), pengajuan pinjam, bukti pinjam ber-QR, perpanjang 1×, favorit, rating & ulasan, notifikasi |
| Pustakawan | Konfirmasi pengajuan, meja layanan (scan QR), peminjaman langsung, pengembalian & denda, kelola buku/kategori/anggota, laporan |
| Admin | Dashboard, kelola akun petugas, data master, laporan stok & buku terpopuler |

Aturan bisnis (kuota 3 buku, lama pinjam 7 hari, denda Rp1.000/hari/buku, kedaluwarsa 24 jam)
diatur di `perpustakaan-api/config/perpustakaan.php`.

## Cara menjalankan

1. Nyalakan **MySQL** di XAMPP, lalu impor lewat phpMyAdmin (tab *Import*) secara berurutan:
   `perpustakaan-api/database/sql/db_perpustakaan_laravel.sql`, `patch_ruang_baca.sql`, `patch_akademia.sql`.
2. Jalankan backend:
   ```bash
   cd perpustakaan-api
   composer install
   cp .env.example .env        # Windows: copy .env.example .env
   php artisan key:generate
   php artisan serve           # http://127.0.0.1:8000
   ```
3. Buka folder proyek di VS Code, klik **Go Live** (ekstensi Live Server), lalu buka
   `http://127.0.0.1:5500/login.html`.

Panduan lengkap dan solusi masalah umum ada di [`perpustakaan-api/README.md`](perpustakaan-api/README.md).

### Akun demo

| Peran | Email | Password |
|---|---|---|
| Admin | admin@perpus.test | password123 |
| Pustakawan | pustakawan@perpus.test | password123 |
| Anggota | anggota@perpus.test | password123 |
