<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;

class AuthController extends Controller
{
    /**
     * ================= LOGIN =================
     * Login pakai NIK/username/email, balikin token Sanctum.
     * ⭐ Struktur response ini DISAMAIN PERSIS sama koleksi Postman API asli
     * pak Tom ("API Aplikasi Magang"), termasuk field token_type,
     * full_name, department_name, default_company_id, default_branch_id,
     * navigation, companies, branches.
     * Satu-satunya tambahan KITA (bukan dari API asli) adalah field
     * "roles" di dalam data.user, dipertahankan supaya fitur role-based
     * yang udah jalan di frontend (Header, filter riwayat, dsb) gak rusak.
     */
    public function login(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'status_code' => 422,
                'message' => 'Validasi gagal',
                'data' => [
                    'errors' => $validator->errors(),
                ],
            ], 422);
        }

        // Login bisa pakai NIK, username, atau email, semua kita cek.
        $user = User::where('nik', $request->username)
            ->orWhere('username', $request->username)
            ->orWhere('email', $request->username)
            ->first();

        if (! $user || ! Hash::check($request->password, $user->password)) {
            // ⭐ Format error ini disamain PERSIS sama contoh "Login Failed"
            // di koleksi Postman pak Tom: status_code 422, tanpa key "data".
            return response()->json([
                'status' => 'error',
                'status_code' => 422,
                'message' => 'The provided credentials are incorrect.',
                'errors' => [
                    'username' => ['The provided credentials are incorrect.'],
                ],
            ], 422);
        }

        $tokenName = $request->input('token_name', 'Frontend App');
        $token = $user->createToken($tokenName)->plainTextToken;

        $user->loadMissing('defaultCompany', 'defaultBranch');

        $companies = $user->defaultCompany
            ? [[
                'id' => $user->defaultCompany->id,
                'name' => $user->defaultCompany->name,
                'code' => $user->defaultCompany->code,
            ]]
            : [];

        $branches = $user->defaultBranch
            ? [[
                'id' => $user->defaultBranch->id,
                'company_id' => $user->defaultBranch->company_id,
                'company_code' => $user->defaultCompany?->code,
                'name' => $user->defaultBranch->name,
                'code' => $user->defaultBranch->code,
            ]]
            : [];

        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'message' => 'Login successful',
            'data' => [
                'token' => $token,
                'token_type' => 'Bearer',
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'full_name' => $user->name,
                    'email' => $user->email,
                    'nik' => $user->nik,
                    'position_name' => $user->position_name,
                    'department_name' => $user->department_name,
                    'default_company_id' => $user->default_company_id,
                    'default_branch_id' => $user->default_branch_id,
                ],
                'navigation' => [],
                'companies' => $companies,
                'branches' => $branches,
                // ⭐ Bonus kita, TIDAK ADA di API asli pak Tom. Ditaruh di
                // sini (sejajar sama "user", bukan di dalamnya) karena
                // frontend (login.tsx) baca dari data.data.roles langsung.
                'roles' => $user->roles ?? [],
            ],
        ]);
    }

    /**
     * ================= LOGOUT =================
     * Hapus token yang lagi dipakai (endpoint ini gak ada di koleksi
     * Postman pak Tom, tapi tetep disiapin buat kelengkapan & keamanan -
     * lihat diskusi soal token security sebelumnya).
     */
    public function logout(Request $request): JsonResponse
    {
        $request->user()?->currentAccessToken()?->delete();

        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'message' => 'Logout berhasil',
            'data' => null,
        ]);
    }
}
