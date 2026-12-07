<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Anggota;
use App\Models\Buku;
use Illuminate\Http\Request;

/**
 * Favorit (storyboard "Ruang Baca", Frame 06 & 11) — khusus Anggota.
 * Anggota menyimpan buku yang ingin dipinjam nanti. Tidak memengaruhi stok.
 */
class FavoritController extends Controller
{
    /**
     * GET /api/favorit
     * Daftar buku favorit (hanya buku aktif), terbaru disimpan di atas.
     * Tidak berhalaman karena jumlahnya kecil; frontend juga memakai
     * daftar id-nya untuk menandai tombol "Simpan ke Favorit".
     */
    public function index(Request $request)
    {
        $data = $this->anggota($request)->favorit()
            ->with('kategori:id_kategori,nama_kategori')
            ->select('buku.id_buku', 'kode_buku', 'kategori_id', 'judul', 'penulis', 'sinopsis', 'penerbit',
                'tahun_terbit', 'stok_tersedia', 'lokasi_rak')
            ->where('buku.status', 'aktif')
            ->orderByPivot('dibuat_pada', 'desc')
            ->get()
            ->each(fn (Buku $b) => $b->makeHidden('pivot'));

        return $this->sukses($data);
    }

    /** POST /api/favorit/{id_buku} — tidak masalah bila sudah ada (idempotent) */
    public function store(Request $request, Buku $buku)
    {
        if ($buku->status !== 'aktif') {
            return $this->gagal('Buku tidak ditemukan.', 404);
        }

        $this->anggota($request)->favorit()->syncWithoutDetaching([$buku->id_buku]);

        return $this->sukses(['id_buku' => $buku->id_buku], 'Buku disimpan ke Favorit.', 201);
    }

    /** DELETE /api/favorit/{id_buku} */
    public function destroy(Request $request, Buku $buku)
    {
        $this->anggota($request)->favorit()->detach($buku->id_buku);

        return $this->sukses(['id_buku' => $buku->id_buku], 'Buku dihapus dari Favorit.');
    }

    private function anggota(Request $request): Anggota
    {
        $anggota = $request->user()->anggota;
        abort_if(! $anggota, 403, 'Akun ini belum terdaftar sebagai anggota.');

        return $anggota;
    }
}
