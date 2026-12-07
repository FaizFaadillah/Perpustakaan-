<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Tabel `ulasan` — rating 1–5 + komentar. 1 anggota hanya 1 ulasan per buku,
 * dan hanya boleh menulis bila pernah meminjam & mengembalikan buku tersebut.
 */
class Ulasan extends Model
{
    protected $table = 'ulasan';
    protected $primaryKey = 'id_ulasan';
    public $timestamps = false;

    protected $fillable = ['anggota_id', 'buku_id', 'bintang', 'komentar', 'dibuat_pada', 'diubah_pada'];

    protected function casts(): array
    {
        return [
            'bintang' => 'integer',
            'dibuat_pada' => 'datetime:Y-m-d H:i:s',
            'diubah_pada' => 'datetime:Y-m-d H:i:s',
        ];
    }

    public function anggota(): BelongsTo
    {
        return $this->belongsTo(Anggota::class, 'anggota_id', 'id_anggota');
    }

    public function buku(): BelongsTo
    {
        return $this->belongsTo(Buku::class, 'buku_id', 'id_buku');
    }
}
