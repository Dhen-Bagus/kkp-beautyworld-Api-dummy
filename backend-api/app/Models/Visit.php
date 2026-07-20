<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'assigned_user_id',
    'created_by',
    'title',
    'description',
    'meeting_with',
    'meeting_with_position',
    'customer',
    'address',
    'date',
    'time',
    'latitude',
    'longitude',
    'status',
    'checkin_at',
    'checkin_latitude',
    'checkin_longitude',
    'checkin_distance_meters',
    'checkin_accuracy',
    'checkin_photo_path',
    'checkout_at',
    'checkout_latitude',
    'checkout_longitude',
    'checkout_distance_meters',
    'checkout_accuracy',
    'checkout_photo_path',
    'report_at',
    'hasil_kunjungan',
    'report_status',
    'report_follow_up_date',
    'report_media',
])]
class Visit extends Model
{
    use HasFactory;

    protected function casts(): array
    {
        return [
            'date' => 'date',
            'latitude' => 'decimal:7',
            'longitude' => 'decimal:7',
            'checkin_at' => 'datetime',
            'checkout_at' => 'datetime',
            'report_at' => 'datetime',
            'report_follow_up_date' => 'date',
            'checkin_latitude' => 'decimal:7',
            'checkin_longitude' => 'decimal:7',
            'checkin_accuracy' => 'decimal:2',
            'checkout_latitude' => 'decimal:7',
            'checkout_longitude' => 'decimal:7',
            'checkout_accuracy' => 'decimal:2',
            'report_media' => 'array',
        ];
    }

    /**
     * Teknisi/driver yang ditugaskan buat kunjungan ini.
     */
    public function assignedUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_user_id');
    }

    /**
     * Leader yang bikin tugas ini.
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
