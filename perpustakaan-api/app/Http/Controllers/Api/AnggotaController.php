<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Anggota;
use App\Models\Peminjaman;
use App\Models\Pengembalian;
use App\Models\Pengguna;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * F-05 Kelola Anggota (UC-06) — Admin & Pustakawan.
 * Satu anggota = satu baris `pengguna` (nama, email, password, peran=anggota)
 * + satu baris `anggota` (nomor, alamat, no HP, status). Keduanya dibuat
 * dalam satu database transaction.
 */
class AnggotaController extends Controller
{
    /** GET /api/anggota?q=&status= */
    public function index(Request $request)
    {
        $data = Anggota::with('pengguna:id_pengguna,nama,email')
            ->when($request->filled('q'), function ($q) use ($request) {
                $kata = '%' . $request->q . '%';
                $q->where(function ($w) use ($kata) {
                    $w->where('nomor_anggota', 'like', $kata)
                      ->orWhereHas('pengguna', fn ($p) => $p->where('nama', 'like', $kata)->orWhere('email', 'like', $kata));
                });
            })
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->status))
            ->orderByDesc('id_anggota')
            ->paginate($this->perPage());

        return $this->sukses($data);
    }

    /** GET /api/anggota/{id} — data anggota + ringkasan pinjaman & denda */
    public function show(Anggota $anggota)
    {
        $anggota->load('pengguna:id_pengguna,nama,email');

        $anggota->ringkasan = [
            'pinjaman_aktif' => $anggota->peminjaman()->where('status', Peminjaman::DIPINJAM)->count(),
            'pengajuan_menunggu' => $anggota->peminjaman()->where('status', Peminjaman::MENUNGGU)->count(),
            'siap_diambil' => $anggota->peminjaman()->where('status', Peminjaman::SIAP_DIAMBIL)->count(),
            'total_transaksi' => $anggota->peminjaman()->count(),
            'denda_belum_lunas' => (int) Pengembalian::where('status_denda', 'belum_lunas')
                ->whereHas('peminjaman', fn ($q) => $q->where('anggota_id', $anggota->id_anggota))
                ->sum('denda'),
        ];

        return $this->sukses($anggota);
    }

    /** POST /api/anggota */
    public function store(Request $request)
    {
        $data = $request->validate([
            'nama' => 'required|string|max:100',
            'email' => 'required|email|max:100|unique:pengguna,email',
            'password' => 'required|string|min:8',
            'nomor_anggota' => 'nullable|string|max:20|unique:anggota,nomor_anggota',
            'alamat' => 'nullable|string|max:500',
            'no_hp' => 'nullable|string|max:15|regex:/^[0-9+\-\s]+$/',
            'tanggal_daftar' => 'nullable|date',
            'status' => 'nullable|in:aktif,nonaktif',
        ]);

        $anggota = DB::transaction(function () use ($data) {
            $pengguna = Pengguna::create([
                'nama' => $data['nama'],
                'email' => $data['email'],
                'password' => $data['password'],
                'peran' => Pengguna::PERAN_ANGGOTA,
            ]);

            return Anggota::create([
                'pengguna_id' => $pengguna->id_pengguna,
                'nomor_anggota' => $data['nomor_anggota'] ?? $this->nomorAnggotaBaru(),
                'alamat' => $data['alamat'] ?? null,
                'no_hp' => $data['no_hp'] ?? null,
                'tanggal_daftar' => $data['tanggal_daftar'] ?? Carbon::today(),
                'status' => $data['status'] ?? 'aktif',
            ]);
        });

        return $this->sukses($anggota->load('pengguna:id_pengguna,nama,email'), 'Anggota berhasil ditambahkan.', 201);
    }

    /** PUT /api/anggota/{id} — password opsional */
    public function update(Request $request, Anggota $anggota)
    {
        $data = $request->validate([
            'nama' => 'required|string|max:100',
            'email' => ['required', 'email', 'max:100', Rule::unique('pengguna', 'email')->ignore($anggota->pengguna_id, 'id_pengguna')],
            'password' => 'nullable|string|min:8',
            'nomor_anggota' => ['required', 'string', 'max:20', Rule::unique('anggota', 'nomor_anggota')->ignore($anggota->id_anggota, 'id_anggota')],
            'alamat' => 'nullable|string|max:500',
            'no_hp' => 'nullable|string|max:15|regex:/^[0-9+\-\s]+$/',
            'status' => 'required|in:aktif,nonaktif',
        ]);

        DB::transaction(function () use ($data, $anggota) {
            $akun = ['nama' => $data['nama'], 'email' => $data['email']];
            if (! empty($data['password'])) {
                $akun['password'] = $data['password'];
            }
            $anggota->pengguna->update($akun);

            $anggota->update([
                'nomor_anggota' => $data['nomor_anggota'],
                'alamat' => $data['alamat'] ?? null,
                'no_hp' => $data['no_hp'] ?? null,
                'status' => $data['status'],
            ]);
        });

        return $this->sukses($anggota->fresh('pengguna:id_pengguna,nama,email'), 'Data anggota berhasil diperbarui.');
    }

    /** DELETE /api/anggota/{id} — hanya bila belum pernah bertransaksi */
    public function destroy(Anggota $anggota)
    {
        if ($anggota->peminjaman()->exists()) {
            return $this->gagal(
                'Anggota sudah memiliki riwayat peminjaman sehingga tidak dapat dihapus. Ubah statusnya menjadi nonaktif.',
                409
            );
        }

        DB::transaction(function () use ($anggota) {
            $pengguna = $anggota->pengguna;
            $pengguna->tokens()->delete();
            $pengguna->delete(); // baris anggota ikut terhapus (ON DELETE CASCADE)
        });

        return $this->sukses(null, 'Anggota berhasil dihapus.');
    }

    /** Contoh hasil: AGT20260001 */
    private function nomorAnggotaBaru(): string
    {
        $awalan = 'AGT' . Carbon::now()->format('Y');
        $urutan = Anggota::where('nomor_anggota', 'like', $awalan . '%')->count() + 1;

        do {
            $nomor = $awalan . str_pad((string) $urutan, 4, '0', STR_PAD_LEFT);
            $urutan++;
        } while (Anggota::where('nomor_anggota', $nomor)->exists());

        return $nomor;
    }
}
