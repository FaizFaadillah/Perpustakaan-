<?php

/*
|--------------------------------------------------------------------------
| Aturan bisnis perpustakaan
|--------------------------------------------------------------------------
| Angka-angka di sini diambil dari dokumen rancangan (Bab 2 Aturan Bisnis).
| Ubah di sini saja bila aturan berubah — tidak perlu mencari di controller.
*/

return [
    'maks_buku_dipinjam' => 3,      // BR-01
    'lama_pinjam_hari' => 7,        // BR-02
    'denda_per_hari' => 1000,       // BR-03 (rupiah per hari per buku)
    'tambahan_perpanjangan_hari' => 7, // BR-08
    'maks_perpanjangan' => 1,       // BR-08
    'batas_konfirmasi_jam' => 24,   // BR-13
    'batas_ambil_jam' => 24,        // buku "siap diambil" wajib diambil dalam 24 jam
];
