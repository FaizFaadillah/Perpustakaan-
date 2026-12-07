<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Kategori;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * F-03 Kelola Kategori (UC-04) — Admin & Pustakawan.
 * Daftar kategori (index) boleh dibaca semua peran untuk filter katalog.
 */
class KategoriController extends Controller
{
    /** GET /api/kategori?q= */
    public function index(Request $request)
    {
        $data = Kategori::withCount('buku')
            ->when($request->filled('q'), fn ($q) => $q->where('nama_kategori', 'like', '%' . $request->q . '%'))
            ->orderBy('nama_kategori')
            ->get();

        return $this->sukses($data);
    }

    /** POST /api/kategori */
    public function store(Request $request)
    {
        $data = $request->validate([
            'nama_kategori' => 'required|string|max:100|unique:kategori,nama_kategori',
        ]);

        return $this->sukses(Kategori::create($data), 'Kategori berhasil ditambahkan.', 201);
    }

    /** PUT /api/kategori/{id} */
    public function update(Request $request, Kategori $kategori)
    {
        $data = $request->validate([
            'nama_kategori' => [
                'required', 'string', 'max:100',
                Rule::unique('kategori', 'nama_kategori')->ignore($kategori->id_kategori, 'id_kategori'),
            ],
        ]);

        $kategori->update($data);

        return $this->sukses($kategori, 'Kategori berhasil diperbarui.');
    }

    /** DELETE /api/kategori/{id} */
    public function destroy(Kategori $kategori)
    {
        if ($kategori->buku()->exists()) {
            return $this->gagal('Kategori masih dipakai oleh data buku sehingga tidak dapat dihapus.', 409);
        }

        $kategori->delete();

        return $this->sukses(null, 'Kategori berhasil dihapus.');
    }
}
