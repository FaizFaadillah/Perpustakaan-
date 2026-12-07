<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;

/**
 * Semua respons API memakai format yang sama agar mudah dipakai frontend:
 *   { "status": true|false, "message": "...", "data": ... }
 */
abstract class Controller
{
    protected function sukses($data = null, string $message = 'Berhasil', int $code = 200): JsonResponse
    {
        return response()->json([
            'status' => true,
            'message' => $message,
            'data' => $data,
        ], $code);
    }

    protected function gagal(string $message, int $code = 422, $errors = null): JsonResponse
    {
        $body = ['status' => false, 'message' => $message];
        if ($errors !== null) {
            $body['errors'] = $errors;
        }

        return response()->json($body, $code);
    }

    /** Jumlah data per halaman dari query ?per_page= (default 10, maks 100). */
    protected function perPage(): int
    {
        return max(1, min(100, (int) request('per_page', 10)));
    }
}
