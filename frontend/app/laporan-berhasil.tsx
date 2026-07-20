// ================= IMPORT =================
import Map from "@/components/Map";
import Header from "@/components/ui/Header";

import AsyncStorage from "@react-native-async-storage/async-storage";

import { router } from "expo-router";

import React from "react";

import {
  Alert,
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
export default function LaporanBerhasil() {
  const { width } = useWindowDimensions();

  // ================= STATE =================
  const [visitData, setVisitData] = React.useState<any>(null);
  const [jamCheckin, setJamCheckin] = React.useState("-");
  const [jamLaporan, setJamLaporan] = React.useState("-");
  const [durasiKerja, setDurasiKerja] = React.useState("-");
  const [lokasiAktif, setLokasiAktif] = React.useState("-");
  const [tanggalNow, setTanggalNow] = React.useState("-");
  const [checkinTimestamp, setCheckinTimestamp] = React.useState<number | null>(
    null,
  );
  const [visitId, setVisitId] = React.useState<string | null>(null);

  // ================= HITUNG DURASI =================
  const hitungDurasi = (checkinTime: string | number) => {
    if (!checkinTime) return "-";

    try {
      const start =
        typeof checkinTime === "string"
          ? new Date(checkinTime).getTime()
          : checkinTime;

      const end = new Date().getTime();
      const diffMs = end - start;

      if (diffMs < 1000) {
        return "0 Menit";
      }

      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);

      if (hours > 0) {
        return `${hours} Jam ${minutes} Menit`;
      } else if (minutes > 0) {
        return `${minutes} Menit ${seconds} Detik`;
      } else {
        return `${seconds} Detik`;
      }
    } catch (error) {
      console.log("Error hitung durasi:", error);
      return "-";
    }
  };

  // ================= LOAD DATA =================
  React.useEffect(() => {
    const loadData = async () => {
      try {
        const activeVisitStr = await AsyncStorage.getItem("activeVisit");

        let parsed = null;
        let checkinTime = null;

        if (activeVisitStr) {
          parsed = JSON.parse(activeVisitStr);
          console.log("📦 PARSED ACTIVE VISIT:", parsed);
          setVisitData(parsed);

          // ⭐ SIMPAN VISIT_ID
          const id = parsed?.visit_id || parsed?.id;
          if (id) {
            setVisitId(String(id));
            console.log("✅ VISIT ID SET:", id);
          }

          checkinTime =
            parsed?.checkin_at ||
            parsed?.checkin_time ||
            parsed?.checkinTime ||
            parsed?.created_at ||
            parsed?.checkinAt;

          if (checkinTime) {
            const timestamp = new Date(checkinTime).getTime();
            setCheckinTimestamp(timestamp);
          }

          setLokasiAktif(
            parsed?.clinic ||
              parsed?.location?.name ||
              parsed?.location_name ||
              parsed?.location ||
              "Lokasi tidak diketahui",
          );

          if (checkinTime) {
            const checkinDate = new Date(checkinTime);
            setJamCheckin(
              checkinDate.toLocaleTimeString("id-ID", {
                hour: "2-digit",
                minute: "2-digit",
              }) + " WIB",
            );
          } else {
            const savedCheckin = await AsyncStorage.getItem("checkinTimestamp");
            if (savedCheckin) {
              setCheckinTimestamp(parseInt(savedCheckin));
              const checkinDate = new Date(parseInt(savedCheckin));
              setJamCheckin(
                checkinDate.toLocaleTimeString("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                }) + " WIB",
              );
            }
          }
        }

        const now = new Date();
        setJamLaporan(
          now.toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
          }) + " WIB",
        );
        setTanggalNow(
          now.toLocaleDateString("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          }),
        );

        if (checkinTime) {
          const durasi = hitungDurasi(checkinTime);
          setDurasiKerja(durasi);
        } else {
          const savedCheckin = await AsyncStorage.getItem("checkinTimestamp");
          if (savedCheckin) {
            const durasi = hitungDurasi(parseInt(savedCheckin));
            setDurasiKerja(durasi);
          }
        }
      } catch (error) {
        console.log("❌ Error load data:", error);
      }
    };

    loadData();
  }, []);

  // ================= UPDATE DURASI REAL-TIME =================
  React.useEffect(() => {
    if (!checkinTimestamp) return;

    const interval = setInterval(() => {
      const durasi = hitungDurasi(checkinTimestamp);
      setDurasiKerja(durasi);
    }, 30000);

    return () => clearInterval(interval);
  }, [checkinTimestamp]);

  // ================= CHECKOUT =================
  const handleCheckout = async () => {
    try {
      let id = visitId;

      // 1. Coba dari visitId state
      if (!id) {
        // 2. Coba dari visitData
        id = visitData?.visit_id || visitData?.id;
      }

      // 3. Kalau gak ada, coba dari activeVisit langsung
      if (!id) {
        const activeVisitStr = await AsyncStorage.getItem("activeVisit");
        if (activeVisitStr) {
          const parsed = JSON.parse(activeVisitStr);
          id = parsed?.visit_id || parsed?.id;
        }
      }

      // 4. Kalau masih gak ada, coba dari lastCheckin
      if (!id) {
        const lastCheckinStr = await AsyncStorage.getItem("lastCheckin");
        if (lastCheckinStr) {
          const parsed = JSON.parse(lastCheckinStr);
          id = parsed?.visit_id;
        }
      }

      // Kalau tetep gak ada, kasih alert
      if (!id) {
        Alert.alert(
          "Error",
          "ID Kunjungan tidak ditemukan. Silakan kembali ke dashboard.",
        );
        return;
      }

      console.log("🚀 CHECKOUT - Visit ID:", id);

      router.push({
        pathname: "/checkout",
        params: {
          visit_id: String(id),
        },
      });
    } catch (error) {
      console.log("Checkout error:", error);
      Alert.alert("Error", "Gagal melanjutkan ke checkout");
    }
  };

  // ================= UI =================
  return (
    <View style={{ flex: 1 }}>
      <Header />

      <ScrollView
        style={{
          marginLeft: width >= 1024 ? 260 : 0,
          backgroundColor: "#F3F3F3",
        }}
        contentContainerStyle={{
          paddingTop: width < 380 ? 18 : width < 768 ? 50 : 40,
          paddingBottom: 60,
          paddingHorizontal: width < 768 ? 12 : 18,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 1380,
            alignSelf: "center",
          }}
        >
          {/* ================= HEADER ================= */}
          <View style={styles.headerCard}>
            <Text style={styles.headerTitle}>✅ Laporan Berhasil Dikirim</Text>

            <Text style={styles.headerSubtitle}>
              Aktivitas kunjungan berhasil tervalidasi sistem
            </Text>
          </View>

          {/* ================= STEP ================= */}
          <View style={styles.stepContainer}>
            <View style={styles.stepItem}>
              <View style={styles.stepDone}>
                <Text style={styles.stepDoneText}>✓</Text>
              </View>

              <View>
                <Text style={styles.stepTitle}>Check-In</Text>

                <Text style={styles.stepSubtitle}>Selesai</Text>
              </View>
            </View>

            <View style={styles.lineActive} />

            <View style={styles.stepItem}>
              <View style={styles.stepDone}>
                <Text style={styles.stepDoneText}>✓</Text>
              </View>

              <View>
                <Text style={styles.stepTitle}>Laporan</Text>

                <Text style={styles.stepSubtitle}>Terverifikasi</Text>
              </View>
            </View>

            <View style={styles.lineActive} />

            <View style={styles.stepItem}>
              <View style={styles.stepWaiting}>
                <Text style={styles.stepWaitingText}>3</Text>
              </View>

              <View>
                <Text style={styles.stepTitle}>Check-Out</Text>

                <Text style={styles.stepSubtitle}>Siap</Text>
              </View>
            </View>
          </View>

          {/* ================= MAIN ================= */}
          <View style={styles.mainCard}>
            <View style={styles.leftSection}>
              {/* SUCCESS */}
              <View style={styles.successCard}>
                <View style={styles.successIcon}>
                  <Text style={styles.successCheck}>✓</Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.successTitle}>Aktivitas Berhasil</Text>

                  <Text style={styles.successSubtitle}>
                    Semua laporan kunjungan telah tervalidasi sistem
                  </Text>

                  <View style={styles.successDivider} />

                  <View style={styles.infoRow}>
                    <View style={styles.infoBox}>
                      <Text style={styles.infoLabel}>
                        🕐 Durasi Kerja
                      </Text>

                      <Text style={styles.infoValue}>{durasiKerja}</Text>
                    </View>

                    <View style={styles.infoBox}>
                      <Text style={styles.infoLabel}>
                        <Feather name="map-pin" size={11} color="#6B7280" /> Lokasi Aktif
                      </Text>

                      <Text style={styles.infoValue}>{lokasiAktif}</Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* STATUS */}
              <View style={styles.statusCard}>
                <View style={styles.statusItem}>
                  <View style={styles.greenDot} />

                  <View>
                    <Text style={styles.statusTitle}>Status Route</Text>

                    <Text style={styles.statusDesc}>
                      Semua titik kunjungan selesai
                    </Text>
                  </View>
                </View>

                <View style={styles.statusItem}>
                  <View style={styles.greenDot} />

                  <View>
                    <Text style={styles.statusTitle}>Dokumentasi</Text>

                    <Text style={styles.statusDesc}>
                      Foto dan video berhasil dikirim
                    </Text>
                  </View>
                </View>

                <View style={styles.statusItem}>
                  <View style={styles.greenDot} />

                  <View>
                    <Text style={styles.statusTitle}>Validasi Lokasi</Text>

                    <Text style={styles.statusDesc}>
                      GPS sesuai area customer
                    </Text>
                  </View>
                </View>
              </View>

              {/* BUTTON */}
              <Text style={styles.checkoutInfo}>
                👉 Silakan lanjutkan proses checkout
              </Text>

              <TouchableOpacity
                style={styles.checkoutButton}
                onPress={handleCheckout}
              >
                <Text style={styles.checkoutButtonText}>Absen Checkout</Text>
              </TouchableOpacity>

              <Text style={styles.checkoutNote}>
                Anda akan diminta selfie sebelum checkout
              </Text>
            </View>

            <View style={styles.rightSection}>
              <Text style={styles.timeNow}>{jamLaporan}</Text>

              <Text style={styles.dateNow}>{tanggalNow}</Text>

              <Text style={styles.locationNow}>
                <Feather name="map-pin" size={12} color="#16A34A" /> {lokasiAktif}
              </Text>

              <View style={styles.mapWrapper}>
                <Map
                  lat={
                    visitData?.location?.latitude || visitData?.latitude || -6.2
                  }
                  lng={
                    visitData?.location?.longitude ||
                    visitData?.longitude ||
                    106.8
                  }
                />
              </View>

              <View style={styles.timelineCard}>
                <View style={styles.timelineItem}>
                  <View style={styles.timelineLeft}>
                    <View style={styles.timelineDone}>
                      <Text style={styles.timelineDoneText}>✓</Text>
                    </View>

                    <View style={styles.timelineLine} />
                  </View>

                  <View style={styles.timelineContent}>
                    <Text style={styles.timelineTitle}>Check-In</Text>

                    <Text style={styles.timelineTime}>{jamCheckin}</Text>
                  </View>
                </View>

                <View style={styles.timelineItem}>
                  <View style={styles.timelineLeft}>
                    <View style={styles.timelineDot} />

                    <View style={styles.timelineLine} />
                  </View>

                  <View style={styles.timelineContent}>
                    <Text style={styles.timelineTitle}>Laporan Selesai</Text>

                    <Text style={styles.timelineTime}>{jamLaporan}</Text>
                  </View>
                </View>

                <View style={styles.timelineItem}>
                  <View style={styles.timelineLeft}>
                    <View style={styles.timelineWaiting}>
                      <Text style={styles.timelineWaitingText}>3</Text>
                    </View>
                  </View>

                  <View style={styles.timelineContent}>
                    <Text
                      style={[styles.timelineTitle, { fontWeight: "bold" }]}
                    >
                      Check-Out
                    </Text>

                    <Text style={styles.timelineTime}>-</Text>
                  </View>
                </View>
              </View>

              {/* ⭐ TAMPILKAN VISIT ID UNTUK DEBUG */}
              {visitId && (
                <Text
                  style={{
                    textAlign: "center",
                    fontSize: 11,
                    color: "#999",
                    marginTop: 12,
                  }}
                >
                  Visit ID: #{visitId}
                </Text>
              )}
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

