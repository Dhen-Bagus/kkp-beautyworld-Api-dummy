// ================= IMPORT =================
import Header from "@/components/ui/Header";
import { Env } from "@/config/env";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImageManipulator from "expo-image-manipulator";
import * as Location from "expo-location";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  checkGeofence,
  formatDistance,
  formatGeofenceMessage,
  GeofenceResult,
} from "@/utils/geofence";

import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

import { Feather } from "@expo/vector-icons";

import { CameraType, CameraView, useCameraPermissions } from "expo-camera";

// ================= TYPES =================
type CheckoutResponse = {
  status: string;
  status_code: number;
  message: string;
  data: {
    visit_id: number;
    checkout_at: string;
    location: {
      latitude: number;
      longitude: number;
    };
    distance_from_target: number;
    photo_url: string;
  };
};

// ================= COMPONENT =================
export default function Checkout() {
  const { width } = useWindowDimensions();
  const router = useRouter();
  const params = useLocalSearchParams();
  const visitId = params.visit_id;

  const step =
    typeof params.step === "string" ? params.step : "foto-selfie-checkout";

  // ================= CAMERA =================
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<any>(null);
  const [facing] = useState<CameraType>("front");

  // ================= STATE =================
  const [photo, setPhoto] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [checkoutTime, setCheckoutTime] = useState("");
  const [checkoutDate, setCheckoutDate] = useState("");
  const [checkoutLocation, setCheckoutLocation] = useState(
    "Mengambil lokasi...",
  );
  const [coords, setCoords] = useState({ lat: -6.2, lng: 106.8 });
  const [refreshingLocation, setRefreshingLocation] = useState(false);

  // ================= GEOFENCE (VALIDASI RADIUS CHECKOUT) =================
  // Lokasi customer/klinik yang udah di-lock waktu tugas kunjungan dibuat
  // (diambil dari AsyncStorage "activeVisit", diisi oleh detail-kunjungan.tsx)
  const [targetLocation, setTargetLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  // Akurasi GPS device saat ambil lokasi (meter), dari expo-location
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);

  // ================= LOAD DATA =================
  useEffect(() => {
    if (!permission?.granted) {
      requestPermission();
    }
    updateRealtime();
    getLocation();
    loadTargetLocation();
  }, []);

  // ================= LOAD LOKASI TARGET (BUAT GEOFENCE) =================
  const loadTargetLocation = async () => {
    try {
      const activeVisit = await AsyncStorage.getItem("activeVisit");
      if (!activeVisit) return;

      const parsed = JSON.parse(activeVisit);
      const targetLat = Number(parsed.latitude);
      const targetLng = Number(parsed.longitude);

      if (
        !isNaN(targetLat) &&
        !isNaN(targetLng) &&
        !(targetLat === 0 && targetLng === 0)
      ) {
        setTargetLocation({ lat: targetLat, lng: targetLng });
      } else {
        console.log(
          "⚠️ Target lokasi (activeVisit.latitude/longitude) gak valid, validasi radius checkout di-skip",
        );
      }
    } catch (error) {
      console.log("Load target location error:", error);
    }
  };

  // ================= REALTIME =================
  const updateRealtime = () => {
    const now = new Date();
    setCheckoutTime(
      now.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }) + " WIB",
    );
    setCheckoutDate(
      now.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    );
  };

  // ================= LOCATION (GOOGLE MAPS API) =================
  const getLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();

      if (status !== "granted") {
        setCheckoutLocation("Lokasi tidak tersedia");
        return;
      }

      // ⭐ FIX BUG: expo-location versi WEB defaultnya `maximumAge: Infinity`
      // (bisa balikin lokasi cache lama). Override maximumAge: 0 biar fresh.
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
        maximumAge: 0,
      } as any);

      const lat = location.coords.latitude;
      const lng = location.coords.longitude;

      setCoords({ lat, lng });
      // ⭐ Simpan akurasi GPS device (meter) buat ditampilkan di info radius
      setGpsAccuracy(
        typeof location.coords.accuracy === "number"
          ? location.coords.accuracy
          : null,
      );

      const response = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&language=id&key=${Env.GOOGLE_MAPS_API_KEY}`,
      );

      const data = await response.json();

      console.log("GOOGLE MAPS GEOCODE STATUS :", data.status);

      if (data.status !== "OK") {
        setCheckoutLocation(`Lokasi error: ${data.status}`);
        return;
      }

      if (data.results?.length > 0) {
        const components = data.results[0].address_components;

        const getComponent = (type: string) =>
          components.find((item: any) => item.types.includes(type))
            ?.long_name || "";

        const route = getComponent("route");
        const streetNumber = getComponent("street_number");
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

        setCheckoutLocation(fullAddress);
      } else {
        setCheckoutLocation("Alamat tidak ditemukan");
      }
    } catch (error) {
      console.log("GET LOCATION ERROR :", error);
      setCheckoutLocation("Gagal mengambil lokasi");
    }
  };

  // ================= REFRESH GPS =================
  const handleRefreshLocation = async () => {
    try {
      setRefreshingLocation(true);
      await getLocation();
    } catch (error) {
      console.log(error);
    } finally {
      setRefreshingLocation(false);
    }
  };

  // ================= GEOFENCE: HITUNG JARAK KE LOKASI TARGET =================
  // Dihitung ulang otomatis tiap kali koordinat GPS user atau lokasi target
  // berubah. Radius maksimal diatur di utils/geofence.ts
  // (MAX_CHECKIN_RADIUS_METERS) — ubah di sana kalau mau ganti dari 100m,
  // otomatis berlaku juga buat checkout ini (satu konstanta buat check-in
  // dan checkout).
  const geofenceResult: GeofenceResult | null = useMemo(() => {
    if (!targetLocation) return null;

    return checkGeofence(coords, targetLocation, gpsAccuracy);
  }, [coords, targetLocation, gpsAccuracy]);

  // ================= LOAD PREVIEW FOTO =================
  useEffect(() => {
    const loadPhoto = async () => {
      if (step !== "previewfoto-checkout") return;
      try {
        const savedPhoto = await AsyncStorage.getItem("preview_foto_checkout");
        if (savedPhoto) {
          setPhoto(JSON.parse(savedPhoto));
        }
      } catch (error) {
        console.log(error);
      }
    };
    loadPhoto();
  }, [step]);

  // ================= TAKE PHOTO =================
  const takePicture = async () => {
    try {
      if (!cameraRef.current) return;

      const result = await cameraRef.current.takePictureAsync({
        quality: 0.7,
        base64: true,
        skipProcessing: true,
        // ⭐ Matiin suara shutter kamera pas ambil foto selfie checkout
        shutterSound: false,
      });

      let finalPhoto = result;

      // ================= FIX MIRROR - FLIP HORIZONTAL =================
      if (Platform.OS !== "web") {
        const flipped = await ImageManipulator.manipulateAsync(
          result.uri,
          [{ flip: ImageManipulator.FlipType.Horizontal }],
          {
            compress: 0.7,
            format: ImageManipulator.SaveFormat.JPEG,
            base64: true,
          },
        );
        finalPhoto = flipped;
      }

      setPhoto(finalPhoto);

      await AsyncStorage.setItem(
        "preview_foto_checkout",
        JSON.stringify(finalPhoto),
      );

      updateRealtime();

      router.replace(`/checkout?step=previewfoto-checkout&visit_id=${visitId}`);
    } catch (error) {
      console.log(error);
      Alert.alert("Error", "Gagal mengambil foto");
    }
  };

  // ================= RETAKE =================
  const handleRetake = () => {
    setPhoto(null);
    router.replace(`/checkout?step=foto-selfie-checkout&visit_id=${visitId}`);
  };

  // ================= KIRIM CHECKOUT KE API (PAKAI FORMDATA) =================
  const sendCheckoutToAPI = async () => {
    try {
      console.log("🟢 ===== SEND CHECKOUT TO API STARTED =====");
      console.log("📸 PHOTO:", photo);
      console.log("🆔 VISIT_ID:", visitId);
      console.log("📍 COORDS:", coords);

      // ================= VALIDASI =================
      if (!photo?.uri) {
        Alert.alert("Peringatan", "Silakan ambil foto selfie terlebih dahulu");
        return;
      }

      if (!visitId) {
        Alert.alert("Error", "ID Kunjungan tidak ditemukan");
        return;
      }

      if (coords.lat === -6.2 && coords.lng === 106.8) {
        Alert.alert("Peringatan", "Lokasi belum valid, silakan refresh GPS");
        return;
      }

      // ================= VALIDASI RADIUS (GEOFENCE) =================
      // ⭐ Kalau jarak user ke lokasi customer/klinik yang di-lock LEBIH dari
      // MAX_CHECKIN_RADIUS_METERS (lihat utils/geofence.ts), checkout DITOLAK.
      // Kalau targetLocation gak tersedia (data lokasi tugas gak lengkap),
      // pengecekan ini di-skip biar user gak ke-block gara-gara masalah data.
      if (geofenceResult && !geofenceResult.isWithinRadius) {
        Alert.alert(
          "❌ Checkout Ditolak - Di Luar Radius",
          `Lokasi Anda terlalu jauh dari titik kunjungan.\n\n${formatGeofenceMessage(
            geofenceResult,
          )}\n\nSilakan mendekat ke lokasi customer lalu refresh GPS.`,
        );
        return;
      }

      setLoading(true);
      console.log("⏳ SENDING CHECKOUT REQUEST...");

      const token = await AsyncStorage.getItem("token");
      if (!token) {
        Alert.alert("Error", "Token tidak ditemukan, silakan login ulang");
        router.replace("/login");
        setLoading(false);
        return;
      }

      // ================= FORMAT WAKTU =================
      const now = new Date();
      const timezoneOffset = -now.getTimezoneOffset();
      const timezoneSign = timezoneOffset >= 0 ? "+" : "-";
      const timezoneHours = Math.abs(Math.floor(timezoneOffset / 60));
      const timezoneMinutes = Math.abs(timezoneOffset % 60);
      const timezoneString = `${timezoneSign}${String(timezoneHours).padStart(2, "0")}:${String(timezoneMinutes).padStart(2, "0")}`;

      const checkoutAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}${timezoneString}`;

      // ================= BUAT FORM DATA =================
      const formData = new FormData();
      formData.append("checkout_at", checkoutAt);

      // ⭐ PERBAIKAN: Kirim location sebagai object nested
      formData.append("location[latitude]", String(coords.lat));
      formData.append("location[longitude]", String(coords.lng));
      formData.append("location[accuracy]", "10");

      formData.append("notes", "");

      // ================= KONVERSI FOTO KE FILE =================
      console.log("🔄 CONVERTING PHOTO TO FILE...");

      let photoUri = photo.uri;
      let fileName = `checkout_${Date.now()}.jpg`;

      // ⭐ FIX: sama kayak bug "Tidak dapat terhubung ke server" di
      // laporan-kerja.tsx — fetch(uri).blob() buat file lokal di NATIVE
      // (Expo Go) lewat JS<->Native bridge dan sering gagal/timeout,
      // padahal di WEB gapapa karena fetch() itu native browser API.
      // Fix: di native langsung kasih object {uri, name, type} ke
      // FormData.append(), biar native module yang handle file-nya
      // langsung tanpa lewat bridge JS.
      if (Platform.OS === "web") {
        const photoResponse = await fetch(photoUri);
        const blob = await photoResponse.blob();
        formData.append("photo", blob, fileName);
      } else {
        formData.append("photo", {
          uri: photoUri,
          name: fileName,
          type: "image/jpeg",
        } as any);
      }

      console.log("✅ PHOTO CONVERTED TO FILE");

      // ================= PANGGIL API PAKAI FORMDATA =================
      const apiUrl = `${Env.API_BASE_URL}/api/visit/${visitId}/finish`;
      console.log("📡 CALLING API:", apiUrl);

      const apiResponse = await fetch(apiUrl, {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          // ⚠️ JANGAN PAKAI Content-Type - biar browser yang set
        },
        body: formData,
      });

      console.log("📥 RESPONSE STATUS:", apiResponse.status);
      const result: CheckoutResponse = await apiResponse.json();
      console.log("📦 RESPONSE DATA:", result);

      // ================= HANDLE RESPONSE =================
      if (apiResponse.ok && result.status === "success") {
        // Hapus data sementara
        await AsyncStorage.removeItem("preview_foto_checkout");
        await AsyncStorage.removeItem("activeVisit");

        // Simpan data checkout ke history (optional)
        const history = JSON.parse(
          (await AsyncStorage.getItem("visitHistory")) || "[]",
        );
        const checkoutRecord = {
          visit_id: visitId,
          checkout_at: checkoutAt,
          location: coords,
          photo_url: result.data?.photo_url,
        };
        history.unshift(checkoutRecord);
        await AsyncStorage.setItem("visitHistory", JSON.stringify(history));

        Alert.alert("Berhasil", "Checkout berhasil dilakukan!");
        router.replace("/riwayat-kunjungan");
      } else {
        console.log("❌ API ERROR:", result.message);
        Alert.alert("Gagal", result.message || "Gagal melakukan checkout");
      }
    } catch (error) {
      console.log("❌ CHECKOUT ERROR:", error);
      Alert.alert("Error", "Tidak dapat terhubung ke server");
    } finally {
      setLoading(false);
      console.log("🟢 LOADING STATE RESET");
    }
  };

  // ================= VALIDASI & CHECKOUT =================
  const handleCheckout = async () => {
    try {
      console.log("🟢 ===== CHECKOUT BUTTON CLICKED =====");
      await sendCheckoutToAPI();
    } catch (error) {
      console.log("❌ HANDLE CHECKOUT ERROR:", error);
      Alert.alert("Error", "Terjadi kesalahan saat checkout");
      setLoading(false);
    }
  };

  // ================= LOADING =================
  if (!permission) return null;

  // ================= NO PERMISSION =================
  if (!permission.granted) {
    return (
      <View style={styles.permissionContainer}>
        <Text style={styles.permissionText}>
          Kamera diperlukan untuk checkout
        </Text>
        <TouchableOpacity
          style={styles.permissionButton}
          onPress={requestPermission}
        >
          <Text style={styles.permissionButtonText}>Izinkan Kamera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ================= STEP 1: AMBIL FOTO =================
  if (step === "foto-selfie-checkout") {
    return (
      <View style={{ flex: 1 }}>
        <Header />
        <ScrollView
          style={{
            marginLeft: width >= 1024 ? 260 : 0,
            backgroundColor: "#EFEFEF",
          }}
          contentContainerStyle={{
            paddingTop: width < 380 ? 18 : width < 768 ? 50 : 5,
            paddingBottom: 120,
            paddingHorizontal: width >= 768 ? 20 : 12,
            alignItems: "center",
          }}
        >
          <Text style={styles.cameraTitle}>📸 Ambil Selfie Checkout</Text>
          <Text style={styles.cameraSubtitle}>
            Silakan ambil foto selfie untuk proses checkout!{"\n"}
            Pastikan wajah terlihat jelas dan tidak blur
          </Text>

          <View style={styles.cameraCard}>
            {/* ================= WEB: CSS FLIP FIX MIRROR ================= */}
            {Platform.OS === "web" ? (
              <View style={{ flex: 1, overflow: "hidden", borderRadius: 28 }}>
                <CameraView
                  ref={cameraRef}
                  style={[styles.camera, { transform: [{ scaleX: -1 }] }]}
                  facing={facing}
                />
              </View>
            ) : (
              <CameraView
                ref={cameraRef}
                style={styles.camera}
                facing={facing}
              />
            )}
          </View>

          <TouchableOpacity style={styles.captureButton} onPress={takePicture}>
            <Text style={styles.captureText}>Ambil Foto</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  // ================= STEP 2: PREVIEW =================
  if (step === "previewfoto-checkout") {
    return (
      <View style={{ flex: 1 }}>
        <Header />
        <ScrollView
          style={{
            marginLeft: width >= 1024 ? 260 : 0,
            backgroundColor: "#EFEFEF",
          }}
          contentContainerStyle={{
            paddingTop: width < 380 ? 18 : width < 768 ? 50 : 5,
            paddingBottom: 120,
            paddingHorizontal: width >= 768 ? 20 : 12,
            alignItems: "center",
          }}
        >
          <Text style={styles.time}>{checkoutTime}</Text>
          <Text style={styles.date}>{checkoutDate}</Text>

          {/* Tombol Refresh Lokasi */}
          <TouchableOpacity
            style={styles.refreshLocationButton}
            onPress={handleRefreshLocation}
            disabled={refreshingLocation}
          >
            {refreshingLocation ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Text style={styles.refreshLocationText}>Refresh Lokasi</Text>
            )}
          </TouchableOpacity>

          <Text style={styles.location}>
            <Feather name="map-pin" size={13} color="#16A34A" /> {checkoutLocation}
          </Text>

          {/* ================= INFO RADIUS (GEOFENCE) ================= */}
          {geofenceResult && (
            <View
              style={[
                styles.radiusCard,
                geofenceResult.isWithinRadius
                  ? styles.radiusCardOk
                  : styles.radiusCardBad,
              ]}
            >
              <Text style={styles.radiusTitle}>
                <Feather
                  name={geofenceResult.isWithinRadius ? "check-circle" : "alert-triangle"}
                  size={14}
                  color={geofenceResult.isWithinRadius ? "#15803D" : "#DC2626"}
                />{" "}
                {geofenceResult.isWithinRadius
                  ? "Lokasi Dalam Radius"
                  : "Lokasi Di Luar Radius"}
              </Text>
              <Text style={styles.radiusText}>
                Jarak ke lokasi tujuan:{" "}
                <Text style={styles.radiusValue}>
                  {formatDistance(geofenceResult.distanceMeters)}
                </Text>
                {"  "}(maks. {geofenceResult.maxRadiusMeters} meter)
              </Text>
              {geofenceResult.gpsAccuracyMeters != null && (
                <Text style={styles.radiusText}>
                  Akurasi GPS: ±
                  {Math.round(geofenceResult.gpsAccuracyMeters)} meter
                </Text>
              )}
            </View>
          )}

          <Image
            source={{ uri: photo?.uri || "" }}
            style={styles.previewImage}
          />

          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.retryButton} onPress={handleRetake}>
              <Text style={styles.retryText}>Ulangi Foto</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.checkoutButton,
                loading && styles.checkoutButtonDisabled,
              ]}
              onPress={handleCheckout}
              disabled={loading}
            >
              <Text style={styles.checkoutText}>
                {loading ? "Memproses..." : "Checkout"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Info Visit ID untuk debugging */}
          {visitId && (
            <Text style={styles.visitIdInfo}>Visit ID: #{visitId}</Text>
          )}
        </ScrollView>
      </View>
    );
  }

  return null;
}

