<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Membatasi akses route sesuai peran (Matriks Hak Akses, Bab 6).
 * Pemakaian di routes/api.php:  ->middleware('peran:admin,pustakawan')
 */
class CekPeran
{
    public function handle(Request $request, Closure $next, string ...$peran): Response
    {
        $pengguna = $request->user();

        if (! $pengguna || ! in_array($pengguna->peran, $peran, true)) {
            return response()->json([
                'status' => false,
                'message' => 'Anda tidak memiliki hak akses ke fitur ini.',
            ], 403);
        }

        return $next($request);
    }
}
