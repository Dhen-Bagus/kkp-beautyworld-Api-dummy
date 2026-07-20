// ================= IMPORT =================
import Map from "@/components/Map";
import Header from "@/components/ui/Header";
import { Env } from "@/config/env";

import AsyncStorage from "@react-native-async-storage/async-storage";

import * as Location from "expo-location";

import { router } from "expo-router";

import React, { useEffect, useState } from "react";

import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

import { Feather } from "@expo/vector-icons";

// ================= COMPONENT =================
export default function MulaiKunjungan() {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  // ================= STATE =================
  const [activeVisit, setActiveVisit] = useState<any>(null);
  const [time, setTime] = useState("");
  const [date, setDate] = useState("");
  const [alamat, setAlamat] = useState("Mengambil lokasi...");
  const [coords, setCoords] = useState({ lat: -6.2, lng: 106.8 });
  const [refreshingLocation, setRefreshingLocation] = useState(false);
  const [mapRefreshTrigger, setMapRefreshTrigger] = useState(0);

  // ================= LOAD ACTIVE VISIT =================
  useEffect(() => {
    loadVisit();
  }, []);

  const loadVisit = async () => {
    try {
      const data = await AsyncStorage.getItem("activeVisit");
      if (data) {
        const parsed = JSON.parse(data);
        console.log("ACTIVE VISIT :", parsed);
        setActiveVisit(parsed);
      }
    } catch (error) {
      console.log(error);
    }
  };

  // ================= REALTIME CLOCK =================
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTime(
        now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }) + " WIB",
      );
      setDate(
        now.toLocaleDateString("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // ================= LOAD LOCATION =================
  useEffect(() => {
    getLocation();
  }, []);

  const getLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setAlamat("Izin lokasi ditolak");
        return;
      }

      // ⭐ FIX BUG: lihat catatan sama di dashboard.tsx — expo-location versi
      // WEB defaultnya `maximumAge: Infinity`, jadi "Refresh Lokasi" bisa
      // balikin lokasi cache lama. Override pakai maximumAge: 0.
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
        maximumAge: 0,
      } as any);

      const lat = location.coords.latitude;
      const lng = location.coords.longitude;
      setCoords({ lat, lng });

      const response = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&language=id&key=${Env.GOOGLE_MAPS_API_KEY}`,
      );

      const data = await response.json();

      if (data.status !== "OK") {
        setAlamat(`Google Maps Error : ${data.status}`);
        return;
      }

      if (data.results?.length > 0) {
        const components = data.results[0].address_components;
        const getComponent = (type: string) =>
          components.find((item: any) => item.types.includes(type))
            ?.long_name || "";

        const streetNumber = getComponent("street_number");
        const route = getComponent("route");
        const village = getComponent("administrative_area_level_4");
        const district = getComponent("administrative_area_level_3");
        const city = getComponent("administrative_area_level_2");
        const province = getComponent("administrative_area_level_1");

        const fullAddress = [
          route && streetNumber ? `${route} No.${streetNumber}` : route,
          village ? `Kelurahan ${village}` : "",
          district,
          city,
          province,
        ]
          .filter(Boolean)
          .join(", ");

        setAlamat(fullAddress);
      } else {
        setAlamat("Alamat tidak ditemukan");
      }
    } catch (error) {
      console.log("GET LOCATION ERROR :", error);
      setAlamat("Gagal mengambil lokasi");
    }
  };

  const handleRefreshLocation = async () => {
    try {
      setRefreshingLocation(true);
      await getLocation();
      setMapRefreshTrigger((prev) => prev + 1);
    } catch (error) {
      console.log(error);
    } finally {
      setRefreshingLocation(false);
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "pending":
        return "Tugas Baru";
      case "in_progress":
        return "On Progress";
      case "completed":
        return "Selesai";
      default:
        return status;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "#15803D";
      case "in_progress":
        return "#B45309";
      default:
        return "#1D4ED8";
    }
  };

  const handleAbsenMasuk = () => {
    router.push("/absenmasuk-kunjungan");
  };

  // ================= UI =================
  return (
    <View style={{ flex: 1 }}>
      <Header />

      <ScrollView
        style={{
          marginLeft: width >= 1024 ? 260 : 0,
          backgroundColor: "#F3F4F6",
        }}
        contentContainerStyle={{
          paddingTop: width < 380 ? 18 : width < 768 ? 50 : 10,
          paddingBottom: 120,
          paddingHorizontal: width >= 768 ? 20 : 12,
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
          {/* ================= CARD KUNJUNGAN ================= */}
          <View style={styles.visitCard}>
            <View style={styles.visitHeader}>
              <Text style={styles.visitIcon}>📍</Text>
              <Text style={styles.visitTitle}>Mulai Kunjungan</Text>
            </View>

            <View style={styles.visitInfo}>
              <Text style={styles.clinicName}>
                {activeVisit?.clinic || activeVisit?.title || "-"}
              </Text>

              {/* ALAMAT LENGKAP DARI GOOGLE MAPS */}
              <Text style={styles.addressText}>
                <Feather name="map-pin" size={13} color="#16A34A" />{" "}
                {activeVisit?.address || "-"}
              </Text>

              <View style={styles.badgeRow}>
                {/* ⭐ FIX: sebelumnya pakai emoji 🆔 yang di Android dirender
                    kayak kotak ungu solid dengan tulisan "ID" putih kecil
                    (susah kebaca). Sekarang diganti badge teks biasa warna
                    hitam/gelap yang jelas kebaca di background apa pun. */}
                <View style={styles.idBadge}>
                  <Text style={styles.idBadgeText}>
                    ID #{activeVisit?.visit_id || "-"}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    {
                      backgroundColor:
                        activeVisit?.status === "pending"
                          ? "#DBEAFE"
                          : activeVisit?.status === "in_progress"
                            ? "#FEF3C7"
                            : "#DCFCE7",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color: getStatusColor(activeVisit?.status),
                      },
                    ]}
                  >
                    {getStatusText(activeVisit?.status)}
                  </Text>
                </View>
              </View>

              {/* INFO TAMBAHAN: PIC, JAM, TANGGAL SEJAJAR 1 BARIS */}
              {/* ⭐ FIX: sebelumnya minWidth:100 + label "⏰ Jam Kunjungan"
                  yang kepanjangan bikin item ke-3 (Tanggal) kedorong ke
                  baris baru di layar sempit. Sekarang di HP: label
                  dipendekin jadi "Jam", padding/font dikecilin, minWidth
                  dihapus (flex:1 doang) biar 3 kolom selalu muat sejajar. */}
              <View style={[styles.infoGrid, isMobile && { gap: 8 }]}>
                <View style={[styles.infoItem, isMobile && styles.infoItemMobile]}>
                  <Text style={[styles.infoLabel, isMobile && styles.infoLabelMobile]} numberOfLines={1}>
                    <Feather name="user" size={11} color="#6B7280" /> PIC
                  </Text>
                  <Text style={[styles.infoValue, isMobile && styles.infoValueMobile]} numberOfLines={1}>
                    {activeVisit?.meeting_with || "-"}
                  </Text>
                </View>
                <View style={[styles.infoItem, isMobile && styles.infoItemMobile]}>
                  <Text style={[styles.infoLabel, isMobile && styles.infoLabelMobile]} numberOfLines={1}>
                    🕐 {isMobile ? "Jam" : "Jam Kunjungan"}
                  </Text>
                  <Text style={[styles.infoValue, isMobile && styles.infoValueMobile]} numberOfLines={1}>
                    {activeVisit?.visit_time || "-"}
                  </Text>
                </View>
                <View style={[styles.infoItem, isMobile && styles.infoItemMobile]}>
                  <Text style={[styles.infoLabel, isMobile && styles.infoLabelMobile]} numberOfLines={1}>
                    📅 Tanggal
                  </Text>
                  <Text style={[styles.infoValue, isMobile && styles.infoValueMobile]} numberOfLines={1}>
                    {activeVisit?.visit_date || "-"}
                  </Text>
                </View>
              </View>

              {/* DESKRIPSI TUGAS */}
              {activeVisit?.description && activeVisit.description !== "-" && (
                <View style={styles.descriptionBox}>
                  <Text style={styles.descriptionLabel}>
                    <Feather name="file-text" size={13} color="#B45309" /> Deskripsi Tugas
                  </Text>
                  <Text style={styles.descriptionText}>
                    {activeVisit.description}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* ================= LOKASI SAYA ================= */}
          <View style={styles.locationCard}>
            {/* ⭐ Badge icon gold kayak di Dashboard (Mas Bagus suka gaya ini) */}
            <View style={styles.sectionTitleRow}>
              <View style={styles.sectionIconBadge}>
                <Feather name="map-pin" size={15} color="#FFF" />
              </View>
              <Text style={styles.sectionTitle}>Lokasi Saya</Text>
            </View>

            <Text style={styles.time}>{time}</Text>
            <Text style={styles.date}>{date}</Text>

            <Text style={styles.locationText}>
              <Feather name="map-pin" size={14} color="#16A34A" /> {alamat}
            </Text>

            <View style={styles.coordRow}>
              <Text style={styles.coordText}>
                Latitude : {coords.lat.toFixed(6)}
              </Text>
              <Text style={styles.coordText}>
                Longitude : {coords.lng.toFixed(6)}
              </Text>
            </View>

            {/* MAP */}
            <View style={styles.mapContainer}>
              <TouchableOpacity
                style={styles.gpsButton}
                activeOpacity={0.8}
                onPress={handleRefreshLocation}
              >
                {refreshingLocation ? (
                  <ActivityIndicator size="small" color="#111" />
                ) : (
                  <>
                    <Text style={styles.gpsText}>Refresh Lokasi</Text>
                    <Text style={styles.gpsIcon}>◎</Text>
                  </>
                )}
              </TouchableOpacity>

              <View style={styles.mapWrapper}>
                <Map
                  lat={coords.lat}
                  lng={coords.lng}
                  refreshTrigger={mapRefreshTrigger}
                />
              </View>
            </View>

            {/* ================= TOMBOL ================= */}
            <TouchableOpacity
              style={styles.startButton}
              onPress={handleAbsenMasuk}
            >
              <Text style={styles.startButtonText}>
                Mulai Absen Masuk
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

// ================= STYLES =================
const styles = StyleSheet.create({
  visitCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 20,
    marginBottom: 20,
  },
  visitHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
  },
  visitIcon: {
    fontSize: 24,
  },
  visitTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#C9992E",
  },
  visitInfo: {
    gap: 12,
  },
  clinicName: {
    fontSize: 20,
    fontWeight: "800",
    color: "#111827",
  },
  addressText: {
    fontSize: 14,
    color: "#16A34A",
    fontWeight: "600",
    lineHeight: 20,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  visitId: {
    fontSize: 14,
    fontWeight: "600",
    color: "#DC2626",
  },
  idBadge: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  idBadgeText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#111827",
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "700",
  },
  infoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 8,
  },
  infoItem: {
    flex: 1,
    minWidth: 100,
    backgroundColor: "#F9FAFB",
    padding: 12,
    borderRadius: 16,
  },
  infoItemMobile: {
    minWidth: 0,
    padding: 8,
    borderRadius: 12,
  },
  infoLabelMobile: {
    fontSize: 10,
  },
  infoValueMobile: {
    fontSize: 12,
  },
  infoLabel: {
    fontSize: 11,
    color: "#6B7280",
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  descriptionBox: {
    marginTop: 8,
    backgroundColor: "#FEF3C7",
    padding: 12,
    borderRadius: 16,
  },
  descriptionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#B45309",
    marginBottom: 6,
  },
  descriptionText: {
    fontSize: 13,
    color: "#78350F",
    lineHeight: 20,
  },
  locationCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  sectionIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: "#C9992E",
    justifyContent: "center",
    alignItems: "center",
  },
  time: {
    fontSize: 28,
    fontWeight: "bold",
    textAlign: "center",
    marginTop: 8,
    color: "#111",
  },
  date: {
    textAlign: "center",
    marginTop: 6,
    color: "#F4C430",
    fontWeight: "bold",
    fontSize: 16,
  },
  locationText: {
    textAlign: "center",
    marginTop: 16,
    color: "#16A34A",
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 22,
  },
  coordRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    marginTop: 12,
    flexWrap: "wrap",
  },
  coordText: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "500",
  },
  mapContainer: {
    marginTop: 20,
    position: "relative",
  },
  mapWrapper: {
    height: 280,
    borderRadius: 22,
    overflow: "hidden",
  },
  gpsButton: {
    position: "absolute",
    top: 60,
    left: 14,
    zIndex: 999,
    backgroundColor: "#FFF",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 6,
  },
  gpsText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#222",
  },
  gpsIcon: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#ff0000",
  },
  startButton: {
    backgroundColor: "#0F766E",
    marginTop: 24,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: "center",
    shadowColor: "#0F766E",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  startButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
});
