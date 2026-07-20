// utils/authSession.ts

import AsyncStorage from "@react-native-async-storage/async-storage";

export const TOKEN_KEY = "token";
export const USER_KEY = "user";
export const LAST_ACTIVITY_KEY = "last_activity_time";

// ⭐ Tanggal (WIB) terakhir kali auto-logout kejadian. Dipakai supaya
// auto-logout cuma nendang user CUKUP 1X per hari, bukan tiap kali
// nyentuh layar setelah jam logout terlewati (itu bug lama: user login
// ulang sukses tapi langsung ke-logout paksa lagi).
export const LAST_AUTO_LOGOUT_DATE_KEY = "last_auto_logout_date";

// ================= AUTO LOGOUT JAM 20.00 WIB =================
// Jam logout dalam format 24 jam (0-23), SELALU dihitung dalam WIB (UTC+7)
// terlepas dari timezone device/browser user, biar konsisten buat semua user
// di manapun mereka buka aplikasinya.
// ⭐ Ubah di sini kalau mau ganti jam auto-logout.
export const AUTO_LOGOUT_HOUR = 20; // 8 malam WIB
export const AUTO_LOGOUT_MINUTE = 0;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000; // WIB = UTC+7

// ⭐ Ambil jam & menit versi WIB dari sebuah Date, gak peduli timezone device.
// Caranya: geser epoch-nya +7 jam, terus baca pakai getUTC*() (bukan get*())
// biar gak ke-double konversi timezone lokal device.
const getWIBParts = (date: Date) => {
  const shifted = new Date(date.getTime() + WIB_OFFSET_MS);
  return {
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
};

// Cek apakah sekarang (WIB) sudah jam logout
export const isLogoutTime = (): boolean => {
  const { hour, minute } = getWIBParts(new Date());

  if (hour > AUTO_LOGOUT_HOUR) {
    return true; // Sudah lewat jam logout
  }

  if (hour === AUTO_LOGOUT_HOUR && minute >= AUTO_LOGOUT_MINUTE) {
    return true; // Sudah mencapai atau melewati jam logout
  }

  return false;
};

// Dapatkan waktu logout (jam 22.00 WIB) berikutnya, dalam milidetik dari sekarang
export const getNextLogoutTime = (): number => {
  const now = new Date();

  // Geser "sekarang" ke representasi WIB, biar setUTCHours() nyetel jam
  // WIB yang benar (bukan jam lokal device)
  const wibNow = new Date(now.getTime() + WIB_OFFSET_MS);
  const nextLogoutWIB = new Date(wibNow);
  nextLogoutWIB.setUTCHours(AUTO_LOGOUT_HOUR, AUTO_LOGOUT_MINUTE, 0, 0);

  // Kalau jam 22.00 WIB hari ini udah lewat, jadwalkan ke besok
  if (nextLogoutWIB <= wibNow) {
    nextLogoutWIB.setUTCDate(nextLogoutWIB.getUTCDate() + 1);
  }

  // Balikin lagi ke epoch asli (real time) buat dihitung selisihnya
  const nextLogoutReal = nextLogoutWIB.getTime() - WIB_OFFSET_MS;

  return nextLogoutReal - now.getTime();
};

// ⭐ Tanggal hari ini dalam WIB, format "YYYY-MM-DD" — dipakai sebagai
// penanda "hari mana" auto-logout terakhir kejadian.
const getWIBDateString = (date: Date): string => {
  const shifted = new Date(date.getTime() + WIB_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export function getTodayWIBDateString(): string {
  return getWIBDateString(new Date());
}

// Cek apakah auto-logout SUDAH pernah kejadian hari ini (WIB)
export async function hasAutoLoggedOutToday(): Promise<boolean> {
  const savedDate = await AsyncStorage.getItem(LAST_AUTO_LOGOUT_DATE_KEY);
  return savedDate === getTodayWIBDateString();
}

// Tandai kalau auto-logout baru saja kejadian hari ini (WIB)
export async function markAutoLoggedOutToday() {
  await AsyncStorage.setItem(LAST_AUTO_LOGOUT_DATE_KEY, getTodayWIBDateString());
}

export async function saveActivityTime() {
  const now = Date.now();
  await AsyncStorage.setItem(LAST_ACTIVITY_KEY, String(now));
}

export async function getLastActivityTime() {
  const value = await AsyncStorage.getItem(LAST_ACTIVITY_KEY);

  if (!value) {
    return null;
  }

  const parsedValue = Number(value);

  if (Number.isNaN(parsedValue)) {
    return null;
  }

  return parsedValue;
}

export async function clearLoginSession() {
  await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY, LAST_ACTIVITY_KEY]);
}

export async function isUserLoggedIn() {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  return Boolean(token);
}
