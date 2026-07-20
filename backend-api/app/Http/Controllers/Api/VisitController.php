<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class VisitController extends Controller
{
    /**
     * Radius maksimal (meter) buat validasi check-in/checkout, samain
     * kayak MAX_CHECKIN_RADIUS_METERS di utils/geofence.ts frontend.
     */
    private const MAX_RADIUS_METERS = 100;

    /**
     * ================= HITUNG JARAK (HAVERSINE) =================
     * Sama persis logic-nya kayak utils/geofence.ts di frontend, biar
     * hasil hitungan jarak konsisten antara client & server.
     */
    private function distanceMeters(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $earthRadius = 6371000; // meter
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);

        $a = sin($dLat / 2) ** 2
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;
        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));

        return $earthRadius * $c;
    }

    /**
     * ================= FORMAT 1 VISIT =================
     * ⭐ Field-field di dalam sini adalah GABUNGAN (superset) dari struktur
     * "List Visit" & "Detail Visit" di koleksi Postman API asli pak Tom
     * (visit_id, title, date, status, location{name,latitude,longitude},
     * checkin_at, checkout_at, checkin{...}, checkout{...},
     * report{report_at, meeting_with{name,position}, notes, status,
     * follow_up_date, photos}), DITAMBAH beberapa field lama kita
     * (address, assigned_user, hasil_kunjungan, report_media, photo_url,
     * distance_from_target di root) yang masih dipakai frontend supaya
     * gak ada yang rusak. Field tambahan ini ditandain komentar "bonus".
     */
    private function formatVisit(Visit $visit): array
    {
        $visit->loadMissing('assignedUser', 'creator');

        $checkinPhotoUrl = $visit->checkin_photo_path ? Storage::url($visit->checkin_photo_path) : null;
        $checkoutPhotoUrl = $visit->checkout_photo_path ? Storage::url($visit->checkout_photo_path) : null;

        $reportMeetingWith = $visit->meeting_with
            ? [
                'name' => $visit->meeting_with,
                'position' => $visit->meeting_with_position,
            ]
            : null;

        return [
            // bonus: "id" alias dari visit_id, dipakai di beberapa tempat frontend
            'id' => $visit->id,
            'visit_id' => $visit->id,
            'title' => $visit->title,
            'description' => $visit->description,
            // bonus: meeting_with top-level (string) = PIC tugas kunjungan,
            // beda konsep sama report.meeting_with (siapa yang ditemui pas laporan)
            'meeting_with' => $visit->meeting_with,
            'customer' => $visit->customer,
            'address' => $visit->address,
            'status' => $visit->status,
            'date' => optional($visit->date)->format('Y-m-d'),
            'time' => $visit->time,
            'location' => [
                'name' => $visit->customer,
                // bonus: address gak ada di API asli pak Tom, tapi kepake di frontend
                'address' => $visit->address,
                'latitude' => $visit->latitude,
                'longitude' => $visit->longitude,
            ],
            // bonus: assigned_user gak ada di API asli pak Tom
            'assigned_user' => $visit->assignedUser ? [
                'id' => $visit->assignedUser->id,
                'name' => $visit->assignedUser->name,
                'full_name' => $visit->assignedUser->name,
            ] : null,
            'checkin_at' => optional($visit->checkin_at)?->toIso8601String(),
            'checkin' => [
                'checkin_at' => optional($visit->checkin_at)?->toIso8601String(),
                'location' => [
                    'latitude' => $visit->checkin_latitude,
                    'longitude' => $visit->checkin_longitude,
                ],
                'distance_from_target' => $visit->checkin_distance_meters,
                'photo_url' => $checkinPhotoUrl,
            ],
            'checkout_at' => optional($visit->checkout_at)?->toIso8601String(),
            'checkout' => [
                'checkout_at' => optional($visit->checkout_at)?->toIso8601String(),
                'location' => [
                    'latitude' => $visit->checkout_latitude,
                    'longitude' => $visit->checkout_longitude,
                ],
                'duration_minutes' => $visit->checkin_at && $visit->checkout_at
                    ? $visit->checkin_at->diffInMinutes($visit->checkout_at)
                    : null,
                // bonus: distance_from_target di checkout gak ada di API asli pak Tom
                'distance_from_target' => $visit->checkout_distance_meters,
                'photo_url' => $checkoutPhotoUrl,
            ],
            'report' => [
                'report_at' => optional($visit->report_at)?->toIso8601String(),
                'meeting_with' => $reportMeetingWith,
                'notes' => $visit->hasil_kunjungan,
                'status' => $visit->report_status,
                'follow_up_date' => optional($visit->report_follow_up_date)?->format('Y-m-d'),
                'photos' => collect($visit->report_media ?? [])
                    ->map(fn ($path) => Storage::url($path))
                    ->values(),
            ],
            // bonus: field-field flat di bawah ini duplikat dari isi checkin/report,
            // dipertahankan karena masih dibaca di beberapa halaman frontend lama
            'distance_from_target' => $visit->checkin_distance_meters,
            'hasil_kunjungan' => $visit->hasil_kunjungan,
            'report_media' => collect($visit->report_media ?? [])
                ->map(fn ($path) => Storage::url($path))
                ->values(),
            'photo_url' => $checkinPhotoUrl,
            'created_at' => $visit->created_at?->toIso8601String(),
        ];
    }

    /**
     * ================= GET /api/visit =================
     * List kunjungan milik user yang login. Leader bisa filter pakai
     * assigned_user_id buat liat punya bawahan tertentu.
     * ⭐ Query param & bentuk "pagination" disamain sama API asli pak Tom
     * (page, limit, date, status -> pagination{current_page,per_page,
     * total,last_page}). Tetap dukung "per_page" & key "total"/"page" di
     * root sebagai bonus kompatibilitas ke belakang.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Visit::query()->with('assignedUser');

        if ($user->isTeamLeader() && $request->filled('assigned_user_id')) {
            $query->where('assigned_user_id', $request->input('assigned_user_id'));
        } elseif (! $user->isTeamLeader()) {
            // Teknisi/driver biasa cuma boleh liat kunjungan dia sendiri.
            $query->where('assigned_user_id', $user->id);
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('date')) {
            $query->whereDate('date', $request->input('date'));
        }

        $perPage = (int) $request->input('limit', $request->input('per_page', 10));
        $visits = $query->orderByDesc('date')->paginate($perPage);

        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'message' => 'List visit berhasil diambil',
            'data' => [
                'visits' => $visits->getCollection()->map(fn (Visit $v) => $this->formatVisit($v))->values(),
                'pagination' => [
                    'current_page' => $visits->currentPage(),
                    'per_page' => $visits->perPage(),
                    'total' => $visits->total(),
                    'last_page' => $visits->lastPage(),
                ],
                // bonus: dipertahankan buat kompatibilitas kode lama
                'total' => $visits->total(),
                'page' => $visits->currentPage(),
            ],
        ]);
    }

    /**
     * ================= GET /api/visit/subordinates =================
     * Khusus leader: list kunjungan semua bawahannya.
     */
    public function subordinates(Request $request): JsonResponse
    {
        $query = Visit::query()
            ->with('assignedUser')
            ->whereHas('assignedUser', fn ($q) => $q->whereJsonDoesntContain('roles', 'Team Leader'));

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('date')) {
            $query->whereDate('date', $request->input('date'));
        }

        $perPage = (int) $request->input('limit', $request->input('per_page', 10));
        $visits = $query->orderByDesc('date')->paginate($perPage);

        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'message' => 'List visit berhasil diambil',
            'data' => [
                'visits' => $visits->getCollection()->map(fn (Visit $v) => $this->formatVisit($v))->values(),
                'pagination' => [
                    'current_page' => $visits->currentPage(),
                    'per_page' => $visits->perPage(),
                    'total' => $visits->total(),
                    'last_page' => $visits->lastPage(),
                ],
                'total' => $visits->total(),
            ],
        ]);
    }

    /**
     * ================= GET /api/visit/{id} =================
     */
    public function show(Request $request, Visit $visit): JsonResponse
    {
        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'message' => 'Detail visit berhasil diambil',
            'data' => $this->formatVisit($visit),
        ]);
    }

    /**
     * ================= POST /api/visit =================
     * Bikin tugas kunjungan baru (cuma Team Leader).
     * ⭐ Field "description" ditambahin biar samain body Create Visits API
     * asli pak Tom.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string'],
            'description' => ['nullable', 'string'],
            'meeting_with' => ['nullable', 'string'],
            'visit_date' => ['required', 'date'],
            'visit_time' => ['nullable'],
            'location.name' => ['nullable', 'string'],
            'location.address' => ['nullable', 'string'],
            'location.latitude' => ['required', 'numeric'],
            'location.longitude' => ['required', 'numeric'],
            'assigned_user_id' => ['required', 'exists:users,id'],
        ]);

        $visit = Visit::create([
            'assigned_user_id' => $validated['assigned_user_id'],
            'created_by' => $request->user()->id,
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'meeting_with' => $validated['meeting_with'] ?? null,
            'customer' => $validated['location']['name'] ?? null,
            'address' => $validated['location']['address'] ?? null,
            'date' => $validated['visit_date'],
            'time' => $validated['visit_time'] ?? null,
            'latitude' => $validated['location']['latitude'],
            'longitude' => $validated['location']['longitude'],
            'status' => 'pending',
        ]);

        return response()->json([
            'status' => 'success',
            'status_code' => 201,
            'message' => 'Tugas kunjungan berhasil dibuat',
            'data' => $this->formatVisit($visit),
        ], 201);
    }

    /**
     * ================= PUT /api/visit/{id} =================
     */
    public function update(Request $request, Visit $visit): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['sometimes', 'string'],
            'description' => ['nullable', 'string'],
            'meeting_with' => ['nullable', 'string'],
            'visit_date' => ['sometimes', 'date'],
            'visit_time' => ['nullable'],
            'location.name' => ['nullable', 'string'],
            'location.address' => ['nullable', 'string'],
            'location.latitude' => ['sometimes', 'numeric'],
            'location.longitude' => ['sometimes', 'numeric'],
            'assigned_user_id' => ['sometimes', 'exists:users,id'],
        ]);

        $visit->update([
            'assigned_user_id' => $validated['assigned_user_id'] ?? $visit->assigned_user_id,
            'title' => $validated['title'] ?? $visit->title,
            'description' => $validated['description'] ?? $visit->description,
            'meeting_with' => $validated['meeting_with'] ?? $visit->meeting_with,
            'customer' => $validated['location']['name'] ?? $visit->customer,
            'address' => $validated['location']['address'] ?? $visit->address,
            'date' => $validated['visit_date'] ?? $visit->date,
            'time' => $validated['visit_time'] ?? $visit->time,
            'latitude' => $validated['location']['latitude'] ?? $visit->latitude,
            'longitude' => $validated['location']['longitude'] ?? $visit->longitude,
        ]);

        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'message' => 'Tugas kunjungan berhasil diupdate',
            'data' => $this->formatVisit($visit),
        ]);
    }

    /**
     * ================= DELETE /api/visit/{id} =================
     */
    public function destroy(Visit $visit): JsonResponse
    {
        $visit->delete();

        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'message' => 'Tugas kunjungan berhasil dihapus',
            'data' => null,
        ]);
    }

    /**
     * ================= POST /api/visit/{id}/start =================
     * Check-in / absen masuk.
     * ⭐ API asli pak Tom kirim foto sebagai FILE UPLOAD (multipart,
     * location[accuracy] ikut dikirim juga). Frontend HP kita yang lama
     * kirim foto sebagai STRING BASE64 lewat JSON. Endpoint ini DIBIKIN
     * DUKUNG DUA-DUANYA biar app HP tetap jalan & tetap bisa ditest persis
     * kayak koleksi Postman pak Tom (kirim file beneran).
     */
    public function start(Request $request, Visit $visit): JsonResponse
    {
        $validated = $request->validate([
            'checkin_at' => ['required'],
            'location.latitude' => ['required', 'numeric'],
            'location.longitude' => ['required', 'numeric'],
            'location.accuracy' => ['nullable', 'numeric'],
            'photo' => ['required'],
            'notes' => ['nullable', 'string'],
        ]);

        $lat = $validated['location']['latitude'];
        $lng = $validated['location']['longitude'];
        $accuracy = $validated['location']['accuracy'] ?? null;

        $distance = ($visit->latitude && $visit->longitude)
            ? $this->distanceMeters((float) $visit->latitude, (float) $visit->longitude, $lat, $lng)
            : 0;

        if ($request->hasFile('photo')) {
            // Kirim sebagai file upload beneran (multipart) -> sesuai API asli pak Tom.
            $photoPath = $request->file('photo')->store('checkin-photos', 'public');
        } else {
            // Kirim sebagai string base64 (JSON) -> sesuai frontend HP kita saat ini.
            $photoPath = $this->storeBase64Photo((string) $request->input('photo'), 'checkin');
        }

        $visit->update([
            'status' => 'in_progress',
            'checkin_at' => $validated['checkin_at'],
            'checkin_latitude' => $lat,
            'checkin_longitude' => $lng,
            'checkin_accuracy' => $accuracy,
            'checkin_distance_meters' => round($distance, 2),
            'checkin_photo_path' => $photoPath,
        ]);

        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'message' => 'Check-in berhasil',
            'data' => [
                'visit_id' => $visit->id,
                'checkin_at' => $visit->checkin_at?->toIso8601String(),
                'location' => ['latitude' => (float) $lat, 'longitude' => (float) $lng],
                'distance_from_target' => round($distance, 2),
                'photo_url' => $photoPath ? Storage::url($photoPath) : null,
            ],
        ]);
    }

    /**
     * ================= POST /api/visit/{id}/finish =================
     * Checkout. ⭐ Sama kayak start(): dukung file upload (sesuai API asli
     * pak Tom) MAUPUN base64 (sesuai frontend HP kita), plus location[accuracy].
     */
    public function finish(Request $request, Visit $visit): JsonResponse
    {
        $validated = $request->validate([
            'checkout_at' => ['required'],
            'location.latitude' => ['required', 'numeric'],
            'location.longitude' => ['required', 'numeric'],
            'location.accuracy' => ['nullable', 'numeric'],
            'photo' => ['required'],
            'notes' => ['nullable', 'string'],
        ]);

        $lat = $validated['location']['latitude'];
        $lng = $validated['location']['longitude'];
        $accuracy = $validated['location']['accuracy'] ?? null;

        $distance = ($visit->latitude && $visit->longitude)
            ? $this->distanceMeters((float) $visit->latitude, (float) $visit->longitude, $lat, $lng)
            : 0;

        if ($request->hasFile('photo')) {
            $photoPath = $request->file('photo')->store('checkout-photos', 'public');
        } else {
            $photoPath = $this->storeBase64Photo((string) $request->input('photo'), 'checkout');
        }

        $visit->update([
            'status' => 'completed',
            'checkout_at' => $validated['checkout_at'],
            'checkout_latitude' => $lat,
            'checkout_longitude' => $lng,
            'checkout_accuracy' => $accuracy,
            'checkout_distance_meters' => round($distance, 2),
            'checkout_photo_path' => $photoPath,
        ]);

        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'message' => 'Checkout berhasil',
            'data' => [
                'visit_id' => $visit->id,
                'checkout_at' => $visit->checkout_at?->toIso8601String(),
                'location' => ['latitude' => (float) $lat, 'longitude' => (float) $lng],
                'distance_from_target' => round($distance, 2),
                'photo_url' => $photoPath ? Storage::url($photoPath) : null,
            ],
        ]);
    }

    /**
     * ================= POST /api/visit/{id}/report =================
     * Laporan kerja (FormData: report_at, meeting_with, report_notes, photos[]).
     * ⭐ Field "status" ditambahin di response, samain API asli pak Tom.
     */
    public function report(Request $request, Visit $visit): JsonResponse
    {
        $validated = $request->validate([
            'report_at' => ['nullable'],
            'meeting_with' => ['nullable', 'string'],
            'report_notes' => ['nullable', 'string'],
            'location.latitude' => ['nullable', 'numeric'],
            'location.longitude' => ['nullable', 'numeric'],
            'photos' => ['sometimes', 'array'],
            'photos.*' => ['file', 'max:51200'],
        ]);

        $mediaPaths = $visit->report_media ?? [];

        foreach ($request->file('photos', []) as $file) {
            $mediaPaths[] = $file->store('report-media', 'public');
        }

        $visit->update([
            'report_at' => $validated['report_at'] ?? now(),
            'meeting_with' => $validated['meeting_with'] ?? $visit->meeting_with,
            'hasil_kunjungan' => $validated['report_notes'] ?? $visit->hasil_kunjungan,
            'report_status' => $visit->report_status ?? 'pending',
            'report_media' => $mediaPaths,
        ]);

        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'message' => 'Laporan kunjungan berhasil dikirim',
            'data' => [
                'visit_id' => $visit->id,
                'status' => $visit->status,
                'photo_urls' => collect($mediaPaths)->map(fn ($p) => Storage::url($p))->values(),
            ],
        ]);
    }

    /**
     * ================= GET /api/visit-summaries =================
     * ⭐ Endpoint baru, gak ada sebelumnya di kita, ditambahin biar sama
     * persis kayak "Get Data Summaries" di koleksi Postman pak Tom.
     * Query: date_from, date_to (opsional).
     */
    public function summaries(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Visit::query();

        if (! $user->isTeamLeader()) {
            $query->where('assigned_user_id', $user->id);
        }

        $dateFrom = $request->input('date_from');
        $dateTo = $request->input('date_to');

        if ($dateFrom) {
            $query->whereDate('date', '>=', $dateFrom);
        }

        if ($dateTo) {
            $query->whereDate('date', '<=', $dateTo);
        }

        $visits = $query->get();

        $totalVisits = $visits->count();

        $distinctDays = $visits->pluck('date')->map(fn ($d) => optional($d)->format('Y-m-d'))->filter()->unique()->count();
        $averageDailyVisit = $distinctDays > 0 ? round($totalVisits / $distinctDays, 2) : 0;

        $completed = $visits->filter(fn (Visit $v) => $v->checkin_at && $v->checkout_at);
        $totalMinutes = $completed->sum(fn (Visit $v) => $v->checkin_at->diffInMinutes($v->checkout_at));
        $averageVisitDuration = $completed->count() > 0 ? round($totalMinutes / $completed->count(), 1) : 0;
        $totalVisitHours = round($totalMinutes / 60, 1);

        return response()->json([
            'status' => 'success',
            'status_code' => 200,
            'data' => [
                'total_visits' => $totalVisits,
                'average_daily_visit' => $averageDailyVisit,
                'average_visit_duration' => $averageVisitDuration,
                'total_visit_hours' => $totalVisitHours,
            ],
        ]);
    }

    /**
     * Simpan foto base64 (dari check-in) ke storage, balikin path relatif-nya.
     */
    private function storeBase64Photo(string $base64, string $folder): ?string
    {
        if (! str_contains($base64, 'base64,')) {
            return null;
        }

        [, $data] = explode('base64,', $base64, 2);
        $binary = base64_decode($data);

        $filename = $folder.'/'.uniqid().'.jpg';
        Storage::disk('public')->put($filename, $binary);

        return $filename;
    }
}
