<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Buku;
use App\Models\Peminjaman;
use App\Models\Pengguna;
use App\Models\Ulasan;
use Carbon\Carbon;
use Illuminate\Http\Request;

/**
 * Rating & ulasan buku.
 * Aturan: hanya anggota yang PERNAH meminjam dan sudah MENGEMBALIKAN buku itu
 * yang boleh menulis ulasan; 1 anggota = 1 ulasan per buku (bisa diubah/dihapus).
 */
class UlasanController extends Controller
{
    /** GET /api/katalog/{buku}/ulasan — ringkasan + daftar ulasan (semua peran) */
    public function index(Request $request, Buku $buku)
    {
        $daftar = Ulasan::with('anggota.pengguna:id_pengguna,nama')
            ->where('buku_id', $buku->id_buku)
            ->orderByDesc('dibuat_pada')
            ->get()
            ->map(fn (Ulasan $u) => [
                'id_ulasan' => $u->id_ulasan,
                'anggota_id' => $u->anggota_id,
                'nama' => $u->anggota?->pengguna?->nama ?? 'Anggota',
                'bintang' => $u->bintang,
                'komentar' => $u->komentar,
                'dibuat_pada' => $u->dibuat_pada?->format('Y-m-d H:i:s'),
                'diubah_pada' => $u->diubah_pada?->format('Y-m-d H:i:s'),
            ]);

        $sebaran = [];
        foreach ([5, 4, 3, 2, 1] as $n) {
            $sebaran[$n] = $daftar->where('bintang', $n)->count();
        }

        $data = [
            'rata_rata' => $daftar->count() ? round($daftar->avg('bintang'), 1) : 0,
            'jumlah' => $daftar->count(),
            'sebaran' => $sebaran,
            'daftar' => $daftar->values(),
            'boleh_ulas' => false,
            'ulasan_saya' => null,
        ];

        $pengguna = $request->user();
        if ($pengguna->peran === Pengguna::PERAN_ANGGOTA && $pengguna->anggota) {
            $data['boleh_ulas'] = $this->pernahMeminjam($pengguna->anggota->id_anggota, $buku->id_buku);
            $data['ulasan_saya'] = $daftar->firstWhere('anggota_id', $pengguna->anggota->id_anggota);
        }

        return $this->sukses($data);
    }

    /** POST /api/katalog/{buku}/ulasan   body: { "bintang": 5, "komentar": "..." } — anggota */
    public function simpan(Request $request, Buku $buku)
    {
        $data = $request->validate([
            'bintang' => 'required|integer|min:1|max:5',
            'komentar' => 'nullable|string|max:500',
        ], [
            'bintang.required' => 'Pilih jumlah bintang terlebih dahulu.',
        ]);

        $anggota = $request->user()->anggota;
        abort_if(! $anggota, 403, 'Akun ini belum terdaftar sebagai anggota.');

        if (! $this->pernahMeminjam($anggota->id_anggota, $buku->id_buku)) {
            return $this->gagal('Ulasan hanya bisa ditulis setelah kamu meminjam dan mengembalikan buku ini.', 403);
        }

        $ulasan = Ulasan::where('anggota_id', $anggota->id_anggota)->where('buku_id', $buku->id_buku)->first();
        $baru = ! $ulasan;

        $ulasan ??= new Ulasan(['anggota_id' => $anggota->id_anggota, 'buku_id' => $buku->id_buku, 'dibuat_pada' => Carbon::now()]);
        $ulasan->fill([
            'bintang' => $data['bintang'],
            'komentar' => $data['komentar'] ?? null,
            'diubah_pada' => $baru ? null : Carbon::now(),
        ])->save();

        return $this->sukses($ulasan, $baru ? 'Terima kasih, ulasan tersimpan.' : 'Ulasan diperbarui.', $baru ? 201 : 200);
    }

    /** DELETE /api/katalog/{buku}/ulasan — hapus ulasan sendiri */
    public function hapus(Request $request, Buku $buku)
    {
        $anggota = $request->user()->anggota;
        abort_if(! $anggota, 403);

        Ulasan::where('anggota_id', $anggota->id_anggota)->where('buku_id', $buku->id_buku)->delete();

        return $this->sukses(null, 'Ulasan dihapus.');
    }

    private function pernahMeminjam(int $anggotaId, int $bukuId): bool
    {
        return Peminjaman::where('anggota_id', $anggotaId)
            ->where('status', Peminjaman::SELESAI)
            ->whereHas('detail', fn ($q) => $q->where('buku_id', $bukuId))
            ->exists();
    }
}
