<?php

namespace Database\Seeders;

use App\Models\Branch;
use App\Models\Company;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed database dengan akun & data kunjungan dummy, biar pas didemoin
     * ke dospem/penguji kelihatan hidup (bukan database kosong).
     *
     * ⭐ Pola akun (email, nik, password) di bawah ini DISAMAIN sama akun
     * testing yang dipakai di koleksi Postman API asli pak Tom
     * (admin@test.com / teknisi@test.com / trainer@test.com /
     * driver@test.com, password "beautyworld"), TAPI datanya tetap dummy
     * (bukan akun karyawan asli).
     *
     * Semua akun pakai password yang sama: "beautyworld"
     */
    public function run(): void
    {
        // ================= COMPANY & BRANCH =================
        // Nama/kode ini disamain persis sama contoh response login di
        // koleksi Postman pak Tom ("PT DKI" / "DKI", "Head Office" / "HO-01").
        $company = Company::create([
            'name' => 'PT DKI',
            'code' => 'DKI',
        ]);

        $branch = Branch::create([
            'company_id' => $company->id,
            'name' => 'Head Office',
            'code' => 'HO-01',
        ]);

        // ================= ADMIN =================
        User::create([
            'name' => 'admin',
            'nik' => '25110001',
            'username' => '25110001',
            'email' => 'admin@test.com',
            'position_name' => 'Admin',
            'department_name' => 'IT',
            'default_company_id' => $company->id,
            'default_branch_id' => $branch->id,
            'roles' => ['Team Leader'],
            'password' => Hash::make('beautyworld'),
        ]);

        // ================= TRAINER (setara Team Leader) =================
        $trainer = User::create([
            'name' => 'Budi Santoso',
            'nik' => '25110002',
            'username' => '25110002',
            'email' => 'trainer@test.com',
            'position_name' => 'Trainer',
            'department_name' => 'Operasional',
            'default_company_id' => $company->id,
            'default_branch_id' => $branch->id,
            'roles' => ['Team Leader'],
            'password' => Hash::make('beautyworld'),
        ]);

        // ================= TEKNISI =================
        $teknisi1 = User::create([
            'name' => 'Ahmad Fadli',
            'nik' => '25110003',
            'username' => '25110003',
            'email' => 'teknisi1@test.com',
            'position_name' => 'Teknisi',
            'department_name' => 'Operasional',
            'default_company_id' => $company->id,
            'default_branch_id' => $branch->id,
            'roles' => ['Teknisi'],
            'password' => Hash::make('beautyworld'),
        ]);

        $teknisi2 = User::create([
            'name' => 'Siti Rahma',
            'nik' => '25110004',
            'username' => '25110004',
            'email' => 'teknisi2@test.com',
            'position_name' => 'Teknisi',
            'department_name' => 'Operasional',
            'default_company_id' => $company->id,
            'default_branch_id' => $branch->id,
            'roles' => ['Teknisi'],
            'password' => Hash::make('beautyworld'),
        ]);

        $teknisi3 = User::create([
            'name' => 'Dedi Kurniawan',
            'nik' => '25110005',
            'username' => '25110005',
            'email' => 'teknisi3@test.com',
            'position_name' => 'Teknisi',
            'department_name' => 'Operasional',
            'default_company_id' => $company->id,
            'default_branch_id' => $branch->id,
            'roles' => ['Teknisi'],
            'password' => Hash::make('beautyworld'),
        ]);

        // ================= DRIVER =================
        User::create([
            'name' => 'Joko Susilo',
            'nik' => '25110006',
            'username' => '25110006',
            'email' => 'driver@test.com',
            'position_name' => 'Driver',
            'department_name' => 'Operasional',
            'default_company_id' => $company->id,
            'default_branch_id' => $branch->id,
            'roles' => ['Driver'],
            'password' => Hash::make('beautyworld'),
        ]);

        // ================= KUNJUNGAN DUMMY =================
        // Titik lokasi contoh (area Jakarta Selatan), silakan sesuaikan
        // sama titik yang deket lokasi kamu waktu demo biar validasi
        // radius check-in gampang dites.
        $lokasi = [
            ['name' => 'Sozo Skin Clinic - Bintaro', 'address' => 'Jl. Bintaro Utama, Tangerang Selatan', 'lat' => -6.2725, 'lng' => 106.7183],
            ['name' => 'Beauty World Clinic - Kemang', 'address' => 'Jl. Kemang Raya, Jakarta Selatan', 'lat' => -6.2607, 'lng' => 106.8133],
            ['name' => 'Radiance Aesthetic - Senopati', 'address' => 'Jl. Senopati, Jakarta Selatan', 'lat' => -6.2297, 'lng' => 106.8058],
        ];

        // 1) Kunjungan status pending (belum dikerjain)
        Visit::create([
            'assigned_user_id' => $teknisi1->id,
            'created_by' => $trainer->id,
            'title' => 'Maintenance Alat Laser',
            'description' => 'Cek & maintenance rutin alat laser sesuai jadwal bulanan.',
            'meeting_with' => 'Dr. Anisa',
            'customer' => $lokasi[0]['name'],
            'address' => $lokasi[0]['address'],
            'date' => now()->addDay()->toDateString(),
            'time' => '10:00',
            'latitude' => $lokasi[0]['lat'],
            'longitude' => $lokasi[0]['lng'],
            'status' => 'pending',
        ]);

        // 2) Kunjungan status in_progress (udah check-in, belum checkout)
        Visit::create([
            'assigned_user_id' => $teknisi2->id,
            'created_by' => $trainer->id,
            'title' => 'Instalasi Mesin Baru',
            'description' => 'Instalasi & training penggunaan mesin baru ke staff klinik.',
            'meeting_with' => 'Pak Rudi',
            'customer' => $lokasi[1]['name'],
            'address' => $lokasi[1]['address'],
            'date' => now()->toDateString(),
            'time' => '09:00',
            'latitude' => $lokasi[1]['lat'],
            'longitude' => $lokasi[1]['lng'],
            'status' => 'in_progress',
            'checkin_at' => now()->subHours(2),
            'checkin_latitude' => $lokasi[1]['lat'] + 0.0002,
            'checkin_longitude' => $lokasi[1]['lng'] + 0.0002,
            'checkin_distance_meters' => 28.4,
        ]);

        // 3) Kunjungan status completed (udah lengkap, ada laporan)
        Visit::create([
            'assigned_user_id' => $teknisi3->id,
            'created_by' => $trainer->id,
            'title' => 'Servis Rutin Bulanan',
            'description' => 'Servis rutin bulanan & kalibrasi alat.',
            'meeting_with' => 'Bu Winda',
            'meeting_with_position' => 'Manager Klinik',
            'customer' => $lokasi[2]['name'],
            'address' => $lokasi[2]['address'],
            'date' => now()->subDays(3)->toDateString(),
            'time' => '13:30',
            'latitude' => $lokasi[2]['lat'],
            'longitude' => $lokasi[2]['lng'],
            'status' => 'completed',
            'checkin_at' => now()->subDays(3)->setTime(13, 25),
            'checkin_latitude' => $lokasi[2]['lat'],
            'checkin_longitude' => $lokasi[2]['lng'],
            'checkin_distance_meters' => 12.1,
            'checkout_at' => now()->subDays(3)->setTime(15, 10),
            'checkout_latitude' => $lokasi[2]['lat'],
            'checkout_longitude' => $lokasi[2]['lng'],
            'checkout_distance_meters' => 9.8,
            'report_at' => now()->subDays(3)->setTime(15, 15),
            'hasil_kunjungan' => 'Servis rutin selesai, semua alat berfungsi normal. Sudah dilakukan pengecekan kalibrasi.',
            'report_status' => 'selesai',
        ]);

        // 4) Beberapa kunjungan completed tambahan buat teknisi1 (biar
        // statistik & riwayat kelihatan lebih hidup pas demo)
        for ($i = 1; $i <= 3; $i++) {
            $loc = $lokasi[$i % 3];
            Visit::create([
                'assigned_user_id' => $teknisi1->id,
                'created_by' => $trainer->id,
                'title' => "Kunjungan Rutin #{$i}",
                'description' => 'Kunjungan rutin pengecekan kondisi alat.',
                'meeting_with' => 'Staff Klinik',
                'customer' => $loc['name'],
                'address' => $loc['address'],
                'date' => now()->subDays($i * 5)->toDateString(),
                'time' => '11:00',
                'latitude' => $loc['lat'],
                'longitude' => $loc['lng'],
                'status' => 'completed',
                'checkin_at' => now()->subDays($i * 5)->setTime(10, 55),
                'checkin_latitude' => $loc['lat'],
                'checkin_longitude' => $loc['lng'],
                'checkin_distance_meters' => 15.0,
                'checkout_at' => now()->subDays($i * 5)->setTime(12, 20),
                'checkout_latitude' => $loc['lat'],
                'checkout_longitude' => $loc['lng'],
                'checkout_distance_meters' => 10.5,
                'report_at' => now()->subDays($i * 5)->setTime(12, 25),
                'hasil_kunjungan' => 'Kunjungan selesai, kondisi alat baik.',
                'report_status' => 'selesai',
            ]);
        }

        $this->command->info('Seeder selesai! Semua akun password: beautyworld');
        $this->command->info('Admin       -> username/nik: 25110001, email: admin@test.com');
        $this->command->info('Trainer     -> username/nik: 25110002, email: trainer@test.com (setara Team Leader)');
        $this->command->info('Teknisi 1   -> username/nik: 25110003, email: teknisi1@test.com');
        $this->command->info('Teknisi 2   -> username/nik: 25110004, email: teknisi2@test.com');
        $this->command->info('Teknisi 3   -> username/nik: 25110005, email: teknisi3@test.com');
        $this->command->info('Driver      -> username/nik: 25110006, email: driver@test.com');
    }
}
