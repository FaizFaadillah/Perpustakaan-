<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Buku;
use App\Models\Peminjaman;
use App\Models\Pengembalian;
use App\Services\PeminjamanService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * F-08 Pengembalian, F-09 Hitung denda otomatis, pelunasan denda
 * (UC-09, alur 5.6 & 5.7, BR-03, BR-06, BR-14) — Pustakawan.
 */
class PengembalianController extends Controller
{
    /**
     * GET /api/peminjaman/{id}/cek-pengembalian
     * Pratinjau denda bila buku dikembalikan hari ini (dipakai form pengembalian
     * sebelum pustakawan menekan tombol konfirmasi).
     */
    public function cek(Peminjaman $peminjaman)
    {
        if ($peminjaman->status !== Peminjaman::DIPINJAM) {
            return $this->gagal('Transaksi ini tidak sedang dipinjam (status: ' . $peminjaman->status . ').', 422);
        }

        $peminjaman->load(PeminjamanService::relasiLengkap());

        return $this->sukses([
            'peminjaman' => $peminjaman,
            'rincian_denda' => $this->rincianDenda($peminjaman, Carbon::today()),
        ]);
    }

    /**
     * POST /api/peminjaman/{id}/kembalikan   body: { "bayar_denda": true|false }
     * Seluruh buku dalam transaksi dikembalikan sekaligus (BR-14).
     */
    public function kembalikan(Request $request, Peminjaman $peminjaman)
    {
        $data = $request->validate([
            'bayar_denda' => 'sometimes|boolean',
        ]);
        $bayarSekarang = (bool) ($data['bayar_denda'] ?? false);

        return DB::transaction(function () use ($peminjaman, $bayarSekarang) {
            $peminjaman = Peminjaman::lockForUpdate()->findOrFail($peminjaman->id_peminjaman);

            if ($peminjaman->status !== Peminjaman::DIPINJAM) {
                return $this->gagal('Transaksi ini tidak sedang dipinjam (status: ' . $peminjaman->status . ').', 422);
            }

            $rincian = $this->rincianDenda($peminjaman, Carbon::today());

            // denda Rp0 -> langsung lunas; ada denda -> lunas bila dibayar tunai saat itu
            $statusDenda = ($rincian['denda'] === 0 || $bayarSekarang) ? 'lunas' : 'belum_lunas';

            Pengembalian::create([
                'peminjaman_id' => $peminjaman->id_peminjaman,
                'tanggal_kembali' => $rincian['tanggal_kembali'],
                'jumlah_hari_terlambat' => $rincian['hari_terlambat'],
                'denda' => $rincian['denda'],
                'status_denda' => $statusDenda,
            ]);

            // BR-06: saat dikembalikan, stok fisik dan stok tersedia sama-sama bertambah
            $bukuIds = $peminjaman->detail()->pluck('buku_id');
            Buku::whereIn('id_buku', $bukuIds)->lockForUpdate()->get()->each(function (Buku $buku) {
                $buku->stok_fisik += 1;
                $buku->stok_tersedia += 1;
                $buku->save();
            });

            $peminjaman->status = Peminjaman::SELESAI;
            $peminjaman->save();

            // beri tahu anggota soal denda (dibayar tunai di meja layanan)
            if ($rincian['denda'] > 0) {
                $rp = 'Rp' . number_format($rincian['denda'], 0, ',', '.');
                $statusDenda === 'lunas'
                    ? app(PeminjamanService::class)->kirimNotifikasiAnggota($peminjaman, 'lunas', 'Denda sudah dibayar',
                        "Denda {$rp} untuk {$peminjaman->kode_pinjam} sudah dibayar. Terima kasih.", 'pinjaman.html?tab=selesai')
                    : app(PeminjamanService::class)->kirimNotifikasiAnggota($peminjaman, 'denda', 'Denda belum lunas',
                        "Denda {$peminjaman->kode_pinjam} sebesar {$rp} ({$rincian['hari_terlambat']} hari terlambat). Lunasi tunai di meja layanan agar bisa meminjam lagi.",
                        'pinjaman.html?tab=selesai');
            }

            // ajak anggota memberi ulasan untuk buku yang baru dibaca
            $judul = $peminjaman->detail()->with('buku:id_buku,judul')->get()->pluck('buku.judul')->implode(', ');
            $bukuPertama = $peminjaman->detail()->value('buku_id');
            app(PeminjamanService::class)->kirimNotifikasiAnggota($peminjaman, 'ulasan', 'Bagaimana bukunya?',
                "Terima kasih sudah mengembalikan {$judul}. Beri rating & ulasan untuk membantu anggota lain.",
                'detail-buku.html?id=' . $bukuPertama . '#ulasan');

            $pesan = $rincian['denda'] === 0
                ? 'Pengembalian berhasil. Tidak ada denda.'
                : 'Pengembalian berhasil. Denda Rp' . number_format($rincian['denda'], 0, ',', '.')
                    . ($statusDenda === 'lunas' ? ' sudah dibayar.' : ' belum dibayar.');

            return $this->sukses([
                'peminjaman' => $peminjaman->load(PeminjamanService::relasiLengkap()),
                'rincian_denda' => $rincian,
            ], $pesan);
        });
    }

