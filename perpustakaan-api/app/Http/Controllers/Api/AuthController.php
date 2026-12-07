<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Anggota;
use App\Models\DetailPeminjaman;
use App\Models\Peminjaman;
use App\Models\Pengembalian;
use App\Models\Pengguna;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * F-01 Login/Logout, F-14 Ubah Password (UC-01, UC-02, UC-14)
 */
class AuthController extends Controller
{
    /** POST /api/login */
    public function login(Request $request)
    {
        $data = $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',
        ]);

        $pengguna = Pengguna::with('anggota')->where('email', $data['email'])->first();

        if (! $pengguna || ! Hash::check($data['password'], $pengguna->password)) {
            return $this->gagal('Email atau password salah.', 401);
        }

        $token = $pengguna->createToken('token-login')->plainTextToken;

        return $this->sukses([
            'token' => $token,
            'token_type' => 'Bearer',
            'pengguna' => $this->dataProfil($pengguna),
            // sesuai flowchart login: admin & pustakawan -> dashboard, anggota -> katalog
            'halaman_awal' => $pengguna->peran === Pengguna::PERAN_ANGGOTA ? 'katalog' : 'dashboard',
        ], 'Login berhasil.');
    }

    /** POST /api/logout */
    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return $this->sukses(null, 'Logout berhasil.');
    }

    /** GET /api/profil */
    public function profil(Request $request)
    {
        return $this->sukses($this->dataProfil($request->user()->load('anggota'), true));
    }

    /** PUT /api/profil/password */
    public function ubahPassword(Request $request)
    {
        $data = $request->validate([
            'password_lama' => 'required|string',
            'password_baru' => 'required|string|min:8|confirmed|different:password_lama',
        ]);

        $pengguna = $request->user();

        if (! Hash::check($data['password_lama'], $pengguna->password)) {
            return $this->gagal('Password lama tidak sesuai.', 422, [
                'password_lama' => ['Password lama tidak sesuai.'],
            ]);
        }

        $pengguna->password = $data['password_baru'];
        $pengguna->save();

        // keluarkan sesi di perangkat lain, sesi saat ini tetap aktif
        $pengguna->tokens()->where('id', '!=', $pengguna->currentAccessToken()->id)->delete();

        return $this->sukses(null, 'Password berhasil diubah.');
    }

    private function dataProfil(Pengguna $pengguna, bool $lengkap = false): array
    {
        $data = [
            'id_pengguna' => $pengguna->id_pengguna,
            'nama' => $pengguna->nama,
            'email' => $pengguna->email,
            'peran' => $pengguna->peran,
        ];

        if ($pengguna->peran === Pengguna::PERAN_ANGGOTA && $pengguna->anggota) {
            // toArray() dipakai agar format tanggal mengikuti cast (Y-m-d)
            $data['anggota'] = collect($pengguna->anggota->toArray())->only([
                'id_anggota', 'nomor_anggota', 'alamat', 'no_hp', 'tanggal_daftar', 'status',
            ]);            if ($lengkap) {
                $data['ringkasan'] = $this->ringkasanAnggota($pengguna->anggota);
            }
        }

        return $data;
    }

    /** Statistik, kategori favorit, dan aktivitas terakhir untuk halaman Profil anggota. */
    private function ringkasanAnggota(Anggota $anggota): array
    {
        $id = $anggota->id_anggota;
        $hitung = fn (array $status) => Peminjaman::where('anggota_id', $id)->whereIn('status', $status)->count();

        $kategori = DetailPeminjaman::join('peminjaman', 'peminjaman.id_peminjaman', '=', 'detail_peminjaman.peminjaman_id')
            ->join('buku', 'buku.id_buku', '=', 'detail_peminjaman.buku_id')
            ->join('kategori', 'kategori.id_kategori', '=', 'buku.kategori_id')
            ->where('peminjaman.anggota_id', $id)
            ->whereIn('peminjaman.status', [Peminjaman::DIPINJAM, Peminjaman::SELESAI])
            ->groupBy('kategori.id_kategori', 'kategori.nama_kategori')
            ->orderByDesc('jumlah')
            ->limit(3)
            ->get(['kategori.id_kategori', 'kategori.nama_kategori', DB::raw('COUNT(*) as jumlah')]);

        $aktivitas = Peminjaman::with('detail.buku:id_buku,judul')
            ->where('anggota_id', $id)
            ->orderByDesc('id_peminjaman')
            ->limit(5)
            ->get(['id_peminjaman', 'kode_pinjam', 'anggota_id', 'tanggal_pengajuan', 'tanggal_pinjam', 'tanggal_jatuh_tempo', 'status'])
            ->map(fn ($p) => [
                'id_peminjaman' => $p->id_peminjaman,
                'kode_pinjam' => $p->kode_pinjam,
                'status' => $p->status,
                'tanggal' => $p->tanggal_pengajuan?->format('Y-m-d H:i:s'),
                'buku' => $p->detail->pluck('buku.judul')->implode(', '),
            ]);

        return [
            'buku_dibaca' => DetailPeminjaman::whereHas('peminjaman', fn ($q) => $q->where('anggota_id', $id)
                ->whereIn('status', [Peminjaman::DIPINJAM, Peminjaman::SELESAI]))->count(),
            'sedang_dipinjam' => $hitung([Peminjaman::DIPINJAM]),
            'siap_diambil' => $hitung([Peminjaman::SIAP_DIAMBIL]),
            'menunggu' => $hitung([Peminjaman::MENUNGGU]),
            'selesai' => $hitung([Peminjaman::SELESAI]),
            'ulasan' => $anggota->ulasan()->count(),
            'favorit' => $anggota->favorit()->count(),
            'denda_belum_lunas' => (int) Pengembalian::where('status_denda', 'belum_lunas')
                ->whereHas('peminjaman', fn ($q) => $q->where('anggota_id', $id))->sum('denda'),
            'kategori_favorit' => $kategori,
            'aktivitas' => $aktivitas,
        ];
    }
}
