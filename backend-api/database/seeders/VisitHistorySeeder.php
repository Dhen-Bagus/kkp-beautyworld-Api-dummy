<?php

namespace Database\Seeders;

use App\Models\User;
use App\Models\Visit;
use Carbon\Carbon;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class VisitHistorySeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Rentang jumlah kunjungan per user per bulan.
     */
    private const MIN_VISITS_PER_MONTH = 18;

    private const MAX_VISITS_PER_MONTH = 22;

    /**
     * Isi riwayat kunjungan (status completed + laporan) di bulan-bulan sebelumnya,
     * supaya menu "Riwayat Kunjungan" tidak kosong untuk bulan yang sudah lewat.
     */
    public function run(): void
    {
        $trainer = User::where('username', '25110002')->first();

        // Semua user selain Team Leader dianggap "pekerja lapangan" (Teknisi,
        // Trainer, Driver, dst) dan tetap dapat riwayat kunjungan sendiri.
        $workers = User::query()
            ->whereJsonDoesntContain('roles', 'Team Leader')
            ->get();

        if ($workers->isEmpty()) {
            $this->command?->warn('VisitHistorySeeder: tidak ada user non-Team Leader, jalankan DatabaseSeeder dulu.');

            return;
        }

        $lokasi = [
            ['name' => 'Sozo Skin Clinic - Bintaro', 'address' => 'Jl. Bintaro Utama, Tangerang Selatan', 'lat' => -6.2725, 'lng' => 106.7183, 'pic' => 'Dr. Anisa', 'pic_position' => 'Dokter Penanggung Jawab'],
            ['name' => 'Beauty World Clinic - Kemang', 'address' => 'Jl. Kemang Raya, Jakarta Selatan', 'lat' => -6.2607, 'lng' => 106.8133, 'pic' => 'Pak Rudi', 'pic_position' => 'Supervisor Klinik'],
            ['name' => 'Radiance Aesthetic - Senopati', 'address' => 'Jl. Senopati, Jakarta Selatan', 'lat' => -6.2297, 'lng' => 106.8058, 'pic' => 'Bu Winda', 'pic_position' => 'Manager Klinik'],
            ['name' => 'Glow Beauty Clinic - Pondok Indah', 'address' => 'Jl. Metro Pondok Indah, Jakarta Selatan', 'lat' => -6.2659, 'lng' => 106.7838, 'pic' => 'Bu Sari', 'pic_position' => 'Owner'],
            ['name' => 'Luminous Skin Center - Kebayoran', 'address' => 'Jl. Kebayoran Baru, Jakarta Selatan', 'lat' => -6.2443, 'lng' => 106.7996, 'pic' => 'Pak Dedi', 'pic_position' => 'Manager Operasional'],
            ['name' => 'Aura Aesthetic Clinic - Cipete', 'address' => 'Jl. Cipete Raya, Jakarta Selatan', 'lat' => -6.2762, 'lng' => 106.7994, 'pic' => 'Dr. Farah', 'pic_position' => 'Dokter Penanggung Jawab'],
            ['name' => 'Bella Skin Clinic - Fatmawati', 'address' => 'Jl. RS Fatmawati, Jakarta Selatan', 'lat' => -6.2933, 'lng' => 106.7973, 'pic' => 'Pak Bram', 'pic_position' => 'Supervisor Klinik'],
            ['name' => 'Elite Aesthetic - Cilandak', 'address' => 'Jl. TB Simatupang, Cilandak, Jakarta Selatan', 'lat' => -6.2884, 'lng' => 106.8007, 'pic' => 'Bu Melly', 'pic_position' => 'Owner'],
        ];

        $catatan = [
            'Servis rutin bulanan, semua alat berfungsi normal.',
            'Maintenance & kalibrasi alat laser, tidak ada kendala.',
            'Pengecekan kondisi mesin, sudah dilakukan pembersihan filter.',
            'Instalasi ulang software alat, training singkat ke staff klinik.',
            'Penggantian sparepart minor, alat kembali normal.',
            'Kunjungan rutin pengecekan kondisi alat, semua aman.',
            'Kalibrasi ulang sensor, hasil sudah sesuai standar.',
            'Pengecekan berkala & pembersihan komponen alat.',
        ];

        $jenisKunjungan = [
            ['title' => 'Servis Rutin Bulanan', 'description' => 'Servis rutin bulanan & kalibrasi alat.'],
            ['title' => 'Maintenance Alat Laser', 'description' => 'Cek & maintenance rutin alat laser sesuai jadwal.'],
            ['title' => 'Instalasi & Training Alat', 'description' => 'Instalasi/update software alat & training singkat ke staff klinik.'],
            ['title' => 'Pengecekan Kondisi Alat', 'description' => 'Kunjungan rutin pengecekan kondisi & performa alat.'],
            ['title' => 'Kalibrasi Alat', 'description' => 'Kalibrasi ulang sensor & komponen alat.'],
            ['title' => 'Penggantian Sparepart', 'description' => 'Penggantian sparepart minor yang sudah aus.'],
        ];

        // Mulai dari Januari tahun berjalan, sampai bulan berjalan (termasuk).
        // Untuk bulan berjalan, kunjungan cuma diisi sampai H-1 (kemarin) biar
        // gak ada data kunjungan dengan jam check-in di masa depan.
        $today = now();
        $period = Carbon::create($today->year, 1, 1)->startOfMonth();
        $lastMonth = $today->copy()->startOfMonth();

        $months = [];
        while ($period->lte($lastMonth)) {
            $months[] = $period->copy();
            $period->addMonthNoOverflow();
        }

        foreach ($workers as $user) {
            foreach ($months as $monthAnchor) {
                $isCurrentMonth = $monthAnchor->year === $today->year && $monthAnchor->month === $today->month;
                $availableDays = $isCurrentMonth ? max($today->day - 1, 0) : $monthAnchor->daysInMonth;

                if ($availableDays <= 0) {
                    continue;
                }

                // Range acak beda-beda tiap user & tiap bulan, bukan angka tetap.
                $visitCount = min(
                    rand(self::MIN_VISITS_PER_MONTH, self::MAX_VISITS_PER_MONTH),
                    $availableDays
                );

                $days = collect(range(1, $availableDays))
                    ->shuffle()
                    ->take($visitCount)
                    ->sort()
                    ->values();

                foreach ($days as $day) {
                    $loc = $lokasi[array_rand($lokasi)];
                    $jenis = $jenisKunjungan[array_rand($jenisKunjungan)];

                    $visitDate = Carbon::create($monthAnchor->year, $monthAnchor->month, $day);
                    $checkinAt = $visitDate->copy()->setTime(rand(8, 15), rand(0, 59));
                    $checkoutAt = $checkinAt->copy()->addMinutes(rand(45, 150));

                    Visit::create([
                        'assigned_user_id' => $user->id,
                        'created_by' => $trainer?->id,
                        'title' => $jenis['title'],
                        'description' => $jenis['description'],
                        'meeting_with' => $loc['pic'],
                        'meeting_with_position' => $loc['pic_position'],
                        'customer' => $loc['name'],
                        'address' => $loc['address'],
                        'date' => $visitDate->toDateString(),
                        'time' => $checkinAt->format('H:i'),
                        'latitude' => $loc['lat'],
                        'longitude' => $loc['lng'],
                        'status' => 'completed',
                        'checkin_at' => $checkinAt->clone()->utc(),
                        'checkin_latitude' => $loc['lat'],
                        'checkin_longitude' => $loc['lng'],
                        'checkin_distance_meters' => round(mt_rand(0, 8000) / 100, 2),
                        'checkout_at' => $checkoutAt->clone()->utc(),
                        'checkout_latitude' => $loc['lat'],
                        'checkout_longitude' => $loc['lng'],
                        'checkout_distance_meters' => round(mt_rand(0, 8000) / 100, 2),
                        'report_at' => $checkoutAt->clone()->addMinutes(5)->utc(),
                        'hasil_kunjungan' => $catatan[array_rand($catatan)],
                        'report_status' => 'selesai',
                    ]);
                }

                $this->command?->info("VisitHistorySeeder: {$user->name} - {$monthAnchor->format('F Y')} = {$visitCount} kunjungan");
            }
        }
    }
}
