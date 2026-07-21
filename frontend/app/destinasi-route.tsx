// ================= IMPORT =================
import Header from "@/components/ui/Header";
import { Env } from "@/config/env";

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";

import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

import { Feather } from "@expo/vector-icons";

// ================= COMPONENT =================
export default function DestinasiRoute() {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const taskCardPadding = isMobile ? 16 : 20;
  const taskCardMarginBottom = isMobile ? 12 : 18;
  const taskCardGap = isMobile ? 10 : 14;
  const visitIdMarginTop = isMobile ? 6 : 10;
  const infoTextMarginTop = isMobile ? 6 : 8;
  const locationTextMarginTop = isMobile ? 4 : 5;
  const dividerMarginVertical = isMobile ? 14 : 18;
  const startButtonPadding = isMobile ? 12 : 16;
  const startButtonFontSize = Platform.OS === "web" ? 16 : isMobile ? 14 : 13;
  const statusBadgePaddingHorizontal = isMobile ? 12 : 14;
  const statusBadgePaddingVertical = isMobile ? 6 : 8;

  // ================= STATE =================
  const [taskList, setTaskList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // ================= FAKE GPS =================
  const [fakeGpsDetected, setFakeGpsDetected] = useState(false);
  const [checkingLocation, setCheckingLocation] = useState(false);

  // ================= FETCH VISIT =================
  useEffect(() => {
    fetchVisits();
  }, []);

  const fetchVisits = async () => {
    try {
      setLoading(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        alert("Token login tidak ditemukan");
        return;
      }

      // Halaman ini khusus menampilkan tugas milik user yang login sendiri,
      // jadi selalu filter by assigned_user_id (termasuk saat login sebagai
      // Team Leader, yang tanpa filter ini akan melihat tugas semua orang).
      const userData = await AsyncStorage.getItem("user");
      const currentUserId = userData ? JSON.parse(userData)?.id : null;

      const visitUrl = currentUserId
        ? `${Env.API_BASE_URL}/api/visit?assigned_user_id=${currentUserId}`
        : `${Env.API_BASE_URL}/api/visit`;

      // ================= FETCH API =================
      const response = await fetch(visitUrl, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      const json = await response.json();

      console.log("VISIT RESPONSE :", json);

      if (json.status === "success") {
        const visits = json?.data?.visits || [];

        // ================= HANYA TAMPILKAN YANG BELUM SELESAI =================
        const filteredVisits = visits.filter((visit: any) => {
          return visit.status !== "completed" && visit.checkout_at === null;
        });

        // ⭐ FIX: urutkan dari tugas yang PALING BARU dibuat di paling atas,
        // yang paling lama di paling bawah. Pakai `created_at` (waktu
        // tugas dibuat), BUKAN `date`/`time` (itu jadwal kunjungannya,
        // bisa beda jauh dari kapan tugasnya dibuat). Kalau created_at
        // gak ada, fallback ke visit_id (angka lebih besar = lebih baru).
        // Sama persis kayak logic di menu Tugas Dibuat biar konsisten.
        filteredVisits.sort((a: any, b: any) => {
          const timeA = a.created_at ? new Date(a.created_at).getTime() : null;
          const timeB = b.created_at ? new Date(b.created_at).getTime() : null;

          if (timeA != null && timeB != null && !isNaN(timeA) && !isNaN(timeB)) {
            if (timeA !== timeB) {
              return timeB - timeA;
            }
          }

          const idA = a.visit_id || a.id || 0;
          const idB = b.visit_id || b.id || 0;
          return idB - idA;
        });

        const mappedTasks = filteredVisits.map((visit: any) => {
          // Format jam dari field `time` (API sudah kirim `time`)
          const visitTime = visit.time
            ? visit.time.split(":").slice(0, 2).join(":") + " WIB"
            : "-";

          const checkinTime = visit.checkin_at
            ? new Date(visit.checkin_at).toLocaleTimeString("id-ID", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              }) + " WIB"
            : visitTime;

          let statusText = "Tugas Baru";

          if (visit.status === "in_progress") {
            statusText = "On Progress";
          }

          return {
            id: visit.visit_id,
            title: visit.title,
            clinic: visit.location?.name || "-",
            address: visit.location?.name || "-",
            date: visit.date,
            time: checkinTime,
            visit_time: visit.time || "-",
            meeting_with: visit.meeting_with || "-",
            description: visit.description || "-",
            status: statusText,
            isNew: visit.status === "pending" || visit.status === "in_progress",
          };
        });

        setTaskList(mappedTasks);
      } else {
        alert(json.message || "Gagal mengambil data visit");
      }
    } catch (error) {
      console.log("FETCH VISIT ERROR :", error);
      alert("Server API tidak dapat diakses");
    } finally {
      setLoading(false);
    }
  };

  // ================= CEK FAKE GPS =================
  const checkFakeGpsBeforeStart = async () => {
    try {
      setCheckingLocation(true);

      const permission = await Location.requestForegroundPermissionsAsync();

      if (permission.status !== "granted") {
        alert("Izin lokasi ditolak. Aktifkan izin lokasi terlebih dahulu.");
        return false;
      }

      // ⭐ FIX BUG: expo-location versi WEB defaultnya `maximumAge: Infinity`
      // (bisa balikin lokasi cache lama tanpa batas). Override maximumAge: 0
      // biar tiap ambil lokasi selalu fresh.
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
        maximumAge: 0,
      } as any);

      console.log("CURRENT LOCATION :", location);

      const isFakeGps =
        Platform.OS === "android" &&
        ((location as any)?.mocked === true ||
          (location as any)?.coords?.mocked === true);

      if (isFakeGps) {
        setFakeGpsDetected(true);
        alert(
          "Fake GPS terdeteksi. Matikan fake GPS terlebih dahulu agar bisa mulai absen masuk kunjungan.",
        );
        return false;
      }

      setFakeGpsDetected(false);
      return true;
    } catch (error) {
      console.log("CHECK FAKE GPS ERROR :", error);
      alert("Gagal mengecek lokasi. Coba refresh lokasi terlebih dahulu.");
      return false;
    } finally {
      setCheckingLocation(false);
    }
  };

  // ================= HANDLE START =================
  const handleStartTask = async (task: any) => {
    const allowed = await checkFakeGpsBeforeStart();

    if (!allowed) return;

    router.push(`/detail-kunjungan?id=${task.id}`);
  };

  // ================= UI =================
  return (
    <View style={{ flex: 1 }}>
      <Header />

      <ScrollView
        style={{
          marginLeft: width >= 1024 ? 260 : 0,
          backgroundColor: "#F4F4F4",
        }}
        contentContainerStyle={{
          paddingTop: width < 380 ? 18 : width < 768 ? 50 : 10,
          paddingBottom: 120,
          paddingHorizontal: width < 768 ? 12 : 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 1200,
            alignSelf: "center",
          }}
        >
          {/* ================= HEADER ================= */}
          <View style={styles.headerCard}>
            <Text style={styles.headerTitle}>📍 Destinasi / Route</Text>

            <Text style={styles.headerSubtitle}>
              Tugas kunjungan dari leader
            </Text>
          </View>

          {/* ================= LOADING ================= */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <Text style={styles.loadingText}>Memuat data kunjungan...</Text>
            </View>
          ) : taskList.length === 0 ? (
            <View style={styles.loadingContainer}>
              <Text style={styles.loadingText}>Tidak ada tugas kunjungan</Text>
            </View>
          ) : (
            taskList.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.taskCard,
                  item.isNew && styles.newTaskCard,
                  { padding: taskCardPadding, marginBottom: taskCardMarginBottom },
                ]}
              >
                {/* ================= TOP ================= */}
                <View style={[styles.topSection, { gap: taskCardGap }]}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.titleRow}>
                      <Text style={styles.clinicName}>{item.title}</Text>

                      {item.isNew && <View style={styles.redDot} />}
                    </View>

                    <Text style={[styles.visitId, { marginTop: visitIdMarginTop }]}>ID VISIT : #{item.id}</Text>

                    <Text style={[styles.infoText, { marginTop: infoTextMarginTop }]}>
                      📅 {item.date}
                    </Text>

                    <Text style={[styles.infoText, { marginTop: infoTextMarginTop }]}>
                      🕐 {item.time}
                    </Text>

                    <Text style={[styles.infoText, { marginTop: infoTextMarginTop }]}>
                      <Feather name="user" size={12} color="#6B7280" /> PIC: {item.meeting_with}
                    </Text>

                    <Text style={[styles.infoText, { marginTop: infoTextMarginTop }]}>
                      <Feather name="file-text" size={12} color="#6B7280" /> {item.description}
                    </Text>

                    <Text style={[styles.locationText, { marginTop: locationTextMarginTop }]}>
                      <Feather name="map-pin" size={12} color="#16A34A" /> {item.address}
                    </Text>
                  </View>

                  {/* STATUS */}
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor:
                          item.status === "On Progress" ? "#FEF3C7" : "#FFF4DA",
                        paddingHorizontal: statusBadgePaddingHorizontal,
                        paddingVertical: statusBadgePaddingVertical,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color:
                            item.status === "On Progress"
                              ? "#B45309"
                              : "#B8860B",
                        },
                      ]}
                    >
                      {item.status}
                    </Text>
                  </View>
                </View>

                <View style={[styles.divider, { marginVertical: dividerMarginVertical }]} />

                {/* ================= FAKE GPS WARNING ================= */}
                {fakeGpsDetected && (
                  <View style={styles.fakeGpsWarning}>
                    <Text style={styles.fakeGpsTitle}>
                      <Feather name="alert-triangle" size={14} color="#DC2626" /> Fake GPS Terdeteksi
                    </Text>

                    <Text style={styles.fakeGpsText}>
                      Matikan fake GPS terlebih dahulu untuk mulai absen masuk
                      kunjungan.
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  style={[
                    styles.startButton,
                    fakeGpsDetected && styles.startButtonDisabled,
                    { paddingVertical: startButtonPadding },
                  ]}
                  activeOpacity={0.8}
                  onPress={() => handleStartTask(item)}
                  disabled={checkingLocation}
                >
                  <Text style={[styles.startButtonText, { fontSize: startButtonFontSize }]}>
                    {checkingLocation
                      ? "Mengecek Lokasi..."
                      : "Lihat Tugas Kunjungan"}
                  </Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

// ================= STYLE =================
// ⭐ Warna badge status pakai gold BeautyWorld (bukan biru polos) biar
// senada sama tema logo & lebih hidup.
const styles = StyleSheet.create({
  headerCard: {
    backgroundColor: "#FFF",
    borderRadius: 28,
    padding: 24,
    marginBottom: 20,
  },

  headerTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#C9992E",
  },

  headerSubtitle: {
    marginTop: 5,
    fontSize: Platform.OS === "web" ? 14 : 14,
    color: "#666",
  },

  loadingContainer: {
    padding: 40,
    alignItems: "center",
  },

  loadingText: {
    color: "#666",
    fontSize: 14,
  },

  taskCard: {
    backgroundColor: "#FFF",
    borderRadius: 24,
    padding: 20,
    marginBottom: 18,
  },

  topSection: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 14,
    alignItems: "flex-start",
  },

  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },

  clinicName: {
    fontSize: Platform.OS === "web" ? 19 : 17,
    fontWeight: "bold",
    color: "#111",
  },

  visitId: {
    marginTop: 10,
    fontSize: 13,
    color: "#DC2626",
    fontWeight: "bold",
  },

  infoText: {
    marginTop: 8,
    fontSize: Platform.OS === "web" ? 13 : 13,
    color: "#666",
  },

  locationText: {
    marginTop: 5,
    fontSize: Platform.OS === "web" ? 13 : 13,
    color: "#B58A2A",
    fontWeight: "600",
  },

  statusBadge: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 24,
    alignSelf: "flex-start",
    justifyContent: "center",
    minWidth: 92,
  },

  statusText: {
    fontSize: Platform.OS === "web" ? 12 : 13,
    fontWeight: "bold",
    lineHeight: 18,
    textAlign: "center",
  },

  divider: {
    height: 1,
    backgroundColor: "#ECECEC",
    marginVertical: 18,
  },

  startButton: {
    backgroundColor: "#22C55E",
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: "center",
  },

  startButtonDisabled: {
    backgroundColor: "#9CA3AF",
  },

  startButtonText: {
    color: "#FFF",
    fontSize: Platform.OS === "web" ? 16 : 13,
    fontWeight: "bold",
  },

  newTaskCard: {
    borderWidth: 1.5,
    borderColor: "#FFB3B3",
  },

  redDot: {
    width: 10,
    height: 10,
    borderRadius: 20,
    backgroundColor: "#FF1A1A",
  },

  fakeGpsWarning: {
    backgroundColor: "#FEE2E2",
    borderWidth: 1,
    borderColor: "#DC2626",
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },

  fakeGpsTitle: {
    color: "#991B1B",
    fontSize: 14,
    fontWeight: "bold",
    marginBottom: 4,
  },

  fakeGpsText: {
    color: "#7F1D1D",
    fontSize: 12,
    lineHeight: 18,
  },
});
