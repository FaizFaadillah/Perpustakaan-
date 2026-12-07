<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Tabel `notifikasi` — pemberitahuan untuk satu pengguna
 * (pengajuan siap diambil / ditolak / kedaluwarsa, pengingat jatuh tempo, ajakan ulasan).
 * Kolom `kunci` mencegah notifikasi yang sama dibuat dua kali.
 */
class Notifikasi extends Model
{
    protected $table = 'notifikasi';
    protected $primaryKey = 'id_notifikasi';
    public $timestamps = false;

    protected $fillable = ['pengguna_id', 'jenis', 'judul', 'pesan', 'tautan', 'kunci', 'dibaca', 'dibuat_pada'];

    protected $hidden = ['kunci'];

    protected function casts(): array
    {
        return [
            'dibaca' => 'boolean',
            'dibuat_pada' => 'datetime:Y-m-d H:i:s',
        ];
    }
}
