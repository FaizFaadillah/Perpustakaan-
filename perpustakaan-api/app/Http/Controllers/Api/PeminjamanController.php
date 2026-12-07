<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Anggota;
use App\Models\Buku;
use App\Models\DetailPeminjaman;
use App\Models\Peminjaman;
use App\Models\Pengguna;
use App\Services\PeminjamanService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Transaksi peminjaman:
 *  - F-06 Pengajuan & pembatalan oleh anggota      (UC-07, BR-01,04,05,06,07,10,12)
 *  - F-07 Konfirmasi (setujui/tolak) oleh pustakawan (UC-08, BR-02,04,06,07,11,13)
 *  - Meja layanan: serahkan (scan QR bukti) & pinjam langsung
 *  - F-11 Riwayat & status peminjaman              (UC-11)
 *  - BR-08 Perpanjangan (opsional)
 * Semua perubahan stok + status dijalankan di dalam satu DB transaction (NF-06).
 */
class PeminjamanController extends Controller
{
    public function __construct(private PeminjamanService $service)
    {
    }

    // =====================================================================
    // RIWAYAT (semua peran; anggota hanya melihat data pribadi)
    // =====================================================================

    /**
     * GET /api/peminjaman?status=&q=&dari=&sampai=&terlambat=1&urut=terlama
     */
    public function index(Request $request)
    {
        $request->validate([
            'status' => ['nullable', Rule::in(Peminjaman::SEMUA_STATUS)],
            'dari' => 'nullable|date',
            'sampai' => 'nullable|date',
        ]);

        $this->service->prosesKedaluwarsa(); // BR-13

        $pengguna = $request->user();

        $query = Peminjaman::with(PeminjamanService::relasiLengkap())
            ->when($pengguna->peran === Pengguna::PERAN_ANGGOTA,
                fn ($q) => $q->where('anggota_id', optional($pengguna->anggota)->id_anggota ?? 0))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->status))
            ->when($request->boolean('terlambat'), fn ($q) => $q
                ->where('status', Peminjaman::DIPINJAM)
                ->whereDate('tanggal_jatuh_tempo', '<', Carbon::today()))
            ->when($request->filled('q'), function ($q) use ($request) {
                $kata = '%' . $request->q . '%';
                $q->where(function ($w) use ($kata) {
                    $w->where('kode_pinjam', 'like', $kata)
                      ->orWhereHas('anggota', fn ($a) => $a->where('nomor_anggota', 'like', $kata)
                          ->orWhereHas('pengguna', fn ($p) => $p->where('nama', 'like', $kata)));
                });
            })
            ->when($request->filled('dari'), fn ($q) => $q->whereDate('tanggal_pengajuan', '>=', $request->dari))
            ->when($request->filled('sampai'), fn ($q) => $q->whereDate('tanggal_pengajuan', '<=', $request->sampai));

        $query = $request->input('urut') === 'terlama'
            ? $query->orderBy('id_peminjaman')
            : $query->orderByDesc('id_peminjaman');

        return $this->sukses($query->paginate($this->perPage()));
    }

    /** GET /api/peminjaman/{id} — juga dipakai sebagai "bukti peminjaman" */
    public function show(Request $request, Peminjaman $peminjaman)
    {
        $this->pastikanMilikSendiri($request, $peminjaman);
        $this->service->sudahKedaluwarsaTanpaLock($peminjaman);

        return $this->sukses($peminjaman->load(PeminjamanService::relasiLengkap()));
    }

    // =====================================================================
    // ANGGOTA: AJUKAN & BATALKAN
    // =====================================================================

    /**
     * POST /api/pengajuan   body: { "buku_ids": [1, 5, 9] }
     * Alur 5.3 Pengajuan Peminjaman.
     */
    public function ajukan(Request $request)
    {
        $maks = (int) config('perpustakaan.maks_buku_dipinjam');

        $data = $request->validate([
            'buku_ids' => "required|array|min:1|max:{$maks}",
            'buku_ids.*' => 'required|integer|distinct',
        ], [
            'buku_ids.max' => "Maksimal {$maks} buku dalam satu pengajuan.",
            'buku_ids.*.distinct' => 'Buku yang sama tidak boleh dipilih dua kali.',
        ]);

        $anggota = $request->user()->anggota;
        if (! $anggota) {
            return $this->gagal('Akun ini belum terdaftar sebagai anggota.', 403);
        }

        $this->service->prosesKedaluwarsa(); // lepaskan stok dari pengajuan yang sudah kedaluwarsa

        $bukuIds = array_map('intval', $data['buku_ids']);

        return DB::transaction(function () use ($anggota, $bukuIds, $maks) {
            // kunci baris anggota agar dua pengajuan bersamaan tidak melewati batas BR-01
            $anggota = Anggota::lockForUpdate()->findOrFail($anggota->id_anggota);

            [$galat, $daftarBuku] = $this->validasiPeminjaman($anggota, $bukuIds, $maks);
            if ($galat) {
                return $galat;
            }

            // BR-10: simpan pengajuan berstatus Menunggu Konfirmasi
            $peminjaman = Peminjaman::create([
                'kode_pinjam' => $this->service->buatKodePinjam(),
                'anggota_id' => $anggota->id_anggota,
                'tanggal_pengajuan' => Carbon::now(),
                'status' => Peminjaman::MENUNGGU,
                'jumlah_perpanjangan' => 0,
            ]);

            foreach ($daftarBuku as $buku) {
                DetailPeminjaman::create([
                    'peminjaman_id' => $peminjaman->id_peminjaman,
                    'buku_id' => $buku->id_buku,
                ]);
                // BR-06: stok tersedia dicadangkan saat pengajuan dibuat
                $buku->decrement('stok_tersedia');
            }

            $peminjaman->load(PeminjamanService::relasiLengkap());

            return $this->sukses(
                $peminjaman,
                "Pengajuan berhasil dibuat dengan kode {$peminjaman->kode_pinjam}. "
                . 'Pustakawan memproses paling lambat ' . $peminjaman->batas_konfirmasi . '; kamu akan mendapat notifikasi & bukti QR saat disetujui.',
                201
            );
        });
    }

    /** POST /api/peminjaman/{id}/batalkan — BR-12 */
    public function batalkan(Request $request, Peminjaman $peminjaman)
    {
        $this->pastikanMilikSendiri($request, $peminjaman);

        return DB::transaction(function () use ($peminjaman) {
            $peminjaman = Peminjaman::lockForUpdate()->findOrFail($peminjaman->id_peminjaman);

            if ($this->service->sudahKedaluwarsa($peminjaman)) {
                return $this->gagal('Pengajuan sudah lewat 24 jam dan otomatis berstatus kedaluwarsa.', 422);
            }

            if ($peminjaman->status !== Peminjaman::MENUNGGU) {
                return $this->gagal('Pengajuan tidak dapat dibatalkan karena statusnya sudah ' . $this->labelStatus($peminjaman->status) . '.', 422);
            }

            $peminjaman->status = Peminjaman::DIBATALKAN;
            $peminjaman->save();
            $this->service->kembalikanStokTersedia($peminjaman);

            return $this->sukses($peminjaman->load(PeminjamanService::relasiLengkap()), 'Pengajuan berhasil dibatalkan.');
        });
    }

    // =====================================================================
    // PUSTAKAWAN: SETUJUI & TOLAK
    // =====================================================================

    /** POST /api/peminjaman/{id}/setujui — disetujui online, status menjadi siap diambil */
    public function setujui(Request $request, Peminjaman $peminjaman)
    {
        return DB::transaction(function () use ($request, $peminjaman) {
            $peminjaman = Peminjaman::lockForUpdate()->findOrFail($peminjaman->id_peminjaman);

            if ($this->service->sudahKedaluwarsa($peminjaman)) {
                return $this->gagal('Pengajuan sudah lewat 24 jam dan otomatis berstatus kedaluwarsa.', 422);
            }

            if ($peminjaman->status !== Peminjaman::MENUNGGU) {
                return $this->gagal('Pengajuan ini sudah berstatus ' . $this->labelStatus($peminjaman->status) . '.', 422);
            }

            // validasi ulang saat konfirmasi (BR-04, BR-07)
            if ($alasan = $this->service->alasanTidakBolehMeminjam($peminjaman->anggota)) {
                return response()->json([
                    'status' => false,
                    'message' => 'Validasi ulang gagal: ' . $alasan . ' Pengajuan harus ditolak.',
                    'saran_alasan_penolakan' => $alasan,
                ], 422);
            }

            // disetujui online: buku disisihkan di meja layanan sampai batas ambil
            $peminjaman->fill([
                'petugas_id' => $request->user()->id_pengguna,
                'batas_ambil' => Carbon::now()->addHours(config('perpustakaan.batas_ambil_jam')),
                'status' => Peminjaman::SIAP_DIAMBIL,
            ])->save();

            $this->service->kirimNotifikasiAnggota($peminjaman, 'siap', 'Buku siap diambil',
                "Pengajuan {$peminjaman->kode_pinjam} disetujui. Tunjukkan bukti QR di meja layanan sebelum "
                . $peminjaman->batas_ambil->format('d/m/Y H:i') . '.',
                'bukti.html?id=' . $peminjaman->id_peminjaman);

            return $this->sukses(
                $peminjaman->load(PeminjamanService::relasiLengkap()),
                'Pengajuan disetujui. Anggota mendapat bukti QR dan harus mengambil buku sebelum '
                . $peminjaman->batas_ambil->format('Y-m-d H:i') . '.'
            );
        });
    }

    /**
     * POST /api/peminjaman/{id}/serahkan — buku diserahkan di meja layanan
     * (setelah QR bukti dipindai). QR otomatis tidak berlaku lagi karena status berubah.
     */
    public function serahkan(Request $request, Peminjaman $peminjaman)
    {
        return DB::transaction(function () use ($request, $peminjaman) {
            $peminjaman = Peminjaman::lockForUpdate()->findOrFail($peminjaman->id_peminjaman);

            if ($this->service->sudahKedaluwarsa($peminjaman)) {
                return $this->gagal('Batas waktu pengambilan sudah lewat, pesanan otomatis kedaluwarsa.', 422);
            }

            if ($peminjaman->status !== Peminjaman::SIAP_DIAMBIL) {
                return $this->gagal('Transaksi ini berstatus ' . $this->labelStatus($peminjaman->status)
                    . ', bukan siap diambil. Bukti tidak berlaku.', 422);
            }

            // BR-06: stok fisik berkurang saat buku diserahkan
            $bukuIds = $peminjaman->detail()->pluck('buku_id');
            Buku::whereIn('id_buku', $bukuIds)->lockForUpdate()->get()
                ->each(fn (Buku $buku) => $buku->decrement('stok_fisik'));

            $this->mulaiPinjam($peminjaman, $request->user()->id_pengguna);

            return $this->sukses(
                $peminjaman->load(PeminjamanService::relasiLengkap()),
                'Buku diserahkan. Jatuh tempo ' . $peminjaman->tanggal_jatuh_tempo->format('Y-m-d') . '.'
            );
        });
    }

    /** GET /api/peminjaman/kode/{kode} — hasil scan QR / ketik kode di meja layanan */
    public function cariKode(string $kode)
    {
        $peminjaman = Peminjaman::where('kode_pinjam', strtoupper(trim($kode)))->first();
        if (! $peminjaman) {
            return $this->gagal('Kode pinjam tidak ditemukan.', 404);
        }

        $this->service->sudahKedaluwarsaTanpaLock($peminjaman);

        return $this->sukses($peminjaman->load(PeminjamanService::relasiLengkap()));
    }

    /**
     * POST /api/peminjaman/langsung   body: { "anggota_id": 3, "buku_ids": [1, 2] }
     * Anggota datang langsung ke meja tanpa pengajuan online. Aturan sama dengan
     * pengajuan; hanya buku yang stok tersedianya masih ada (pesanan online aman).
     */
    public function pinjamLangsung(Request $request)
    {
        $maks = (int) config('perpustakaan.maks_buku_dipinjam');

        $data = $request->validate([
            'anggota_id' => 'required|integer|exists:anggota,id_anggota',
            'buku_ids' => "required|array|min:1|max:{$maks}",
            'buku_ids.*' => 'required|integer|distinct',
        ], [
            'anggota_id.exists' => 'Anggota tidak ditemukan.',
            'buku_ids.max' => "Maksimal {$maks} buku.",
        ]);

        $this->service->prosesKedaluwarsa();
        $bukuIds = array_map('intval', $data['buku_ids']);

        return DB::transaction(function () use ($request, $data, $bukuIds, $maks) {
            $anggota = Anggota::lockForUpdate()->findOrFail($data['anggota_id']);

            [$galat, $daftarBuku] = $this->validasiPeminjaman($anggota, $bukuIds, $maks);
            if ($galat) {
                return $galat;
            }

            $peminjaman = Peminjaman::create([
                'kode_pinjam' => $this->service->buatKodePinjam(),
                'anggota_id' => $anggota->id_anggota,
                'tanggal_pengajuan' => Carbon::now(),
                'status' => Peminjaman::DIPINJAM,
                'jumlah_perpanjangan' => 0,
            ]);

            foreach ($daftarBuku as $buku) {
                DetailPeminjaman::create(['peminjaman_id' => $peminjaman->id_peminjaman, 'buku_id' => $buku->id_buku]);
                $buku->stok_tersedia -= 1; // BR-06: tersedia & fisik berkurang sekaligus
                $buku->stok_fisik -= 1;
                $buku->save();
            }

            $this->mulaiPinjam($peminjaman, $request->user()->id_pengguna);

            return $this->sukses(
                $peminjaman->load(PeminjamanService::relasiLengkap()),
                "Peminjaman langsung dicatat ({$peminjaman->kode_pinjam}). Jatuh tempo "
                . $peminjaman->tanggal_jatuh_tempo->format('Y-m-d') . '.',
                201
            );
        });
    }

    /** POST /api/peminjaman/{id}/tolak   body: { "alasan_penolakan": "..." } — BR-11 */
    public function tolak(Request $request, Peminjaman $peminjaman)
    {
        $data = $request->validate([
            'alasan_penolakan' => 'required|string|min:3|max:255',
        ], [
            'alasan_penolakan.required' => 'Alasan penolakan wajib diisi.',
        ]);

        return DB::transaction(function () use ($request, $peminjaman, $data) {
            $peminjaman = Peminjaman::lockForUpdate()->findOrFail($peminjaman->id_peminjaman);

            if ($this->service->sudahKedaluwarsa($peminjaman)) {
                return $this->gagal('Pengajuan sudah lewat 24 jam dan otomatis berstatus kedaluwarsa.', 422);
            }

            if ($peminjaman->status !== Peminjaman::MENUNGGU) {
                return $this->gagal('Pengajuan ini sudah berstatus ' . $this->labelStatus($peminjaman->status) . '.', 422);
            }

            $peminjaman->fill([
                'status' => Peminjaman::DITOLAK,
                'alasan_penolakan' => $data['alasan_penolakan'],
                'petugas_id' => $request->user()->id_pengguna,
            ])->save();

            $this->service->kembalikanStokTersedia($peminjaman); // BR-06, BR-11

            $this->service->kirimNotifikasiAnggota($peminjaman, 'ditolak', 'Pengajuan ditolak',
                "{$peminjaman->kode_pinjam}: {$data['alasan_penolakan']}", 'pinjaman.html?tab=ditolak');

            return $this->sukses($peminjaman->load(PeminjamanService::relasiLengkap()), 'Pengajuan ditolak.');
        });
    }

    // =====================================================================
    // PERPANJANGAN (BR-08, opsional) — anggota (miliknya) atau pustakawan
    // =====================================================================

    /** POST /api/peminjaman/{id}/perpanjang */
    public function perpanjang(Request $request, Peminjaman $peminjaman)
    {
        $this->pastikanMilikSendiri($request, $peminjaman);

        return DB::transaction(function () use ($peminjaman) {
            $peminjaman = Peminjaman::lockForUpdate()->findOrFail($peminjaman->id_peminjaman);

            if ($peminjaman->status !== Peminjaman::DIPINJAM) {
                return $this->gagal('Hanya peminjaman berstatus dipinjam yang dapat diperpanjang.', 422);
            }

            if ($peminjaman->jumlah_perpanjangan >= config('perpustakaan.maks_perpanjangan')) {
                return $this->gagal('Peminjaman ini sudah pernah diperpanjang (maksimal 1 kali).', 422);
            }

            if ($peminjaman->terlambat) {
                return $this->gagal('Peminjaman sudah terlambat sehingga tidak dapat diperpanjang.', 422);
            }

            $peminjaman->tanggal_jatuh_tempo = $peminjaman->tanggal_jatuh_tempo->copy()
                ->addDays(config('perpustakaan.tambahan_perpanjangan_hari'));
            $peminjaman->jumlah_perpanjangan += 1;
            $peminjaman->save();

            return $this->sukses(
                $peminjaman->load(PeminjamanService::relasiLengkap()),
                'Peminjaman diperpanjang. Jatuh tempo baru ' . $peminjaman->tanggal_jatuh_tempo->format('Y-m-d') . '.'
            );
        });
    }

    // ------------------------------------------------------------------ helper

    /**
     * Aturan bersama untuk pengajuan online & pinjam langsung:
     * BR-07, BR-04, BR-01, judul ganda, buku aktif, BR-05.
     * Harus dipanggil di dalam transaksi dengan $anggota sudah di-lock.
     *
     * @return array{0: ?\Illuminate\Http\JsonResponse, 1: ?\Illuminate\Support\Collection}
     */
    private function validasiPeminjaman(Anggota $anggota, array $bukuIds, int $maks): array
    {
        // BR-07 & BR-04
        if ($alasan = $this->service->alasanTidakBolehMeminjam($anggota)) {
            return [$this->gagal($alasan . ' Peminjaman tidak dapat dibuat.', 422), null];
        }

        // BR-01: dipinjam + menunggu + baru <= 3
        $aktif = $this->service->jumlahBukuAktif($anggota->id_anggota);
        if ($aktif + count($bukuIds) > $maks) {
            $sisa = max(0, $maks - $aktif);

            return [$this->gagal(
                "Batas peminjaman {$maks} buku terlampaui. Anda sedang meminjam/mengajukan {$aktif} buku, sisa kuota {$sisa} buku.",
                422
            ), null];
        }

        // tidak boleh mengajukan judul yang sama dengan yang sedang dipinjam/diajukan
        $sudahDipegang = DetailPeminjaman::with('buku:id_buku,judul')
            ->whereIn('buku_id', $bukuIds)
            ->whereHas('peminjaman', fn ($q) => $q
                ->where('anggota_id', $anggota->id_anggota)
                ->whereIn('status', Peminjaman::AKTIF))
            ->get();

        if ($sudahDipegang->isNotEmpty()) {
            $judul = $sudahDipegang->pluck('buku.judul')->unique()->implode(', ');

            return [$this->gagal("Buku berikut sudah Anda pinjam atau ajukan: {$judul}.", 422), null];
        }

        // kunci baris buku agar stok tidak dipakai ganda (NF-06)
        $daftarBuku = Buku::whereIn('id_buku', $bukuIds)->lockForUpdate()->get()->keyBy('id_buku');

        $tidakAda = array_diff($bukuIds, $daftarBuku->keys()->all());
        $nonaktif = $daftarBuku->where('status', '!=', 'aktif');
        if ($tidakAda || $nonaktif->isNotEmpty()) {
            return [$this->gagal('Ada buku yang tidak ditemukan atau sudah tidak aktif.', 422), null];
        }

        // BR-05
        $habis = $daftarBuku->where('stok_tersedia', '<=', 0);
        if ($habis->isNotEmpty()) {
            return [$this->gagal('Stok tersedia habis untuk: ' . $habis->pluck('judul')->implode(', ') . '.', 422), null];
        }

        return [null, $daftarBuku];
    }


    /** Anggota hanya boleh mengakses transaksinya sendiri (404 agar data orang lain tidak bocor). */
    private function pastikanMilikSendiri(Request $request, Peminjaman $peminjaman): void
    {
        $pengguna = $request->user();

        if ($pengguna->peran === Pengguna::PERAN_ANGGOTA
            && (int) $peminjaman->anggota_id !== (int) optional($pengguna->anggota)->id_anggota) {
            abort(404);
        }
    }

    /** BR-02: buku diserahkan hari ini, jatuh tempo 7 hari. */
    private function mulaiPinjam(Peminjaman $peminjaman, int $petugasId): void
    {
        $hariIni = Carbon::today();
        $peminjaman->fill([
            'petugas_id' => $petugasId,
            'diserahkan_pada' => Carbon::now(),
            'tanggal_pinjam' => $hariIni,
            'tanggal_jatuh_tempo' => $hariIni->copy()->addDays(config('perpustakaan.lama_pinjam_hari')),
            'status' => Peminjaman::DIPINJAM,
        ])->save();
    }

    private function labelStatus(string $status): string
    {
        return str_replace('_', ' ', $status);
    }
}
