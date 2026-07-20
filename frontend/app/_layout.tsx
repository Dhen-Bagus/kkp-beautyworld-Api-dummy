// app/_layout.tsx

import AutoLogoutProvider from "@/components/AutoLogoutProvider";
import { Stack } from "expo-router";
import React from "react";
import { StatusBar } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

const rootPaddingTop = 0;

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SafeAreaView
        style={{ flex: 1, backgroundColor: "#F3F4F6", paddingTop: rootPaddingTop }}
        edges={[]}
      >
        {/* ⭐ UX FIX: sebelumnya cuma 3 halaman (riwayat-kunjungan,
            tugas-dibuat, laporan-statistik) yang eksplisit set StatusBar
            ke dark-content — halaman lain gak set apa-apa, jadi warna
            icon status bar (jam/baterai/sinyal) bisa "nyangkut" dari
            halaman terakhir yang nge-set-nya pas pindah-pindah menu.
            Di-set sekali di sini biar konsisten dark-content di semua
            halaman (background app kan terang semua). */}
        <StatusBar barStyle="dark-content" backgroundColor="#F3F4F6" />

        {/* ⭐ AutoLogoutProvider WAJIB aktif (jangan di-comment lagi), ini */}
        {/* yang jaga auto-logout jam 22:00 WIB buat keamanan token. */}
        <AutoLogoutProvider>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="login" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="buat-tugas-kunjungan" />
            <Stack.Screen name="laporan-statistik" />
            <Stack.Screen name="destinasi-route" />
            <Stack.Screen name="riwayat-kunjungan" />
            <Stack.Screen name="preview-kunjungan" />
            <Stack.Screen name="absen-masuk-kunjungan" />
          </Stack>
        </AutoLogoutProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
