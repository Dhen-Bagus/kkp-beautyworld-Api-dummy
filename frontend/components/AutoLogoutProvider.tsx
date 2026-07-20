// components/AutoLogoutProvider.tsx

import {
  AUTO_LOGOUT_HOUR,
  clearLoginSession,
  getNextLogoutTime,
  hasAutoLoggedOutToday,
  isLogoutTime,
  isUserLoggedIn,
  markAutoLoggedOutToday,
} from "@/utils/authSession";

import { router, usePathname } from "expo-router";
import React, { ReactNode, useCallback, useEffect, useRef } from "react";
import {
  AppState,
  AppStateStatus,
  Platform,
  StyleSheet,
  View,
} from "react-native";

type Props = {
  children: ReactNode;
};

const PUBLIC_ROUTES = ["/", "/login"];

export default function AutoLogoutProvider({ children }: Props) {
  const pathname = usePathname();
  const appState = useRef<AppStateStatus>(AppState.currentState);
  const isLoggingOut = useRef(false);
  const timerRef = useRef<any>(null); // ← PERBAIKAN: pakai any

  const isPublicRoute = PUBLIC_ROUTES.includes(pathname);

  const logoutUser = useCallback(async () => {
    if (isLoggingOut.current) {
      return;
    }

    isLoggingOut.current = true;

    await clearLoginSession();

    router.replace("/login");

    setTimeout(() => {
      isLoggingOut.current = false;
    }, 1000);
  }, []);

  // ================= CEK DAN SET TIMER AUTO LOGOUT =================
  // ⭐ FIX: dulu tiap kali fungsi ini jalan (misalnya kepanggil ulang
  // gara-gara user nyentuh layar lewat resetTimer) dan `isLogoutTime()`
  // masih true (yang PASTI true terus sepanjang sisa hari itu setelah
  // jam logout kelewat), dia langsung logoutUser() lagi. Efeknya: user
  // login ulang sukses, tapi begitu nyentuh layar dashboard langsung
  // ke-tendang balik ke /login lagi, berulang-ulang.
  // Sekarang dikasih penanda "sudah auto-logout hari ini (WIB)" di
  // AsyncStorage, jadi paksa-logout beneran cuma jalan SEKALI per hari.
  const scheduleLogout = useCallback(async () => {
    // Hapus timer yang lama
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    // Cek apakah user sedang login
    const loggedIn = await isUserLoggedIn();

    if (!loggedIn) {
      return;
    }

    const alreadyLoggedOutToday = await hasAutoLoggedOutToday();

    // Cek apakah sudah lewat jam logout DAN belum pernah auto-logout hari ini
    if (isLogoutTime() && !alreadyLoggedOutToday) {
      await markAutoLoggedOutToday();
      await logoutUser();
      return;
    }

    // Hitung waktu sampai jam logout berikutnya (otomatis lompat ke besok
    // kalau jam logout hari ini sudah lewat)
    const delay = getNextLogoutTime();

    console.log(
      `⏰ Akan logout dalam ${Math.round(delay / 60000)} menit (jam ${String(
        AUTO_LOGOUT_HOUR,
      ).padStart(2, "0")}.00 WIB)`,
    );

    // Set timer untuk logout pada jam yang dijadwalkan
    timerRef.current = setTimeout(async () => {
      await markAutoLoggedOutToday();
      logoutUser();
    }, delay);
  }, [logoutUser]);

  // ================= RESET TIMER SAAT ADA AKTIVITAS =================
  const resetTimer = useCallback(async () => {
    if (isPublicRoute) {
      return;
    }

    const loggedIn = await isUserLoggedIn();

    if (!loggedIn) {
      return;
    }

    await scheduleLogout();
  }, [isPublicRoute, scheduleLogout]);

  // ================= INITIAL SETUP =================
  useEffect(() => {
    if (!isPublicRoute) {
      scheduleLogout();
    }

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isPublicRoute, scheduleLogout]);

  // ================= CEK SAAT APP KEMBALI KE FOREGROUND =================
  useEffect(() => {
    const subscription = AppState.addEventListener(
      "change",
      async (nextState) => {
        const previousState = appState.current;
        appState.current = nextState;

        if (
          previousState.match(/inactive|background/) &&
          nextState === "active"
        ) {
          await scheduleLogout();
        }
      },
    );

    return () => {
      subscription.remove();
    };
  }, [scheduleLogout]);

  // ================= WEB: DETEKSI AKTIVITAS =================
  useEffect(() => {
    if (Platform.OS !== "web") {
      return;
    }

    const events = [
      "click",
      "mousemove",
      "keydown",
      "scroll",
      "touchstart",
      "mousedown",
    ];

    const handleActivity = () => {
      console.log(
        "🟢 Aktivitas terdeteksi, tetapi timer tetap berjalan sampai jam 22.00",
      );
    };

    events.forEach((eventName) => {
      window.addEventListener(eventName, handleActivity);
    });

    return () => {
      events.forEach((eventName) => {
        window.removeEventListener(eventName, handleActivity);
      });
    };
  }, []);

  return (
    <View
      style={styles.container}
      onTouchStart={resetTimer}
      onStartShouldSetResponder={() => {
        resetTimer();
        return false;
      }}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
