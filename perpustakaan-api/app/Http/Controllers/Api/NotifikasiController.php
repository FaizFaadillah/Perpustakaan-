<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notifikasi;
use App\Services\PeminjamanService;
use Illuminate\Http\Request;

/** Notifikasi pengguna (lonceng di sidebar) — semua peran, hanya milik sendiri. */
class NotifikasiController extends Controller
{
    public function __construct(private PeminjamanService $service)
    {
    }

    /** GET /api/notifikasi — 30 notifikasi terbaru + jumlah belum dibaca */
    public function index(Request $request)
    {
        $pengguna = $request->user();

        $this->service->prosesKedaluwarsa();
        if ($pengguna->anggota) {
            $this->service->buatPengingat($pengguna->anggota); // pengingat jatuh tempo (tanpa cron)
        }

        $kueri = Notifikasi::where('pengguna_id', $pengguna->id_pengguna);

        return $this->sukses([
            'belum_dibaca' => (clone $kueri)->where('dibaca', false)->count(),
            'daftar' => $kueri->orderByDesc('id_notifikasi')->limit(30)->get(),
        ]);
    }

    /** POST /api/notifikasi/{id}/baca */
    public function baca(Request $request, Notifikasi $notifikasi)
    {
        abort_if((int) $notifikasi->pengguna_id !== (int) $request->user()->id_pengguna, 404);
        $notifikasi->update(['dibaca' => true]);

        return $this->sukses($notifikasi);
    }

    /** POST /api/notifikasi/baca-semua */
    public function bacaSemua(Request $request)
    {
        Notifikasi::where('pengguna_id', $request->user()->id_pengguna)->where('dibaca', false)->update(['dibaca' => true]);

        return $this->sukses(null, 'Semua notifikasi ditandai dibaca.');
    }
}
