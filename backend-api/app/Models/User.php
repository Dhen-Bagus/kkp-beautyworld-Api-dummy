<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable([
    'name', 'nik', 'username', 'position_name', 'department_name',
    'default_company_id', 'default_branch_id', 'roles', 'email', 'password',
])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'roles' => 'array',
        ];
    }

    /**
     * Nama lengkap yang ditampilkan di frontend (display_name/full_name).
     */
    public function getFullNameAttribute(): string
    {
        return $this->name;
    }

    /**
     * Semua kunjungan yang ditugaskan ke user ini (kalau dia teknisi/driver).
     */
    public function visits(): HasMany
    {
        return $this->hasMany(Visit::class, 'assigned_user_id');
    }

    /**
     * Cek apakah user ini Team Leader.
     */
    public function isTeamLeader(): bool
    {
        return in_array('Team Leader', $this->roles ?? []);
    }

    /**
     * Perusahaan default user ini (dipakai buat isi "companies" di response
     * login, samain struktur API asli pak Tom).
     */
    public function defaultCompany(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'default_company_id');
    }

    /**
     * Cabang default user ini (dipakai buat isi "branches" di response
     * login, samain struktur API asli pak Tom).
     */
    public function defaultBranch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'default_branch_id');
    }
}
