<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Anggota;
use App\Models\Buku;
use App\Models\DetailPeminjaman;
use App\Models\Peminjaman;
use App\Models\Pengembalian;
use App\Services\PeminjamanService;
use Carbon\Carbon;

/**
 * F-12 Dashboard ringkasan (UC-12) — Admin & Pustakawan.
 */
class DashboardController extends Controller
{
    public function __construct(private PeminjamanService $service)
    {
    }

    /** GET /api/dashboard */
    public function index()
    {
        $this->service->prosesKedaluwarsa();

        $hariIni = Carbon::today();

        return $this->sukses([
            'buku' => [
                'judul_aktif' => Buku::where('status', 'aktif')->count(),
                'eksemplar_di_rak' => (int) Buku::where('status', 'aktif')->sum('stok_fisik'),
                'eksemplar_dipinjam' => DetailPeminjaman::whereHas('peminjaman',
                    fn ($q) => $q->where('status', Peminjaman::DIPINJAM))->count(),
            ],
            'anggota' => [
                'total' => Anggota::count(),
                'aktif' => Anggota::where('status', 'aktif')->count(),
            ],
            'peminjaman' => [
                'menunggu_konfirmasi' => Peminjaman::where('status', Peminjaman::MENUNGGU)->count(),
                'siap_diambil' => Peminjaman::where('status', Peminjaman::SIAP_DIAMBIL)->count(),
                'aktif' => Peminjaman::where('status', Peminjaman::DIPINJAM)->count(),
                'terlambat' => Peminjaman::where('status', Peminjaman::DIPINJAM)
                    ->whereDate('tanggal_jatuh_tempo', '<', $hariIni)->count(),
                'jatuh_tempo_hari_ini' => Peminjaman::where('status', Peminjaman::DIPINJAM)
                    ->whereDate('tanggal_jatuh_tempo', $hariIni)->count(),
            ],
            'denda' => [
                'belum_lunas' => (int) Pengembalian::where('status_denda', 'belum_lunas')->sum('denda'),
                'lunas_bulan_ini' => (int) Pengembalian::where('status_denda', 'lunas')
                    ->whereBetween('tanggal_kembali', [$hariIni->copy()->startOfMonth()->toDateString(), $hariIni->copy()->endOfMonth()->toDateString()])
                    ->sum('denda'),
            ],
            'pengajuan_terbaru' => Peminjaman::with(PeminjamanService::relasiLengkap())
                ->where('status', Peminjaman::MENUNGGU)
                ->orderBy('tanggal_pengajuan')
                ->limit(5)
                ->get(),
        ]);
    }
}
