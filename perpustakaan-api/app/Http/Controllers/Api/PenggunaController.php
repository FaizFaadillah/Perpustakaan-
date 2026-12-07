<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Peminjaman;
use App\Models\Pengguna;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * F-02 Kelola Pengguna (UC-03) — khusus Admin.
 * Endpoint ini mengelola akun staf (admin & pustakawan).
 * Akun anggota dibuat/diubah lewat /api/anggota karena butuh data keanggotaan.
 */
class PenggunaController extends Controller
{
    /** GET /api/pengguna?q=&peran= */
    public function index(Request $request)
    {
        $data = Pengguna::query()
            ->when($request->filled('q'), function ($q) use ($request) {
                $kata = '%' . $request->q . '%';
                $q->where(fn ($w) => $w->where('nama', 'like', $kata)->orWhere('email', 'like', $kata));
            })
            ->when($request->filled('peran'), fn ($q) => $q->where('peran', $request->peran))
            ->orderBy('nama')
            ->paginate($this->perPage());

        return $this->sukses($data);
    }

    /** GET /api/pengguna/{id} */
    public function show(Pengguna $pengguna)
    {
        return $this->sukses($pengguna->load('anggota'));
    }

    /** POST /api/pengguna */
    public function store(Request $request)
    {
        $data = $request->validate([
            'nama' => 'required|string|max:100',
            'email' => 'required|email|max:100|unique:pengguna,email',
            'password' => 'required|string|min:8',
            'peran' => ['required', Rule::in([Pengguna::PERAN_ADMIN, Pengguna::PERAN_PUSTAKAWAN])],
        ], [
            'peran.in' => 'Peran hanya admin atau pustakawan. Akun anggota dibuat melalui menu Data Anggota.',
        ]);

        $pengguna = Pengguna::create($data);

        return $this->sukses($pengguna, 'Pengguna berhasil ditambahkan.', 201);
    }

    /** PUT /api/pengguna/{id} — password opsional (isi hanya bila ingin diganti) */
    public function update(Request $request, Pengguna $pengguna)
    {
        if ($pengguna->peran === Pengguna::PERAN_ANGGOTA) {
            return $this->gagal('Akun anggota diubah melalui menu Data Anggota.', 422);
        }

        $data = $request->validate([
            'nama' => 'required|string|max:100',
            'email' => ['required', 'email', 'max:100', Rule::unique('pengguna', 'email')->ignore($pengguna->id_pengguna, 'id_pengguna')],
            'password' => 'nullable|string|min:8',
            'peran' => ['required', Rule::in([Pengguna::PERAN_ADMIN, Pengguna::PERAN_PUSTAKAWAN])],
        ]);

        // admin tidak boleh menurunkan perannya sendiri (agar tidak terkunci dari menu admin)
        if ($pengguna->id_pengguna === $request->user()->id_pengguna && $data['peran'] !== Pengguna::PERAN_ADMIN) {
            return $this->gagal('Anda tidak dapat mengubah peran akun Anda sendiri.', 422);
        }

        if (empty($data['password'])) {
            unset($data['password']);
        }

        $pengguna->update($data);

        return $this->sukses($pengguna, 'Pengguna berhasil diperbarui.');
    }

    /** DELETE /api/pengguna/{id} */
    public function destroy(Request $request, Pengguna $pengguna)
    {
        if ($pengguna->id_pengguna === $request->user()->id_pengguna) {
            return $this->gagal('Anda tidak dapat menghapus akun Anda sendiri.', 422);
        }

        if ($pengguna->peran === Pengguna::PERAN_ANGGOTA) {
            return $this->gagal('Akun anggota dihapus melalui menu Data Anggota.', 422);
        }

        if (Peminjaman::where('petugas_id', $pengguna->id_pengguna)->exists()) {
            return $this->gagal('Pengguna ini sudah tercatat memproses transaksi sehingga tidak dapat dihapus.', 409);
        }

        $pengguna->tokens()->delete();
        $pengguna->delete();

        return $this->sukses(null, 'Pengguna berhasil dihapus.');
    }
}
