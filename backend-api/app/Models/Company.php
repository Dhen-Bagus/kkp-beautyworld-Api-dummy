<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Perusahaan (ada di response login & data user API asli pak Tom sebagai
 * "companies" / "default_company_id"). Buat kebutuhan KKP ini cuma dipakai
 * sebagai data pelengkap struktur response, gak ada logic bisnis khusus.
 */
#[Fillable(['name', 'code'])]
class Company extends Model
{
    use HasFactory;

    public function branches(): HasMany
    {
        return $this->hasMany(Branch::class);
    }
}
