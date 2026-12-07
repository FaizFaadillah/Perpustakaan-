<?php

namespace App\Services;

use App\Models\Anggota;
use App\Models\Buku;
use App\Models\DetailPeminjaman;
use App\Models\Notifikasi;
use App\Models\Peminjaman;
use App\Models\Pengembalian;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Logika aturan bisnis yang dipakai di beberapa controller sekaligus
 * (pengajuan, konfirmasi, riwayat, katalog).
 */
class PeminjamanService
{
    /**
     * BR-13: pengajuan yang tidak dikonfirmasi dalam 24 jam diubah menjadi
     * Kedaluwarsa dan stok tersedianya dikembalikan. Dipanggil setiap kali
     * halaman katalog, daftar pengajuan, atau riwayat dibuka (tanpa cron).
     *
     * @return int jumlah pengajuan yang diubah menjadi kedaluwarsa
     */
    public function prosesKedaluwarsa(): int
    {
        $batas = Carbon::now()->subHours(config('perpustakaan.batas_konfirmasi_jam'));
        $sekarang = Carbon::now();

        $kueri = fn () => Peminjaman::where(fn ($q) => $q
            ->where(fn ($w) => $w->where('status', Peminjaman::MENUNGGU)->where('tanggal_pengajuan', '<=', $batas))
            ->orWhere(fn ($w) => $w->where('status', Peminjaman::SIAP_DIAMBIL)->where('batas_ambil', '<=', $sekarang)));

        // cek cepat tanpa transaksi; kalau tidak ada, selesai
        if (! $kueri()->exists()) {
            return 0;
        }

        return DB::transaction(function () use ($kueri) {
            $daftar = $kueri()->lockForUpdate()->get();

            foreach ($daftar as $peminjaman) {
                $this->jadikanKedaluwarsa($peminjaman);
            }

            return $daftar->count();
        });
    }

    /** Ubah ke kedaluwarsa, lepaskan stok, dan beri tahu anggota. */
    private function jadikanKedaluwarsa(Peminjaman $peminjaman): void
    {
        $tidakDiambil = $peminjaman->status === Peminjaman::SIAP_DIAMBIL;
        $peminjaman->status = Peminjaman::KEDALUWARSA;
        $peminjaman->save();
        $this->kembalikanStokTersedia($peminjaman);

        $this->kirimNotifikasiAnggota($peminjaman, 'kedaluwarsa', 'Pengajuan kedaluwarsa',
            $tidakDiambil
                ? "Buku pada {$peminjaman->kode_pinjam} tidak diambil sebelum batas waktu, pesanan dibatalkan otomatis."
                : "Pengajuan {$peminjaman->kode_pinjam} tidak diproses dalam 24 jam dan dibatalkan otomatis.",
            'pinjaman.html?tab=kedaluwarsa');
    }

    /**
     * Cek satu pengajuan: bila sudah lewat 24 jam, langsung jadikan kedaluwarsa.
     * Harus dipanggil di dalam DB::transaction dengan $peminjaman yang sudah di-lock.
     */
    public function sudahKedaluwarsa(Peminjaman $peminjaman): bool
    {
        $batas = match ($peminjaman->status) {
            Peminjaman::MENUNGGU => $peminjaman->tanggal_pengajuan->copy()
                ->addHours(config('perpustakaan.batas_konfirmasi_jam')),
            Peminjaman::SIAP_DIAMBIL => $peminjaman->batas_ambil,
            default => null,
        };

        if (! $batas || Carbon::now()->lessThan($batas)) {
            return false;
        }

        $this->jadikanKedaluwarsa($peminjaman);

        return true;
    }

    /**
     * Versi sudahKedaluwarsa() untuk dipakai di luar transaksi (mis. saat
     * menampilkan detail). Membuka transaksi + lock sendiri bila perlu.
     */
    public function sudahKedaluwarsaTanpaLock(Peminjaman $peminjaman): bool
    {
        if (! in_array($peminjaman->status, [Peminjaman::MENUNGGU, Peminjaman::SIAP_DIAMBIL], true)) {
            return false;
        }

        $hasil = DB::transaction(function () use ($peminjaman) {
            $terkunci = Peminjaman::lockForUpdate()->findOrFail($peminjaman->id_peminjaman);

            return $this->sudahKedaluwarsa($terkunci);
        });

        if ($hasil) {
            $peminjaman->refresh();
        }

        return $hasil;
    }

    /**
     * BR-06: pengajuan ditolak / dibatalkan / kedaluwarsa -> stok_tersedia + 1 per buku.
     */
    public function kembalikanStokTersedia(Peminjaman $peminjaman): void
    {
        $bukuIds = DetailPeminjaman::where('peminjaman_id', $peminjaman->id_peminjaman)->pluck('buku_id');

        Buku::whereIn('id_buku', $bukuIds)->lockForUpdate()->get()
            ->each(fn (Buku $buku) => $buku->increment('stok_tersedia'));
    }

    /**
     * Validasi anggota (BR-04 dan BR-07). Dipakai saat pengajuan dibuat
     * dan diperiksa ulang saat pustakawan mengonfirmasi.
     *
     * @return string|null alasan gagal, atau null jika anggota boleh meminjam
     */
    public function alasanTidakBolehMeminjam(Anggota $anggota): ?string
    {
        // BR-07
        if ($anggota->status !== 'aktif') {
            return 'Status keanggotaan tidak aktif.';
        }

        // BR-04: denda belum lunas
        $totalDenda = Pengembalian::where('status_denda', 'belum_lunas')
            ->whereHas('peminjaman', fn ($q) => $q->where('anggota_id', $anggota->id_anggota))
            ->sum('denda');

        if ($totalDenda > 0) {
            return 'Anggota masih memiliki denda belum lunas sebesar Rp'
                . number_format($totalDenda, 0, ',', '.') . '.';
        }

        // BR-04: pinjaman terlambat
        $adaTerlambat = Peminjaman::where('anggota_id', $anggota->id_anggota)
            ->where('status', Peminjaman::DIPINJAM)
            ->whereDate('tanggal_jatuh_tempo', '<', Carbon::today())
            ->exists();

        if ($adaTerlambat) {
            return 'Anggota masih memiliki pinjaman yang terlambat dikembalikan.';
        }

        return null;
    }

