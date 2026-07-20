<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserController extends Controller
{
    /**
     * ================= GET /api/users =================
     * ⭐ Struktur response ini DISAMAIN PERSIS sama koleksi Postman pak
     * Tom: TANPA key "message" (cuma status, status_code, data), dan
     * "data" langsung array (bukan dibungkus lagi).
     * Satu-satunya tambahan KITA adalah field "roles" di tiap user,
     * dipertahankan biar filter Team Leader/Teknisi/Driver di frontend
     * (riwayat-kunjungan, laporan-statistik, buat-tugas-kunjungan) tetep
     * jalan, karena API asli gak punya field ini.
     *
     * Query pak Tom cuma contoh filter by "name", tapi kita tetep dukung
     * ?role=Teknisi (dipakai luas di frontend kita buat dropdown teknisi).
     */
    public function index(Request $request): JsonResponse
    {
        $query = User::query();

        if ($request->filled('role')) {
            $query->whereJsonContains('roles', $request->input('role'));
        }

        if ($request->filled('name')) {
            $query->where('name', 'like', '%'.$request->input('name').'%');
        }

        $users = $query->get()->map(fn (User $u) => [
            'id' => $u->id,
            'name' => $u->name,
            'full_name' => $u->name,
            'email' => $u->email,
            'nik' => $u->nik,
            'position_name' => $u->position_name,
            'department_name' => $u->department_name,
            'default_company_id' => $u->default_company_id,
            'default_branch_id' => $u->default_branch_id,
            // ⭐ Bonus kita, TIDAK ADA di API asli pak Tom.
            'roles' => $u->roles ?? [],
        ]);

        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'data' => $users,
        ]);
    }
}