// ================= STYLE =================
const styles = StyleSheet.create({
  // ... (styles sama seperti kode asli)
  headerCard: {
    backgroundColor: "#FFF",
    borderRadius: 20,
    padding: 18,
    marginBottom: 18,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#22C55E",
  },
  headerSubtitle: {
    marginTop: 4,
    color: "#666",
    fontSize: 13,
  },
  stepContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 18,
  },
  stepItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stepDone: {
    width: 42,
    height: 42,
    borderRadius: 30,
    backgroundColor: "#22C55E",
    justifyContent: "center",
    alignItems: "center",
  },
  stepDoneText: {
    color: "#FFF",
    fontSize: 20,
    fontWeight: "bold",
  },
  stepWaiting: {
    width: 42,
    height: 42,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: "#D4A017",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFF",
  },
  stepWaitingText: {
    color: "#D4A017",
    fontSize: 18,
    fontWeight: "bold",
  },
  stepTitle: {
    fontSize: 13,
    fontWeight: "bold",
  },
  stepSubtitle: {
    marginTop: 1,
    color: "#777",
    fontSize: 11,
  },
  lineActive: {
    flex: 1,
    height: 2,
    backgroundColor: "#22C55E",
    marginHorizontal: 12,
  },
  mainCard: {
    backgroundColor: "#FFF",
    borderRadius: 24,
    padding: 18,
    flexDirection: Platform.OS === "web" ? "row" : "column",
    gap: 18,
  },
  leftSection: {
    flex: 1,
  },
  rightSection: {
    width: Platform.OS === "web" ? 400 : "100%",
  },
  successCard: {
    backgroundColor: "#F3FFF6",
    borderWidth: 1,
    borderColor: "#22C55E",
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    gap: 14,
  },
  successIcon: {
    width: 72,
    height: 72,
    borderRadius: 50,
    backgroundColor: "#22C55E",
    justifyContent: "center",
    alignItems: "center",
  },
  successCheck: {
    color: "#FFF",
    fontSize: 38,
    fontWeight: "bold",
  },
  successTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#14532D",
  },
  successSubtitle: {
    fontSize: 12,
    color: "#355E3B",
    marginTop: 4,
    lineHeight: 18,
  },
  successDivider: {
    height: 1,
    backgroundColor: "#DCECDC",
    marginVertical: 14,
  },
  infoRow: {
    flexDirection: "row",
    gap: 16,
  },
  infoBox: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    color: "#666",
  },
  infoValue: {
    marginTop: 4,
    fontSize: 15,
    fontWeight: "bold",
    color: "#111",
  },
  statusCard: {
    backgroundColor: "#FAFAFA",
    borderRadius: 20,
    padding: 16,
    marginTop: 16,
    gap: 16,
  },
  statusItem: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
  },
  greenDot: {
    width: 12,
    height: 12,
    borderRadius: 20,
    backgroundColor: "#22C55E",
    marginTop: 4,
  },
  statusTitle: {
    fontSize: 13,
    fontWeight: "bold",
    color: "#111",
  },
  statusDesc: {
    marginTop: 2,
    fontSize: 11,
    color: "#666",
  },
  checkoutInfo: {
    marginTop: 18,
    fontSize: 14,
    color: "#C98A11",
    fontWeight: "600",
  },
  checkoutButton: {
    backgroundColor: "#B91C1C",
    marginTop: 14,
    paddingVertical: 15,
    borderRadius: 16,
    alignItems: "center",
    shadowColor: "#B91C1C",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  checkoutButtonText: {
    color: "#FFF",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  checkoutNote: {
    marginTop: 10,
    textAlign: "center",
    color: "#777",
    fontSize: 11,
  },
  timeNow: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#111",
  },
  dateNow: {
    fontSize: 12,
    color: "#444",
    marginTop: 4,
  },
  locationNow: {
    fontSize: 12,
    color: "#222",
    marginTop: 4,
  },
  mapWrapper: {
    marginTop: 12,
    borderRadius: 18,
    overflow: "hidden",
    height: 190,
  },
  timelineCard: {
    backgroundColor: "#FFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#ECECEC",
    padding: 16,
    marginTop: 16,
  },
  timelineItem: {
    flexDirection: "row",
  },
  timelineLeft: {
    alignItems: "center",
    marginRight: 14,
  },
  timelineDone: {
    width: 26,
    height: 26,
    borderRadius: 20,
    backgroundColor: "#22C55E",
    justifyContent: "center",
    alignItems: "center",
  },
  timelineDoneText: {
    color: "#FFF",
    fontWeight: "bold",
    fontSize: 12,
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 20,
    backgroundColor: "#BBB",
    marginTop: 8,
  },
  timelineWaiting: {
    width: 26,
    height: 26,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "#D4A017",
    justifyContent: "center",
    alignItems: "center",
  },
  timelineWaitingText: {
    color: "#D4A017",
    fontWeight: "bold",
    fontSize: 11,
  },
  timelineLine: {
    width: 2,
    height: 32,
    backgroundColor: "#DDD",
    marginVertical: 3,
  },
  timelineContent: {
    flex: 1,
    paddingBottom: 18,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  timelineTitle: {
    fontSize: 13,
    color: "#222",
  },
  timelineTime: {
    fontSize: 13,
    fontWeight: "bold",
    color: "#444",
  },
});
