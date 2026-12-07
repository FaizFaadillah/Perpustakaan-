<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

/**
 * Tabel `pengguna` — akun login untuk admin, pustakawan, dan anggota.
 * Nama hanya disimpan di sini (tidak dobel di tabel anggota).
 */
class Pengguna extends Authenticatable
{
    use HasApiTokens;

    public const PERAN_ADMIN = 'admin';
    public const PERAN_PUSTAKAWAN = 'pustakawan';
    public const PERAN_ANGGOTA = 'anggota';

    protected $table = 'pengguna';
    protected $primaryKey = 'id_pengguna';
    public $timestamps = false;

    protected $fillable = ['nama', 'email', 'password', 'peran'];

    protected $hidden = ['password'];

    protected function casts(): array
    {
        return [
            // otomatis di-hash dengan bcrypt saat diisi teks biasa (NF-01)
            'password' => 'hashed',
        ];
    }

    public function anggota(): HasOne
    {
        return $this->hasOne(Anggota::class, 'pengguna_id', 'id_pengguna');
    }

    public function punyaPeran(string ...$peran): bool
    {
        return in_array($this->peran, $peran, true);
    }
}
