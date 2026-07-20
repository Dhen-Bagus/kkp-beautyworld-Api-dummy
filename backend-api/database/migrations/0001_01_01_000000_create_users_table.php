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
        // ================= COMPANIES & BRANCHES =================
        // Dua tabel ini DIBIKIN BARU biar response login/data user sama
        // persis strukturnya kayak API asli pak Tom (ada "companies" &
        // "branches" di response login, "default_company_id" &
        // "default_branch_id" di data user).
        Schema::create('companies', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('code')->unique();
            $table->timestamps();
        });

        Schema::create('branches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('name');
            $table->string('code')->unique();
            $table->timestamps();
        });

        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            // NIK dipakai sebagai username login (sama kayak API asli kantor,
            // frontend kirim field "username" yang isinya NIK).
            $table->string('nik')->unique();
            $table->string('username')->unique();
            $table->string('position_name')->nullable();
            // ⭐ Field di bawah ini (department_name, default_company_id,
            // default_branch_id) ada di response API asli pak Tom, jadi
            // ditambahin biar strukturnya sama persis.
            $table->string('department_name')->nullable();
            $table->foreignId('default_company_id')->nullable()->constrained('companies')->nullOnDelete();
            $table->foreignId('default_branch_id')->nullable()->constrained('branches')->nullOnDelete();
            // ⭐ Roles: TIDAK ADA di API asli pak Tom, ini tambahan KITA
            // doang, dipertahankan supaya fitur role-based (Header, filter
            // riwayat kunjungan, dsb) yang udah jalan gak rusak.
            // Array of string, contoh ["Team Leader"], ["Teknisi"], ["Driver"]
            $table->json('roles')->nullable();
            $table->string('email')->unique();
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password');
            $table->rememberToken();
            $table->timestamps();
        });

        Schema::create('password_reset_tokens', function (Blueprint $table) {
            $table->string('email')->primary();
            $table->string('token');
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('sessions', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->foreignId('user_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('users');
        Schema::dropIfExists('branches');
        Schema::dropIfExists('companies');
        Schema::dropIfExists('password_reset_tokens');
        Schema::dropIfExists('sessions');
    }
};
