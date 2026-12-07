<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * Tabel `peminjaman` — 1 transaksi = 1 pengajuan, berisi 1–3 buku.
 *
 * Siklus status:
 *   menunggu_konfirmasi -> siap_diambil -> dipinjam -> selesai
 *   menunggu_konfirmasi -> ditolak | dibatalkan | kedaluwarsa
 *   siap_diambil        -> kedaluwarsa (tidak diambil sebelum batas_ambil)
 */
class Peminjaman extends Model
{
    public const MENUNGGU = 'menunggu_konfirmasi';
    public const SIAP_DIAMBIL = 'siap_diambil';
    public const DIPINJAM = 'dipinjam';
    public const SELESAI = 'selesai';
    public const DITOLAK = 'ditolak';
    public const DIBATALKAN = 'dibatalkan';
    public const KEDALUWARSA = 'kedaluwarsa';

    public const SEMUA_STATUS = [
        self::MENUNGGU, self::SIAP_DIAMBIL, self::DIPINJAM, self::SELESAI,
        self::DITOLAK, self::DIBATALKAN, self::KEDALUWARSA,
    ];

    /** Status yang masih "memegang" buku: dihitung untuk kuota (BR-01) & stok dicadangkan. */
    public const AKTIF = [self::MENUNGGU, self::SIAP_DIAMBIL, self::DIPINJAM];

    protected $table = 'peminjaman';
    protected $primaryKey = 'id_peminjaman';
    public $timestamps = false;

    protected $fillable = [
        'kode_pinjam', 'anggota_id', 'petugas_id', 'tanggal_pengajuan', 'batas_ambil', 'diserahkan_pada', 'tanggal_pinjam',
        'tanggal_jatuh_tempo', 'status', 'alasan_penolakan', 'jumlah_perpanjangan',
    ];

    /** Kolom hitungan yang ikut dikirim ke frontend. */
    protected $appends = ['batas_konfirmasi', 'terlambat', 'hari_terlambat', 'estimasi_denda'];

    protected function casts(): array
    {
        return [
            'tanggal_pengajuan' => 'datetime:Y-m-d H:i:s',
            'batas_ambil' => 'datetime:Y-m-d H:i:s',
            'diserahkan_pada' => 'datetime:Y-m-d H:i:s',
            'tanggal_pinjam' => 'date:Y-m-d',
            'tanggal_jatuh_tempo' => 'date:Y-m-d',
            'jumlah_perpanjangan' => 'integer',
        ];
    }

    // ------------------------------------------------------------------ relasi

    public function anggota(): BelongsTo
    {
        return $this->belongsTo(Anggota::class, 'anggota_id', 'id_anggota');
    }

    public function petugas(): BelongsTo
    {
        return $this->belongsTo(Pengguna::class, 'petugas_id', 'id_pengguna');
    }

    public function detail(): HasMany
    {
        return $this->hasMany(DetailPeminjaman::class, 'peminjaman_id', 'id_peminjaman');
    }

    public function pengembalian(): HasOne
    {
        return $this->hasOne(Pengembalian::class, 'peminjaman_id', 'id_peminjaman');
    }

    // ---------------------------------------------------------- kolom hitungan

    /** Batas waktu pustakawan mengonfirmasi (BR-13); hanya untuk status menunggu. */
    public function getBatasKonfirmasiAttribute(): ?string
    {
        if ($this->status !== self::MENUNGGU || ! $this->tanggal_pengajuan) {
            return null;
        }

        return $this->tanggal_pengajuan->copy()
            ->addHours(config('perpustakaan.batas_konfirmasi_jam'))
            ->format('Y-m-d H:i:s');
    }

    /** Jumlah hari terlambat sampai hari ini (hanya untuk yang masih dipinjam). */
    public function getHariTerlambatAttribute(): int
    {
        if ($this->status !== self::DIPINJAM || ! $this->tanggal_jatuh_tempo) {
            return 0;
        }

        return self::hitungHariTerlambat($this->tanggal_jatuh_tempo, Carbon::today());
    }

    public function getTerlambatAttribute(): bool
    {
        return $this->hari_terlambat > 0;
    }

    /** Perkiraan denda bila buku dikembalikan hari ini. */
    public function getEstimasiDendaAttribute(): int
    {
        if ($this->hari_terlambat === 0) {
            return 0;
        }

        $jumlahBuku = $this->relationLoaded('detail') ? $this->detail->count() : $this->detail()->count();

        return self::hitungDenda($this->hari_terlambat, $jumlahBuku);
    }

    // ------------------------------------------------------------------ helper

    public static function hitungHariTerlambat($jatuhTempo, $tanggalKembali): int
    {
        $jatuhTempo = Carbon::parse($jatuhTempo)->startOfDay();
        $tanggalKembali = Carbon::parse($tanggalKembali)->startOfDay();

        return $tanggalKembali->greaterThan($jatuhTempo)
            ? (int) $jatuhTempo->diffInDays($tanggalKembali)
            : 0;
    }

    /** BR-03: denda = hari terlambat x jumlah buku x Rp1.000 */
    public static function hitungDenda(int $hariTerlambat, int $jumlahBuku): int
    {
        return $hariTerlambat * $jumlahBuku * (int) config('perpustakaan.denda_per_hari');
    }
}