// ================= STYLE =================
const styles = StyleSheet.create({
  permissionContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#111",
    padding: 24,
  },
  permissionText: {
    color: "#FFF",
    fontSize: 16,
    marginBottom: 20,
  },
  permissionButton: {
    backgroundColor: "#B91C1C",
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 16,
    shadowColor: "#B91C1C",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 10,
    elevation: 5,
  },
  permissionButtonText: {
    color: "#FFF",
    fontWeight: "800",
    fontSize: 14,
    letterSpacing: 0.2,
  },
  cameraTitle: {
    fontSize: 34,
    fontWeight: "bold",
    marginTop: 20,
    color: "#111",
    textAlign: "center",
  },
  cameraSubtitle: {
    marginTop: 10,
    marginBottom: 24,
    fontSize: 16,
    color: "#666",
    textAlign: "center",
  },
  cameraCard: {
    width: "100%",
    maxWidth: 700,
    height: 500,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#000",
  },
  camera: {
    flex: 1,
  },
  captureButton: {
    backgroundColor: "#0F766E",
    marginTop: 24,
    width: "100%",
    maxWidth: 700,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: "center",
    shadowColor: "#0F766E",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  captureText: {
    color: "#FFF",
    fontWeight: "800",
    fontSize: 17,
    letterSpacing: 0.2,
  },
  time: {
    fontSize: 34,
    fontWeight: "bold",
    textAlign: "center",
    color: "#111",
  },
  date: {
    textAlign: "center",
    marginTop: 10,
    color: "#C9992E",
    fontWeight: "bold",
    fontSize: 18,
  },
  refreshLocationButton: {
    backgroundColor: "#1D4ED8",
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 16,
    marginTop: 12,
    marginBottom: 8,
    shadowColor: "#1D4ED8",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  refreshLocationText: {
    color: "#FFF",
    fontWeight: "800",
    fontSize: 14,
  },
  location: {
    textAlign: "center",
    fontSize: 14,
    color: "#16A34A",
    marginTop: 8,
    marginBottom: 18,
    fontWeight: "700",
    lineHeight: 22,
    paddingHorizontal: 24,
  },
  // ================= INFO RADIUS (GEOFENCE) =================
  radiusCard: {
    width: "100%",
    maxWidth: 600,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1.5,
  },
  radiusCardOk: {
    backgroundColor: "#F0FDF4",
    borderColor: "#22C55E",
  },
  radiusCardBad: {
    backgroundColor: "#FEF2F2",
    borderColor: "#DC2626",
  },
  radiusTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 6,
  },
  radiusText: {
    fontSize: 13,
    color: "#374151",
    marginTop: 2,
  },
  radiusValue: {
    fontWeight: "800",
    color: "#111827",
  },
  previewImage: {
    width: "100%",
    maxWidth: 600,
    height: 460,
    borderRadius: 28,
    resizeMode: "cover",
    marginTop: 10,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 22,
    width: "100%",
    justifyContent: "center",
  },
  retryButton: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingVertical: 14,
    width: 150,
    borderRadius: 16,
    alignItems: "center",
  },
  retryText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#111827",
  },
  checkoutButton: {
    backgroundColor: "#0F766E",
    paddingVertical: 14,
    width: 150,
    borderRadius: 16,
    alignItems: "center",
    shadowColor: "#0F766E",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.2,
    shadowRadius: 9,
    elevation: 5,
  },
  checkoutButtonDisabled: {
    backgroundColor: "#9CA3AF",
    opacity: 0.7,
    shadowOpacity: 0,
    elevation: 0,
  },
  checkoutText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#FFF",
    letterSpacing: 0.2,
  },
  visitIdInfo: {
    textAlign: "center",
    fontSize: 11,
    color: "#999",
    marginTop: 16,
  },
});
