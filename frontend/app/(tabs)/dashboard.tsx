// ================= IMPORT =================
import Map from "@/components/Map";
import Header from "@/components/ui/Header";

import AsyncStorage from "@react-native-async-storage/async-storage";

import * as Location from "expo-location";

import { Env } from "@/config/env";
import { useRouter } from "expo-router";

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
export default function Dashboard() {
  const { width } = useWindowDimensions();

  const router = useRouter();

  // ================= RESPONSIVE =================
  const isMobile = width < 768;
  const isSmallMobile = width < 380;
  const mapHeight = isSmallMobile ? 300 : isMobile ? 340 : 380;

  const cardPadding = isMobile ? 18 : 24;
  const profileCardPadding = isMobile ? 18 : 24;
  const profileCardMarginBottom = isMobile ? 14 : 18;
  const welcomeFontSize = 18;
  const nameFontSize = isSmallMobile ? 26 : isMobile ? 28 : 30;
  const nameLineHeight = isSmallMobile ? 32 : isMobile ? 34 : 36;
  const profileInfoFontSize = isMobile ? 14 : 16;
  const profileInfoMarginTop = isMobile ? 8 : 12;
  const timeFontSize = isSmallMobile ? 30 : isMobile ? 34 : 36;
  const sectionTitleFontSize = isSmallMobile ? 20 : 22;
  const locationFontSize = isSmallMobile ? 15 : 17;
  const infoFontSize = isSmallMobile ? 14 : 16;
  const scrollPadding = isMobile ? 16 : 20;

  // ================= USER STATE =================
  const [user, setUser] = useState<any>(null);

  // ================= TIME STATE =================
  const [time, setTime] = useState("");

  const [date, setDate] = useState("");

  // ================= LOCATION STATE =================
  const [alamat, setAlamat] = useState("Mengambil lokasi...");

  const [coords, setCoords] = useState({
    lat: -6.2,
    lng: 106.8,
  });

  // ================= REFRESH STATE =================
  const [refreshingLocation, setRefreshingLocation] = useState(false);
  const [mapRefreshTrigger, setMapRefreshTrigger] = useState(0);

  // ================= CHECK LOGIN =================
  useEffect(() => {
    const checkLogin = async () => {
      const token = await AsyncStorage.getItem("token");

      if (!token) {
        router.replace("/login");
      }
    };

    checkLogin();
  }, []);

  // ================= GET USER =================
  useEffect(() => {
    const getUser = async () => {
      const userData = await AsyncStorage.getItem("user");

      if (userData) {
        setUser(JSON.parse(userData));
      }
    };

    getUser();
  }, []);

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

  // ================= GET LOCATION =================
  const getLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();

      if (status !== "granted") {
        setAlamat("Izin lokasi ditolak");
        return;
      }

      // ⭐ FIX BUG: expo-location versi WEB defaultnya `maximumAge: Infinity`
      // (lihat ExpoLocation.web.ts) — artinya browser BOLEH balikin lokasi
      // cache LAMA BANGET (gak ada batas umur), makanya walau tombol
      // "Refresh Lokasi" ditekan berkali-kali, hasilnya tetap lokasi lama
      // (misal masih "lokasi kosan" walau HP/laptop udah pindah tempat).
      // Fix: kirim `maximumAge: 0` sendiri di options biar override default
      // itu, browser dipaksa ambil posisi GPS/WiFi yang BARU tiap refresh.
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
        maximumAge: 0,
      } as any);

      const lat = location.coords.latitude;
      const lng = location.coords.longitude;

      setCoords({
        lat,
        lng,
      });

      console.log("GPS BARU");
      console.log(lat);
      console.log(lng);

      const response = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&language=id&key=${Env.GOOGLE_MAPS_API_KEY}`,
      );

      const data = await response.json();

      console.log("GOOGLE MAPS STATUS :", data.status);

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
      console.log(error);

      setAlamat("Gagal mengambil lokasi");
    }
  };

  // ================= LOAD LOCATION =================
  useEffect(() => {
    getLocation();
  }, []);

  // ================= REFRESH GPS =================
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

  // ================= USER ROLE =================
  const role = user?.position_name || "-";

  // ================= AVATAR INITIALS =================
  const initials = (user?.full_name || "U")
    .trim()
    .split(/\s+/)
    .map((w: string) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  // ================= UI =================
  // ⭐ ROMBAK TOTAL (per request): layout lama (2 card polos numpuk ke bawah,
  // icon lokasi dobel, spacing longgar) diganti jadi 1 hero card modern
  // (avatar + chip info) + 1 status card yang lebih padat (time+date+alamat
  // jadi 1 baris info, lat/lng jadi 2 chip sejajar, tombol refresh jadi
  // floating circle icon). Icon lokasi yang dobel di bawah alamat sudah
  // dihapus, cuma nyisa 1 di title section.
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
          paddingBottom: isMobile ? 60 : 100,
          paddingHorizontal: scrollPadding,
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
          {/* ================= HERO / PROFILE CARD ================= */}
          <View
            style={[
              styles.heroCard,
              { padding: profileCardPadding, marginBottom: isMobile ? 12 : 16 },
            ]}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.avatarCircle}>
                <Text
                  style={[
                    styles.avatarText,
                    { fontSize: isSmallMobile ? 20 : 24 },
                  ]}
                >
                  {initials}
                </Text>
              </View>

              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={[styles.welcome, { fontSize: welcomeFontSize }]}>
                  👋 Selamat Datang!
                </Text>
                <Text
                  numberOfLines={2}
                  style={[
                    styles.name,
                    { fontSize: nameFontSize, lineHeight: nameLineHeight },
                  ]}
                >
                  {user?.full_name || "Loading..."}
                </Text>
              </View>
            </View>

            <View style={[styles.chipRow, { marginTop: profileInfoMarginTop }]}>
              <View style={styles.chip}>
                <Feather name="hash" size={13} color="#C9992E" />
                <Text
                  style={[
                    styles.chipText,
                    { fontSize: profileInfoFontSize - 2 },
                  ]}
                >
                  {user?.nik || "-"}
                </Text>
              </View>
              <View style={styles.chip}>
                <Feather name="briefcase" size={13} color="#C9992E" />
                <Text
                  style={[
                    styles.chipText,
                    { fontSize: profileInfoFontSize - 2 },
                  ]}
                >
                  {role}
                </Text>
              </View>
            </View>
          </View>

          {/* ================= LOCATION / STATUS CARD ================= */}
          <View style={[styles.locationCard, { padding: cardPadding }]}>
            <View style={styles.sectionTitleRow}>
              <Text
                style={[
                  styles.sectionTitle,
                  { fontSize: sectionTitleFontSize },
                ]}
              >
                📍 Lokasi Saya
              </Text>
              <View style={styles.liveBadge}>
                <View style={styles.liveDot} />
                <Text style={styles.liveBadgeText}>LIVE</Text>
              </View>
            </View>

            {/* ================= TIME ROW ================= */}
            <View style={styles.timeRow}>
              <Text style={{ fontSize: isSmallMobile ? 22 : 26 }}>🕐</Text>
              <Text style={[styles.time, { fontSize: timeFontSize }]}>
                {time}
              </Text>
            </View>
            <Text style={[styles.date, { fontSize: infoFontSize }]}>
              {date}
            </Text>

            {/* ================= ALAMAT (HIJAU + ICON, PER REQUEST) ================= */}
            <View style={styles.addressBox}>
              <View style={styles.addressIconBadge}>
                <Feather name="map-pin" size={13} color="#FFF" />
              </View>
              <Text
                style={[
                  styles.location,
                  {
                    fontSize: locationFontSize,
                    lineHeight: locationFontSize * 1.5,
                  },
                ]}
              >
                {alamat}
              </Text>
            </View>

            {/* ================= LAT / LNG CHIP (2 KOLOM, LEBIH RINGKAS) ================= */}
            <View style={styles.coordRow}>
              <View style={styles.coordChip}>
                <Text style={styles.coordLabel}>LAT</Text>
                <Text
                  style={[
                    styles.coordValue,
                    { fontSize: isSmallMobile ? 12 : 14 },
                  ]}
                >
                  {coords.lat.toFixed(6)}
                </Text>
              </View>
              <View style={styles.coordChip}>
                <Text style={styles.coordLabel}>LNG</Text>
                <Text
                  style={[
                    styles.coordValue,
                    { fontSize: isSmallMobile ? 12 : 14 },
                  ]}
                >
                  {coords.lng.toFixed(6)}
                </Text>
              </View>
            </View>

            {/* ================= MAP ================= */}
            <View style={styles.mapContainer}>
              {/* ================= GPS REFRESH ================= */}
              <TouchableOpacity
                style={styles.gpsButton}
                activeOpacity={0.8}
                onPress={handleRefreshLocation}
              >
                {refreshingLocation ? (
                  <ActivityIndicator size="small" color="#C9992E" />
                ) : (
                  <>
                    <Text style={styles.gpsText}>Refresh Lokasi</Text>
                    <Text style={styles.gpsIcon}>◎</Text>
                  </>
                )}
              </TouchableOpacity>

              {/* ================= MAP WRAPPER ================= */}
              <View style={[styles.mapWrapper, { height: mapHeight }]}>
                <Map
                  lat={coords.lat}
                  lng={coords.lng}
                  refreshTrigger={mapRefreshTrigger}
                />
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

// ================= STYLE =================
// ⭐ Rombak modern: hero card dengan avatar + chip info, status card lebih
// padat (1 baris waktu, 1 baris alamat cuma 1 icon, lat/lng jadi chip 2
// kolom), tombol GPS jadi floating icon bulat. Warna tetap gold BeautyWorld
// (#C9992E / #B8860B / #B58A2A) biar nyambung sama logo tapi kontrasnya
// dipertegas (dark navy #111827 buat teks utama) biar lebih "hidup".
const styles = StyleSheet.create({
  // ================= HERO CARD =================
  heroCard: {
    backgroundColor: "#FFF",
    borderRadius: 26,
    shadowColor: "#C9992E",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 3,
  },

  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: "#C9992E",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#C9992E",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },

  avatarText: {
    color: "#FFF",
    fontWeight: "800",
  },

  welcome: {
    color: "#B8860B",
    fontSize: 18,
    fontWeight: "700",
  },

  name: {
    fontSize: 30,
    fontWeight: "800",
    color: "#111827",
    marginTop: 2,
    lineHeight: 36,
  },

  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFF4DA",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
  },

  chipText: {
    color: "#8A6412",
    fontWeight: "700",
  },

  // ================= LOCATION CARD =================
  locationCard: {
    backgroundColor: "#FFF",
    borderRadius: 26,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },

  sectionTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#111827",
    flex: 1,
  },

  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },

  sectionIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: "#C9992E",
    justifyContent: "center",
    alignItems: "center",
  },

  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },

  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#16A34A",
  },

  liveBadgeText: {
    color: "#15803D",
    fontSize: 11,
    fontWeight: "800",
  },

  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 14,
  },

  time: {
    fontSize: 36,
    fontWeight: "800",
    color: "#111827",
  },

  date: {
    textAlign: "center",
    marginTop: 4,
    color: "#B58A2A",
    fontWeight: "700",
    fontSize: 15,
  },

  addressBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 18,
    backgroundColor: "#F0FDF4",
    borderRadius: 16,
    padding: 14,
  },

  addressIconBadge: {
    width: 22,
    height: 22,
    borderRadius: 8,
    backgroundColor: "#16A34A",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 2,
  },

  location: {
    flex: 1,
    color: "#15803D",
    fontSize: 17,
    fontWeight: "700",
    lineHeight: 26,
  },

  coordRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },

  coordChip: {
    flex: 1,
    backgroundColor: "#F3F4F6",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },

  coordLabel: {
    color: "#9CA3AF",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
  },

  coordValue: {
    color: "#374151",
    fontWeight: "700",
    marginTop: 2,
  },

  mapContainer: {
    marginTop: 18,
    position: "relative",
  },

  mapWrapper: {
    height: 380,
    borderRadius: 22,
    overflow: "hidden",
  },

  gpsButton: {
    position: "absolute",
    top: 60,
    left: 14,
    zIndex: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFF",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 6,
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
});
