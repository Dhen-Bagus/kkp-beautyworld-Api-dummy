// utils/geofence.ts
//
// ================= GEOFENCE / VALIDASI RADIUS ABSEN =================
// Dipakai bareng-bareng oleh halaman Absen Masuk (check-in) dan Checkout,
// biar user cuma bisa absen kalau posisinya emang deket sama lokasi
// customer/klinik yang sudah di-lock waktu tugas kunjungan dibuat.

import { getDistance } from "geolib";

// ⭐⭐⭐ UBAH RADIUS ABSEN DI SINI SAJA ⭐⭐⭐
// Satuan: METER. Ini jarak maksimal antara lokasi device user dengan titik
// lokasi customer/klinik. Kalau jaraknya LEBIH dari angka ini, absen masuk
// (check-in) MAUPUN checkout bakal DITOLAK.
//
// Contoh: mau perketat dari 100 meter jadi 50 meter? Tinggal ganti angka di
// bawah ini jadi 50. Otomatis berlaku ke semua halaman yang import konstanta
// ini (absenmasuk-kunjungan.tsx & checkout.tsx) — gak perlu ubah di tempat lain.
export const MAX_CHECKIN_RADIUS_METERS = 100;

export type Coordinate = {
  lat: number;
  lng: number;
};

export type GeofenceResult = {
  // Jarak user ke lokasi target, dalam meter (dibulatkan)
  distanceMeters: number;
  // true kalau user masih di dalam radius yang diizinkan
  isWithinRadius: boolean;
  // Akurasi GPS device saat pengambilan lokasi (dari expo-location), meter.
  // null kalau device/browser gak ngasih info akurasi.
  gpsAccuracyMeters: number | null;
  // Radius maksimal yang dipakai buat pengecekan ini (biar gampang ditampilkan)
  maxRadiusMeters: number;
};

/**
 * ================= HITUNG JARAK & CEK RADIUS =================
 * Hitung jarak (meter) antara lokasi user sekarang dengan lokasi target
 * (customer/klinik yang sudah di-lock), lalu cek apakah user masih ada di
 * dalam radius maksimal yang diizinkan (MAX_CHECKIN_RADIUS_METERS).
 *
 * Pakai library "geolib" (udah ada di package.json) buat hitung jarak garis
 * lurus antar 2 koordinat (haversine formula), akurat buat jarak-jarak
 * pendek kayak gini (puluhan-ratusan meter).
 */
export function checkGeofence(
  current: Coordinate,
  target: Coordinate,
  gpsAccuracyMeters: number | null = null,
  maxRadiusMeters: number = MAX_CHECKIN_RADIUS_METERS,
): GeofenceResult {
  const distanceMeters = getDistance(
    { latitude: current.lat, longitude: current.lng },
    { latitude: target.lat, longitude: target.lng },
  );

  return {
    distanceMeters,
    isWithinRadius: distanceMeters <= maxRadiusMeters,
    gpsAccuracyMeters,
    maxRadiusMeters,
  };
}

/**
 * ================= FORMAT JARAK JADI TEKS =================
 * Contoh: 850 -> "850 meter", 1500 -> "1.50 km"
 */
export function formatDistance(distanceMeters: number): string {
  if (distanceMeters >= 1000) {
    return `${(distanceMeters / 1000).toFixed(2)} km`;
  }
  return `${Math.round(distanceMeters)} meter`;
}

/**
 * ================= FORMAT PESAN HASIL GEOFENCE =================
 * Teks siap-pakai buat ditampilkan di Alert atau kartu info hasil
 * pengecekan radius (jarak + akurasi GPS + radius maksimal).
 */
export function formatGeofenceMessage(result: GeofenceResult): string {
  const jarak = formatDistance(result.distanceMeters);

  const akurasi =
    result.gpsAccuracyMeters != null
      ? `±${Math.round(result.gpsAccuracyMeters)} meter`
      : "tidak diketahui";

  return (
    `📍 Jarak Anda ke lokasi tujuan: ${jarak}\n` +
    `🎯 Radius maksimal yang diizinkan: ${result.maxRadiusMeters} meter\n` +
    `📡 Akurasi GPS device: ${akurasi}`
  );
}
