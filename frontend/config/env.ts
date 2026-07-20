// Expo secara otomatis menginline variabel EXPO_PUBLIC_* dari .env.local ke bundle JS.
// Untuk production, set EXPO_PUBLIC_API_BASE_URL di environment build atau EAS.
// Fallback ke production URL jika variabel tidak di-set.

export const Env = {
  API_BASE_URL:
    process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://hris.beautyworld.co.id",

  GOOGLE_MAPS_API_KEY: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? "",
};
