<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Tabel `buku` — stok dua tingkat (BR-06):
 *  - stok_fisik    : buku yang benar-benar ada di rak
 *  - stok_tersedia : buku yang masih bisa diajukan (sudah dikurangi pengajuan yang menunggu)
 */
class Buku extends Model
{
    protected $table = 'buku';
    protected $primaryKey = 'id_buku';
    public $timestamps = false;

    protected $fillable = [
        'kode_buku', 'kategori_id', 'judul', 'penulis', 'sinopsis', 'penerbit', 'tahun_terbit',
        'stok_fisik', 'stok_tersedia', 'lokasi_rak', 'status',
    ];

    protected function casts(): array
    {
        return [
            'stok_fisik' => 'integer',
            'stok_tersedia' => 'integer',
            'tahun_terbit' => 'integer',
        ];
    }

    public function kategori(): BelongsTo
    {
        return $this->belongsTo(Kategori::class, 'kategori_id', 'id_kategori');
    }

    public function detailPeminjaman(): HasMany
    {
        return $this->hasMany(DetailPeminjaman::class, 'buku_id', 'id_buku');
    }

    public function ulasan(): HasMany
    {
        return $this->hasMany(Ulasan::class, 'buku_id', 'id_buku');
    }
}
