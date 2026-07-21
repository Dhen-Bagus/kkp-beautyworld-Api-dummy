<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserController extends Controller
{
    /**
     * List user, dengan filter opsional by role atau nama.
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
            'roles' => $u->roles ?? [],
        ]);

        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'data' => $users,
        ]);
    }
}
