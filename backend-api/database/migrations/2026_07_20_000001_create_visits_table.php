<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('visits', function (Blueprint $table) {
            $table->id();

            // ================= PENUGASAN =================
            $table->foreignId('assigned_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();

            // ================= INFO TUGAS KUNJUNGAN =================
            $table->string('title');
            // ⭐ "description" ada di body Create/Update Visit API asli pak
            // Tom, sebelumnya gak ada di kita.
            $table->text('description')->nullable();
            $table->string('meeting_with')->nullable();
            // ⭐ Posisi/jabatan orang yang ditemui, dipakai buat bentuk
            // object "meeting_with": {"name":..., "position":...} di detail
            // visit (API asli pak Tom).
            $table->string('meeting_with_position')->nullable();
            $table->string('customer')->nullable();
            $table->text('address')->nullable();
            $table->date('date');
            $table->time('time')->nullable();

            // ================= LOKASI TARGET (BUAT VALIDASI RADIUS) =================
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();

            // ================= STATUS =================
            // pending -> in_progress (sudah check-in) -> completed (sudah checkout + lapor)
            $table->enum('status', ['pending', 'in_progress', 'completed'])->default('pending');

            // ================= CHECK-IN =================
            $table->timestamp('checkin_at')->nullable();
            $table->decimal('checkin_latitude', 10, 7)->nullable();
            $table->decimal('checkin_longitude', 10, 7)->nullable();
            $table->decimal('checkin_distance_meters', 10, 2)->nullable();
            $table->decimal('checkin_accuracy', 10, 2)->nullable();
            $table->string('checkin_photo_path')->nullable();

            // ================= CHECK-OUT =================
            $table->timestamp('checkout_at')->nullable();
            $table->decimal('checkout_latitude', 10, 7)->nullable();
            $table->decimal('checkout_longitude', 10, 7)->nullable();
            $table->decimal('checkout_distance_meters', 10, 2)->nullable();
            $table->decimal('checkout_accuracy', 10, 2)->nullable();
            $table->string('checkout_photo_path')->nullable();

            // ================= LAPORAN KERJA =================
            $table->timestamp('report_at')->nullable();
            $table->text('hasil_kunjungan')->nullable();
            // Status & tanggal follow-up laporan (ada di object "report" pas
            // Detail Visit API asli pak Tom).
            $table->string('report_status')->nullable();
            $table->date('report_follow_up_date')->nullable();
            // Path foto/video laporan disimpan sebagai JSON array of string.
            $table->json('report_media')->nullable();

            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('visits');
    }
};
