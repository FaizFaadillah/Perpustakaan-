<?php

use App\Http\Controllers\Api\AnggotaController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BukuController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\FavoritController;
use App\Http\Controllers\Api\KatalogController;
use App\Http\Controllers\Api\KategoriController;
use App\Http\Controllers\Api\LaporanController;
use App\Http\Controllers\Api\NotifikasiController;
use App\Http\Controllers\Api\PeminjamanController;
use App\Http\Controllers\Api\PengembalianController;
use App\Http\Controllers\Api\PenggunaController;
use App\Http\Controllers\Api\UlasanController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Sistem Informasi Perpustakaan
|--------------------------------------------------------------------------
| Semua alamat di file ini otomatis diawali /api, contoh: POST /api/login
| Hak akses mengikuti Matriks Hak Akses (Bab 6 dokumen rancangan):
|   auth:sanctum              -> wajib login (header Authorization: Bearer <token>)
|   peran:admin               -> khusus admin
|   peran:admin,pustakawan    -> admin dan pustakawan
*/

// ---------------------------------------------------------------- publik
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');

// ---------------------------------------------------------- wajib login
Route::middleware('auth:sanctum')->group(function () {

    // F-01, F-14 — semua peran
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/profil', [AuthController::class, 'profil']);
    Route::put('/profil/password', [AuthController::class, 'ubahPassword']);

    // F-10 Katalog & pencarian — semua peran
    Route::get('/katalog', [KatalogController::class, 'index']);
    Route::get('/katalog/{buku}', [KatalogController::class, 'show']);
    Route::get('/kategori', [KategoriController::class, 'index']); // untuk dropdown filter
    Route::get('/katalog/{buku}/ulasan', [UlasanController::class, 'index']);            // rating & ulasan

    // Notifikasi (lonceng) — semua peran, hanya milik sendiri
    Route::get('/notifikasi', [NotifikasiController::class, 'index']);
    Route::post('/notifikasi/baca-semua', [NotifikasiController::class, 'bacaSemua']);
    Route::post('/notifikasi/{notifikasi}/baca', [NotifikasiController::class, 'baca']);

    // F-11 Riwayat & status — semua peran (anggota otomatis hanya data pribadi)
    Route::get('/peminjaman', [PeminjamanController::class, 'index']);
    Route::get('/peminjaman/kode/{kode}', [PeminjamanController::class, 'cariKode'])
        ->middleware('peran:pustakawan');                                                    // scan QR bukti
    Route::get('/peminjaman/{peminjaman}', [PeminjamanController::class, 'show']);

    // ---------------------------------------------------- ANGGOTA saja
    Route::middleware('peran:anggota')->group(function () {
        Route::post('/pengajuan', [PeminjamanController::class, 'ajukan']);                       // F-06
        Route::post('/peminjaman/{peminjaman}/batalkan', [PeminjamanController::class, 'batalkan']); // BR-12

        // Favorit (storyboard Ruang Baca, Frame 06 & 11)
        Route::get('/favorit', [FavoritController::class, 'index']);
        Route::post('/favorit/{buku}', [FavoritController::class, 'store']);
        Route::delete('/favorit/{buku}', [FavoritController::class, 'destroy']);

        // Rating & ulasan (hanya yang pernah meminjam & mengembalikan)
        Route::post('/katalog/{buku}/ulasan', [UlasanController::class, 'simpan']);
        Route::delete('/katalog/{buku}/ulasan', [UlasanController::class, 'hapus']);
    });

    // ------------------------------------------------- PUSTAKAWAN saja
    Route::middleware('peran:pustakawan')->group(function () {
        Route::post('/peminjaman/{peminjaman}/setujui', [PeminjamanController::class, 'setujui']);     // F-07
        Route::post('/peminjaman/{peminjaman}/tolak', [PeminjamanController::class, 'tolak']);         // F-07
        Route::post('/peminjaman/{peminjaman}/serahkan', [PeminjamanController::class, 'serahkan']);   // meja layanan
        Route::post('/peminjaman-langsung', [PeminjamanController::class, 'pinjamLangsung']);         // pinjam langsung
        Route::get('/peminjaman/{peminjaman}/cek-pengembalian', [PengembalianController::class, 'cek']); // F-09
        Route::post('/peminjaman/{peminjaman}/kembalikan', [PengembalianController::class, 'kembalikan']); // F-08
        Route::get('/denda', [PengembalianController::class, 'daftarDenda']);
        Route::post('/denda/{pengembalian}/lunasi', [PengembalianController::class, 'lunasi']);
    });

    // -------------------------------- ANGGOTA & PUSTAKAWAN (BR-08, opsional)
    Route::post('/peminjaman/{peminjaman}/perpanjang', [PeminjamanController::class, 'perpanjang'])
        ->middleware('peran:anggota,pustakawan');

    // ------------------------------------------- ADMIN & PUSTAKAWAN
    Route::middleware('peran:admin,pustakawan')->group(function () {
        Route::get('/dashboard', [DashboardController::class, 'index']);                       // F-12

        Route::apiResource('kategori', KategoriController::class)
            ->except(['index', 'show'])->parameters(['kategori' => 'kategori']);              // F-03

        Route::apiResource('buku', BukuController::class)->parameters(['buku' => 'buku']);      // F-04
        Route::patch('/buku/{buku}/status', [BukuController::class, 'ubahStatus']);           // BR-09

        Route::apiResource('anggota', AnggotaController::class)->parameters(['anggota' => 'anggota']); // F-05

        Route::get('/laporan/peminjaman', [LaporanController::class, 'peminjaman']);           // F-13
        Route::get('/laporan/denda', [LaporanController::class, 'denda']);
    });

    // ---------------------------------------------------------- ADMIN saja
    Route::middleware('peran:admin')->group(function () {
        Route::apiResource('pengguna', PenggunaController::class)->parameters(['pengguna' => 'pengguna']); // F-02
        Route::get('/laporan/stok', [LaporanController::class, 'stok']);
        Route::get('/laporan/buku-terpopuler', [LaporanController::class, 'terpopuler']);
    });
});
