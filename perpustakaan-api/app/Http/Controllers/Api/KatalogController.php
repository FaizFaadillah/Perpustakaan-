<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Buku;
use App\Services\PeminjamanService;
use Illuminate\Http\Request;

/**
 * F-10 Cari Buku / Katalog (UC-10) — semua peran.
 * Hanya menampilkan buku berstatus aktif (alur 5.2).
 */
class KatalogController extends Controller
{
    public function __construct(private PeminjamanService $service)
    {
    }

    /** GET /api/katalog?q=&kategori_id=&tersedia=1&urut=judul|terbaru */
    public function index(Request $request)
    {
        $request->validate(['urut' => 'nullable|in:judul,terbaru']);

        // BR-13: pengajuan yang lewat 24 jam dilepas dulu agar stok yang tampil akurat
        $this->service->prosesKedaluwarsa();

        $query = Buku::with('kategori:id_kategori,nama_kategori')
            ->select('id_buku', 'kode_buku', 'kategori_id', 'judul', 'penulis', 'sinopsis', 'penerbit',
                'tahun_terbit', 'stok_tersedia', 'lokasi_rak')
            ->withAvg('ulasan as rating_rata', 'bintang')
            ->withCount('ulasan as jumlah_ulasan')
            ->where('status', 'aktif')
            ->when($request->filled('q'), function ($q) use ($request) {
                $kata = '%' . $request->q . '%';
                $q->where(fn ($w) => $w->where('judul', 'like', $kata)->orWhere('penulis', 'like', $kata));
            })
            ->when($request->filled('kategori_id'), fn ($q) => $q->where('kategori_id', $request->kategori_id))
            ->when($request->boolean('tersedia'), fn ($q) => $q->where('stok_tersedia', '>', 0));

        // tabel buku tidak punya timestamp; id terbesar = buku yang paling baru ditambahkan
        $data = ($request->input('urut') === 'terbaru'
                ? $query->orderByDesc('id_buku')
                : $query->orderBy('judul'))
            ->paginate($this->perPage());

        if ($data->total() === 0) {
            return $this->sukses($data, 'Buku tidak ditemukan.');
        }

        return $this->sukses($data);
    }

    /** GET /api/katalog/{id} */
    public function show(Buku $buku)
    {
        if ($buku->status !== 'aktif') {
            return $this->gagal('Buku tidak ditemukan.', 404);
        }

        $this->service->prosesKedaluwarsa();
        $buku->refresh()->load('kategori:id_kategori,nama_kategori')
            ->loadAvg('ulasan as rating_rata', 'bintang')
            ->loadCount('ulasan as jumlah_ulasan');

        // rak "buku serupa": kategori yang sama, yang masih tersedia lebih dulu
        $buku->serupa = Buku::where('status', 'aktif')
            ->where('kategori_id', $buku->kategori_id)
            ->where('id_buku', '!=', $buku->id_buku)
            ->withAvg('ulasan as rating_rata', 'bintang')
            ->orderByDesc('stok_tersedia')->orderBy('judul')
            ->limit(6)
            ->get(['id_buku', 'judul', 'penulis', 'stok_tersedia', 'lokasi_rak', 'kategori_id']);

        return $this->sukses($buku->makeHidden(['stok_fisik', 'status']));
    }
}
