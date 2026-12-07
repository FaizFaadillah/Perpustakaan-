<?php

/*
| Pesan validasi Bahasa Indonesia (hanya aturan yang dipakai proyek ini).
| Aturan lain yang tidak tercantum otomatis memakai pesan bawaan Laravel.
*/

return [
    'after_or_equal' => ':attribute harus tanggal setelah atau sama dengan :date.',
    'array' => ':attribute harus berupa daftar (array).',
    'boolean' => ':attribute harus bernilai true atau false.',
    'confirmed' => 'Konfirmasi :attribute tidak cocok.',
    'date' => ':attribute bukan tanggal yang valid.',
    'different' => ':attribute harus berbeda dengan :other.',
    'distinct' => ':attribute memiliki nilai yang duplikat.',
    'email' => ':attribute harus berupa alamat email yang valid.',
    'exists' => ':attribute yang dipilih tidak ditemukan.',
    'in' => ':attribute yang dipilih tidak valid.',
    'integer' => ':attribute harus berupa bilangan bulat.',
    'max' => [
        'array' => ':attribute maksimal berisi :max item.',
        'numeric' => ':attribute maksimal bernilai :max.',
        'string' => ':attribute maksimal :max karakter.',
    ],
    'min' => [
        'array' => ':attribute minimal berisi :min item.',
        'numeric' => ':attribute minimal bernilai :min.',
        'string' => ':attribute minimal :min karakter.',
    ],
    'regex' => 'Format :attribute tidak valid.',
    'required' => ':attribute wajib diisi.',
    'string' => ':attribute harus berupa teks.',
    'unique' => ':attribute sudah digunakan.',

    'attributes' => [
        'nama' => 'nama',
        'email' => 'email',
        'password' => 'password',
        'password_lama' => 'password lama',
        'password_baru' => 'password baru',
        'peran' => 'peran',
        'nama_kategori' => 'nama kategori',
        'kode_buku' => 'kode buku',
        'kategori_id' => 'kategori',
        'judul' => 'judul',
        'penulis' => 'penulis',
        'penerbit' => 'penerbit',
        'tahun_terbit' => 'tahun terbit',
        'stok' => 'stok',
        'stok_fisik' => 'stok fisik',
        'lokasi_rak' => 'lokasi rak',
        'nomor_anggota' => 'nomor anggota',
        'alamat' => 'alamat',
        'no_hp' => 'nomor HP',
        'tanggal_daftar' => 'tanggal daftar',
        'buku_ids' => 'daftar buku',
        'buku_ids.*' => 'buku',
        'alasan_penolakan' => 'alasan penolakan',
        'bayar_denda' => 'bayar denda',
        'status_denda' => 'status denda',
        'dari' => 'tanggal awal',
        'sampai' => 'tanggal akhir',
    ],
];