    /**
     * BR-01: jumlah buku yang sedang dipinjam + siap diambil + menunggu konfirmasi.
     */
    public function jumlahBukuAktif(int $anggotaId): int
    {
        return DetailPeminjaman::whereHas('peminjaman', function ($q) use ($anggotaId) {
            $q->where('anggota_id', $anggotaId)
              ->whereIn('status', Peminjaman::AKTIF);
        })->count();
    }

    // ================================================================ notifikasi

    /**
     * Simpan satu notifikasi. Bila $kunci diisi dan sudah pernah dibuat untuk
     * pengguna yang sama, notifikasi tidak dibuat ulang.
     */
    public function kirimNotifikasi(int $penggunaId, string $jenis, string $judul, string $pesan,
        ?string $tautan = null, ?string $kunci = null): void
    {
        if ($kunci && Notifikasi::where('pengguna_id', $penggunaId)->where('kunci', $kunci)->exists()) {
            return;
        }

        Notifikasi::create([
            'pengguna_id' => $penggunaId,
            'jenis' => $jenis,
            'judul' => $judul,
            'pesan' => $pesan,
            'tautan' => $tautan,
            'kunci' => $kunci,
            'dibaca' => false,
            'dibuat_pada' => Carbon::now(),
        ]);
    }

    /** Notifikasi ke pemilik transaksi (anggota). */
    public function kirimNotifikasiAnggota(Peminjaman $peminjaman, string $jenis, string $judul, string $pesan,
        ?string $tautan = null, ?string $kunci = null): void
    {
        $penggunaId = Anggota::whereKey($peminjaman->anggota_id)->value('pengguna_id');
        if ($penggunaId) {
            $this->kirimNotifikasi((int) $penggunaId, $jenis, $judul, $pesan, $tautan, $kunci);
        }
    }

    /**
     * Pengingat jatuh tempo (tanpa cron): dibuat saat anggota membuka notifikasi.
     * Satu pengingat per transaksi per hari (dijaga oleh kolom `kunci`).
     */
    public function buatPengingat(Anggota $anggota): void
    {
        $hariIni = Carbon::today();

        // denda belum lunas: diingatkan 1x per hari selama masih ada
        $totalDenda = (int) Pengembalian::where('status_denda', 'belum_lunas')
            ->whereHas('peminjaman', fn ($q) => $q->where('anggota_id', $anggota->id_anggota))
            ->sum('denda');
        if ($totalDenda > 0) {
            $this->kirimNotifikasi((int) $anggota->pengguna_id, 'denda', 'Masih ada denda',
                'Kamu masih punya denda Rp' . number_format($totalDenda, 0, ',', '.')
                . '. Lunasi tunai di meja layanan untuk bisa meminjam lagi.',
                'pinjaman.html?tab=selesai', 'denda-' . $anggota->id_anggota . '-' . $hariIni->format('Ymd'));
        }

        $daftar = Peminjaman::where('anggota_id', $anggota->id_anggota)
            ->where('status', Peminjaman::DIPINJAM)
            ->whereDate('tanggal_jatuh_tempo', '<=', $hariIni->copy()->addDay())
            ->get();

        foreach ($daftar as $p) {
            $sisa = (int) $hariIni->diffInDays($p->tanggal_jatuh_tempo->copy()->startOfDay(), false);
            [$jenis, $judul, $pesan] = match (true) {
                $sisa === 1 => ['jatuh_tempo', 'Jatuh tempo besok', "Kembalikan {$p->kode_pinjam} besok atau perpanjang 1× bila belum."],
                $sisa === 0 => ['jatuh_tempo', 'Jatuh tempo hari ini', "{$p->kode_pinjam} jatuh tempo hari ini. Denda berlaku mulai besok."],
                default => ['terlambat', 'Pinjaman terlambat', "{$p->kode_pinjam} terlambat " . abs($sisa) . ' hari. Estimasi denda Rp' . number_format($p->estimasi_denda, 0, ',', '.') . '.'],
            };
            $this->kirimNotifikasi((int) $anggota->pengguna_id, $jenis, $judul, $pesan,
                'pinjaman.html?tab=dipinjam', 'jt-' . $p->id_peminjaman . '-' . $hariIni->format('Ymd'));
        }
    }

    /** Kode pengajuan unik, contoh: PJ-261101-7KQ2 */
    public function buatKodePinjam(): string
    {
        do {
            $kode = 'PJ-' . Carbon::now()->format('ymd') . '-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 4));
        } while (Peminjaman::where('kode_pinjam', $kode)->exists());

        return $kode;
    }

    /** Relasi standar yang dimuat saat menampilkan satu transaksi. */
    public static function relasiLengkap(): array
    {
        return [
            'anggota:id_anggota,pengguna_id,nomor_anggota,no_hp,status',
            'anggota.pengguna:id_pengguna,nama,email',
            'petugas:id_pengguna,nama',
            'detail.buku:id_buku,kode_buku,judul,penulis,lokasi_rak',
            'pengembalian',
        ];
    }
}
