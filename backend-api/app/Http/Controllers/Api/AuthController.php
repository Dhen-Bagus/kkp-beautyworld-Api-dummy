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
     * Login menggunakan NIK, username, atau email. Mengembalikan token Sanctum.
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

        $user = User::where('nik', $request->username)
            ->orWhere('username', $request->username)
            ->orWhere('email', $request->username)
            ->first();

        if (! $user || ! Hash::check($request->password, $user->password)) {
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
                'roles' => $user->roles ?? [],
            ],
        ]);
    }

    /**
     * Hapus token yang sedang digunakan.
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
