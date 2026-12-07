<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Buku;
use App\Models\Peminjaman;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * F-04 Kelola Buku beserta stok (UC-05) — Admin & Pustakawan.
 *
 * Aturan stok saat input/ubah data buku:
 *  - Tambah buku: stok_fisik = stok_tersedia = nilai "stok".
 *  - Ubah buku: pustakawan mengisi stok_fisik baru; selisihnya ikut
 *    ditambahkan/dikurangkan ke stok_tersedia, sehingga buku yang sedang
 *    dicadangkan pengajuan tetap aman (BR-06).
 */
class BukuController extends Controller
{
    /** GET /api/buku?q=&kategori_id=&status= (semua buku, termasuk nonaktif) */
    public function index(Request $request)
    {
        $data = Buku::with('kategori:id_kategori,nama_kategori')
            ->when($request->filled('q'), function ($q) use ($request) {
                $kata = '%' . $request->q . '%';
                $q->where(fn ($w) => $w->where('judul', 'like', $kata)
                    ->orWhere('penulis', 'like', $kata)
                    ->orWhere('kode_buku', 'like', $kata));
            })
            ->when($request->filled('kategori_id'), fn ($q) => $q->where('kategori_id', $request->kategori_id))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->status))
            ->orderBy('judul')
            ->paginate($this->perPage());

        return $this->sukses($data);
    }

    /** GET /api/buku/{id} */
    public function show(Buku $buku)
    {
        $buku->load('kategori:id_kategori,nama_kategori');
        $buku->sedang_dipinjam = $this->jumlahPerStatus($buku, Peminjaman::DIPINJAM);
        $buku->dicadangkan = $this->jumlahPerStatus($buku, [Peminjaman::MENUNGGU, Peminjaman::SIAP_DIAMBIL]);

        return $this->sukses($buku);
    }

    /** POST /api/buku */
    public function store(Request $request)
    {
        $data = $request->validate($this->aturan() + [
            'kode_buku' => 'required|string|max:20|unique:buku,kode_buku',
            'stok' => 'required|integer|min:0|max:10000',
        ]);

        $data['stok_fisik'] = $data['stok'];
        $data['stok_tersedia'] = $data['stok'];
        $data['status'] = 'aktif';
        unset($data['stok']);

        $buku = Buku::create($data);

        return $this->sukses($buku->load('kategori:id_kategori,nama_kategori'), 'Buku berhasil ditambahkan.', 201);
    }

    /** PUT /api/buku/{id} */
    public function update(Request $request, Buku $buku)
    {
        $data = $request->validate($this->aturan() + [
            'kode_buku' => [
                'required', 'string', 'max:20',
                Rule::unique('buku', 'kode_buku')->ignore($buku->id_buku, 'id_buku'),
            ],
            'stok_fisik' => 'required|integer|min:0|max:10000',
        ]);

        return DB::transaction(function () use ($data, $buku) {
            $buku = Buku::lockForUpdate()->findOrFail($buku->id_buku);

            $selisih = $data['stok_fisik'] - $buku->stok_fisik;
            $tersediaBaru = $buku->stok_tersedia + $selisih;

            if ($tersediaBaru < 0) {
                $dicadangkan = $buku->stok_fisik - $buku->stok_tersedia;

                return $this->gagal(
                    "Stok fisik minimal {$dicadangkan} karena ada {$dicadangkan} buku yang sedang dicadangkan pengajuan.",
                    422,
                    ['stok_fisik' => ["Stok fisik minimal {$dicadangkan}."]]
                );
            }

            $data['stok_tersedia'] = $tersediaBaru;
            $buku->update($data);

            return $this->sukses($buku->load('kategori:id_kategori,nama_kategori'), 'Buku berhasil diperbarui.');
        });
    }

    /**
     * DELETE /api/buku/{id}
     * BR-09: buku yang sudah punya riwayat transaksi tidak dihapus, hanya dinonaktifkan.
     */
    public function destroy(Buku $buku)
    {
        if ($this->jumlahPerStatus($buku, [Peminjaman::MENUNGGU, Peminjaman::SIAP_DIAMBIL]) > 0) {
            return $this->gagal('Buku masih dicadangkan untuk pengajuan (menunggu / siap diambil). Proses pengajuan tersebut dahulu.', 409);
        }

        if ($buku->detailPeminjaman()->exists()) {
            $buku->update(['status' => 'nonaktif']);

            return $this->sukses(
                $buku,
                'Buku sudah memiliki riwayat transaksi sehingga tidak dihapus, melainkan dinonaktifkan.'
            );
        }

        $buku->delete();

        return $this->sukses(null, 'Buku berhasil dihapus.');
    }

    /** PATCH /api/buku/{id}/status  body: { "status": "aktif" | "nonaktif" } */
    public function ubahStatus(Request $request, Buku $buku)
    {
        $data = $request->validate([
            'status' => 'required|in:aktif,nonaktif',
        ]);

        if ($data['status'] === 'nonaktif' && $this->jumlahPerStatus($buku, [Peminjaman::MENUNGGU, Peminjaman::SIAP_DIAMBIL]) > 0) {
            return $this->gagal('Buku masih dicadangkan untuk pengajuan (menunggu / siap diambil). Proses pengajuan tersebut dahulu.', 409);
        }

        $buku->update($data);

        return $this->sukses($buku, $data['status'] === 'aktif' ? 'Buku diaktifkan.' : 'Buku dinonaktifkan.');
    }

    private function aturan(): array
    {
        return [
            'kategori_id' => 'required|integer|exists:kategori,id_kategori',
            'judul' => 'required|string|max:200',
            'penulis' => 'required|string|max:100',
            'sinopsis' => 'nullable|string|max:2000',
            'penerbit' => 'nullable|string|max:100',
            'tahun_terbit' => 'nullable|integer|min:1901|max:' . (date('Y') + 1),
            'lokasi_rak' => 'nullable|string|max:20',
        ];
    }

    private function jumlahPerStatus(Buku $buku, string|array $status): int
    {
        return $buku->detailPeminjaman()
            ->whereHas('peminjaman', fn ($q) => $q->whereIn('status', (array) $status))
            ->count();
    }
}
