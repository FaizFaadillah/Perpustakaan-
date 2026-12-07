<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Tabel `anggota` — relasi 1:1 dengan pengguna (nama diambil dari pengguna).
 */
class Anggota extends Model
{
    protected $table = 'anggota';
    protected $primaryKey = 'id_anggota';
    public $timestamps = false;

    protected $fillable = [
        'pengguna_id', 'nomor_anggota', 'alamat', 'no_hp', 'tanggal_daftar', 'status',
    ];

    protected function casts(): array
    {
        return [
            'tanggal_daftar' => 'date:Y-m-d',
        ];
    }

    public function pengguna(): BelongsTo
    {
        return $this->belongsTo(Pengguna::class, 'pengguna_id', 'id_pengguna');
    }

    public function peminjaman(): HasMany
    {
        return $this->hasMany(Peminjaman::class, 'anggota_id', 'id_anggota');
    }

    /** Buku yang disimpan anggota ke Favorit (tabel penghubung `favorit`). */
    public function favorit(): BelongsToMany
    {
        return $this->belongsToMany(Buku::class, 'favorit', 'anggota_id', 'buku_id')
            ->withPivot('dibuat_pada');
    }

    public function ulasan(): HasMany
    {
        return $this->hasMany(Ulasan::class, 'anggota_id', 'id_anggota');
    }
}