    /** GET /api/denda?status_denda=belum_lunas&q= — daftar denda (hanya yang nominalnya > 0) */
    public function daftarDenda(Request $request)
    {
        $request->validate(['status_denda' => 'nullable|in:lunas,belum_lunas']);

        $query = Pengembalian::with([
                'peminjaman:id_peminjaman,kode_pinjam,anggota_id,tanggal_pinjam,tanggal_jatuh_tempo',
                'peminjaman.anggota:id_anggota,pengguna_id,nomor_anggota',
                'peminjaman.anggota.pengguna:id_pengguna,nama',
            ])
            ->where('denda', '>', 0)
            ->when($request->filled('status_denda'), fn ($q) => $q->where('status_denda', $request->status_denda))
            ->when($request->filled('q'), function ($q) use ($request) {
                $kata = '%' . $request->q . '%';
                $q->whereHas('peminjaman', function ($p) use ($kata) {
                    $p->where('kode_pinjam', 'like', $kata)
                      ->orWhereHas('anggota', fn ($a) => $a->where('nomor_anggota', 'like', $kata)
                          ->orWhereHas('pengguna', fn ($u) => $u->where('nama', 'like', $kata)));
                });
            })
            ->orderByDesc('id_pengembalian');

        $data = $query->paginate($this->perPage());

        return $this->sukses($data, 'Total denda belum lunas: Rp' . number_format(
            (int) Pengembalian::where('status_denda', 'belum_lunas')->sum('denda'), 0, ',', '.'
        ));
    }

    /** POST /api/denda/{id_pengembalian}/lunasi — alur 5.7 */
    public function lunasi(Pengembalian $pengembalian)
    {
        return DB::transaction(function () use ($pengembalian) {
            $pengembalian = Pengembalian::lockForUpdate()->findOrFail($pengembalian->id_pengembalian);

            if ($pengembalian->status_denda === 'lunas') {
                return $this->gagal('Denda ini sudah lunas.', 422);
            }

            $pengembalian->status_denda = 'lunas';
            $pengembalian->save();

            $peminjaman = $pengembalian->peminjaman;
            app(PeminjamanService::class)->kirimNotifikasiAnggota($peminjaman, 'lunas', 'Denda lunas',
                "Denda {$peminjaman->kode_pinjam} sebesar Rp" . number_format($pengembalian->denda, 0, ',', '.')
                . ' sudah lunas. Kamu bisa mengajukan peminjaman lagi.', 'katalog.html');

            return $this->sukses(
                $pengembalian->load('peminjaman.anggota.pengguna:id_pengguna,nama'),
                'Denda Rp' . number_format($pengembalian->denda, 0, ',', '.') . ' telah dilunasi.'
            );
        });
    }

    /** BR-03: denda = hari terlambat x jumlah buku x Rp1.000 */
    private function rincianDenda(Peminjaman $peminjaman, Carbon $tanggalKembali): array
    {
        $jumlahBuku = $peminjaman->detail()->count();
        $hari = Peminjaman::hitungHariTerlambat($peminjaman->tanggal_jatuh_tempo, $tanggalKembali);

        return [
            'tanggal_kembali' => $tanggalKembali->format('Y-m-d'),
            'tanggal_jatuh_tempo' => $peminjaman->tanggal_jatuh_tempo->format('Y-m-d'),
            'hari_terlambat' => $hari,
            'jumlah_buku' => $jumlahBuku,
            'denda_per_hari_per_buku' => (int) config('perpustakaan.denda_per_hari'),
            'denda' => Peminjaman::hitungDenda($hari, $jumlahBuku),
        ];
    }
}
