<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Tabel `pengembalian` — relasi 1:1 dengan peminjaman (BR-14: dikembalikan sekaligus).
 * denda = jumlah_hari_terlambat x jumlah buku x Rp1.000 (BR-03)
 */
class Pengembalian extends Model
{
    protected $table = 'pengembalian';
    protected $primaryKey = 'id_pengembalian';
    public $timestamps = false;

    protected $fillable = [
        'peminjaman_id', 'tanggal_kembali', 'jumlah_hari_terlambat', 'denda', 'status_denda',
    ];

    protected function casts(): array
    {
        return [
            'tanggal_kembali' => 'date:Y-m-d',
            'jumlah_hari_terlambat' => 'integer',
            'denda' => 'integer',
        ];
    }

    public function peminjaman(): BelongsTo
    {
        return $this->belongsTo(Peminjaman::class, 'peminjaman_id', 'id_peminjaman');
    }
}
