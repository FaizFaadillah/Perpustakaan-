<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Buku;
use App\Models\Peminjaman;
use App\Models\Pengembalian;
use App\Services\PeminjamanService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * F-13 Laporan (UC-13).
 *  - peminjaman & denda : Admin dan Pustakawan
 *  - stok & terpopuler  : khusus Admin (diatur di routes/api.php)
 * Data dikirim lengkap (tanpa halaman) agar bisa langsung dicetak frontend.
 * Filter periode: ?dari=YYYY-MM-DD&sampai=YYYY-MM-DD (default: bulan ini)
 */
class LaporanController extends Controller
{
    public function __construct(private PeminjamanService $service)
    {
    }

    /** GET /api/laporan/peminjaman?dari=&sampai=&status= */
    public function peminjaman(Request $request)
    {
        $request->validate([
            'status' => ['nullable', Rule::in(Peminjaman::SEMUA_STATUS)],
        ] + $this->aturanPeriode());
        [$dari, $sampai] = $this->periode($request);

        $this->service->prosesKedaluwarsa();

        $daftar = Peminjaman::with(PeminjamanService::relasiLengkap())
            ->whereDate('tanggal_pengajuan', '>=', $dari)
            ->whereDate('tanggal_pengajuan', '<=', $sampai)
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->status))
            ->orderBy('tanggal_pengajuan')
            ->get();

        $perStatus = collect(Peminjaman::SEMUA_STATUS)
            ->mapWithKeys(fn ($s) => [$s => $daftar->where('status', $s)->count()]);

        return $this->sukses([
            'periode' => ['dari' => $dari, 'sampai' => $sampai],
            'ringkasan' => [
                'total_transaksi' => $daftar->count(),
                'total_buku' => $daftar->sum(fn ($p) => $p->detail->count()),
                'per_status' => $perStatus,
            ],
            'daftar' => $daftar,
        ]);
    }

    /** GET /api/laporan/denda?dari=&sampai=&status_denda= */
    public function denda(Request $request)
    {
        $request->validate([
            'status_denda' => 'nullable|in:lunas,belum_lunas',
        ] + $this->aturanPeriode());
        [$dari, $sampai] = $this->periode($request);

        $daftar = Pengembalian::with([
                'peminjaman:id_peminjaman,kode_pinjam,anggota_id,tanggal_pinjam,tanggal_jatuh_tempo',
                'peminjaman.anggota:id_anggota,pengguna_id,nomor_anggota',
                'peminjaman.anggota.pengguna:id_pengguna,nama',
                'peminjaman.detail.buku:id_buku,judul',
            ])
            ->where('denda', '>', 0)
            ->whereBetween('tanggal_kembali', [$dari, $sampai])
            ->when($request->filled('status_denda'), fn ($q) => $q->where('status_denda', $request->status_denda))
            ->orderBy('tanggal_kembali')
            ->get();

        return $this->sukses([
            'periode' => ['dari' => $dari, 'sampai' => $sampai],
            'ringkasan' => [
                'jumlah_transaksi_berdenda' => $daftar->count(),
                'total_denda' => (int) $daftar->sum('denda'),
                'total_lunas' => (int) $daftar->where('status_denda', 'lunas')->sum('denda'),
                'total_belum_lunas' => (int) $daftar->where('status_denda', 'belum_lunas')->sum('denda'),
            ],
            'daftar' => $daftar,
        ]);
    }

    /** GET /api/laporan/stok?kategori_id=&status= — khusus Admin */
    public function stok(Request $request)
    {
        $this->service->prosesKedaluwarsa();

        $daftar = Buku::with('kategori:id_kategori,nama_kategori')
            ->withCount([
                'detailPeminjaman as sedang_dipinjam' => fn ($q) => $q->whereHas('peminjaman',
                    fn ($p) => $p->where('status', Peminjaman::DIPINJAM)),
                'detailPeminjaman as dicadangkan' => fn ($q) => $q->whereHas('peminjaman',
                    fn ($p) => $p->whereIn('status', [Peminjaman::MENUNGGU, Peminjaman::SIAP_DIAMBIL])),
            ])
            ->when($request->filled('kategori_id'), fn ($q) => $q->where('kategori_id', $request->kategori_id))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->status))
            ->orderBy('judul')
            ->get()
            ->each(fn ($b) => $b->total_eksemplar = $b->stok_fisik + $b->sedang_dipinjam);

        return $this->sukses([
            'tanggal_cetak' => Carbon::now()->format('Y-m-d H:i:s'),
            'ringkasan' => [
                'jumlah_judul' => $daftar->count(),
                'total_eksemplar' => $daftar->sum('total_eksemplar'),
                'di_rak' => $daftar->sum('stok_fisik'),
                'tersedia_untuk_diajukan' => $daftar->sum('stok_tersedia'),
                'sedang_dipinjam' => $daftar->sum('sedang_dipinjam'),
                'stok_habis' => $daftar->where('stok_tersedia', 0)->count(),
            ],
            'daftar' => $daftar,
        ]);
    }

    /** GET /api/laporan/buku-terpopuler?dari=&sampai=&limit=10 — khusus Admin */
    public function terpopuler(Request $request)
    {
        $request->validate(['limit' => 'nullable|integer|min:1|max:100'] + $this->aturanPeriode());
        [$dari, $sampai] = $this->periode($request);
        $limit = (int) $request->input('limit', 10);

        // dihitung dari buku yang benar-benar diserahkan (dipinjam/selesai), berdasarkan tanggal pinjam
        $daftar = Buku::with('kategori:id_kategori,nama_kategori')
            ->select('id_buku', 'kode_buku', 'kategori_id', 'judul', 'penulis')
            ->withCount(['detailPeminjaman as jumlah_dipinjam' => fn ($q) => $q->whereHas('peminjaman',
                fn ($p) => $p->whereIn('status', [Peminjaman::DIPINJAM, Peminjaman::SELESAI])
                    ->whereBetween('tanggal_pinjam', [$dari, $sampai]))])
            ->orderByDesc('jumlah_dipinjam')
            ->orderBy('judul')
            ->get()
            ->filter(fn ($b) => $b->jumlah_dipinjam > 0)
            ->take($limit)
            ->values();

        return $this->sukses([
            'periode' => ['dari' => $dari, 'sampai' => $sampai],
            'daftar' => $daftar,
        ]);
    }

    private function aturanPeriode(): array
    {
        return [
            'dari' => 'nullable|date',
            'sampai' => 'nullable|date|after_or_equal:dari',
        ];
    }

    /** @return array{0:string,1:string} */
    private function periode(Request $request): array
    {
        $dari = $request->filled('dari')
            ? Carbon::parse($request->dari)->toDateString()
            : Carbon::today()->startOfMonth()->toDateString();
        $sampai = $request->filled('sampai')
            ? Carbon::parse($request->sampai)->toDateString()
            : Carbon::today()->endOfMonth()->toDateString();

        return [$dari, $sampai];
    }
}
