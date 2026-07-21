// ================= IMPORT =================
import Map from "@/components/Map";
import Header from "@/components/ui/Header";

import { Env } from "@/config/env";
import {
  checkGeofence,
  formatDistance,
  formatGeofenceMessage,
  GeofenceResult,
} from "@/utils/geofence";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";

import * as ImageManipulator from "expo-image-manipulator";
import { CameraType, CameraView, useCameraPermissions } from "expo-camera";

import { useLocalSearchParams, useRouter } from "expo-router";

import React, { useEffect, useMemo, useRef, useState } from "react";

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

// ================= TYPES =================
type CheckInResponse = {
  status: string;
  status_code: number;
  message: string;
  data: {
    visit_id: number;
    checkin_at: string;
    location: {
      latitude: number;
      longitude: number;
    };
    distance_from_target: number;
    photo_url: string;
  };
};

// ================= COMPONENT =================
export default function AbsenMasukKunjungan() {
  const { width } = useWindowDimensions();
  const router = useRouter();
  const params = useLocalSearchParams();

  // ================= STEP =================
  const step = typeof params.step === "string" ? params.step : "foto-selfie";

  // ================= STATE =================
  const [foto, setFoto] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [visitId, setVisitId] = useState<string | null>(null);
  const [visitData, setVisitData] = useState<any>(null);

  const [jam, setJam] = useState("");
  const [tanggal, setTanggal] = useState("");
  const [alamat, setAlamat] = useState("Mengambil lokasi...");
  const [coords, setCoords] = useState({
    lat: -6.2,
    lng: 106.8,
  });
  const [refreshingLocation, setRefreshingLocation] = useState(false);

  // ================= GEOFENCE (VALIDASI RADIUS ABSEN) =================
  // Lokasi customer/klinik yang udah di-lock waktu tugas kunjungan dibuat
  // (diambil dari AsyncStorage "activeVisit", diisi oleh detail-kunjungan.tsx)
  const [targetLocation, setTargetLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  // Akurasi GPS device saat ambil lokasi (meter), dari expo-location
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);

  // ================= REFS =================
  const videoRef = useRef<any>(null);
  const canvasRef = useRef<any>(null);

  // ================= CAMERA (MOBILE, LOCK KAMERA DEPAN) =================
  // ⭐ Pakai CameraView (embedded, sama kayak checkout.tsx) bukan
  // ImagePicker.launchCameraAsync lagi — soalnya kamera bawaan OS masih
  // punya tombol flip ke kamera belakang meski cameraType udah diset
  // "front". Dengan CameraView, kamera kekunci depan beneran, gak ada
  // opsi buat pindah ke belakang.
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<any>(null);
  const [facing] = useState<CameraType>("front");

  // ================= LOAD VISIT ID + TARGET LOKASI (GEOFENCE) =================
  useEffect(() => {
    const loadVisitData = async () => {
      try {
        // Visit ID: prioritaskan dari route params, fallback ke activeVisit
        if (params.visit_id) {
          setVisitId(params.visit_id as string);
        }

        // ⭐ FIX: sebelumnya kalau params.visit_id ada, function langsung
        // return duluan sebelum sempet baca "activeVisit" — akibatnya
        // targetLocation (lokasi customer yang di-lock) gak pernah keisi,
        // padahal ini WAJIB ada buat validasi radius absen di bawah. Jadi
        // sekarang activeVisit SELALU dibaca, gak peduli visitId dari mana.
        const activeVisit = await AsyncStorage.getItem("activeVisit");
        if (activeVisit) {
          const parsed = JSON.parse(activeVisit);

          if (!params.visit_id) {
            setVisitId(parsed.visit_id || parsed.id);
          }

          setVisitData(parsed);

          // ⭐ Lokasi target (customer/klinik) buat dibandingin sama lokasi
          // GPS user saat ini. Ini yang jadi acuan validasi radius absen.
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
              "⚠️ Target lokasi (activeVisit.latitude/longitude) gak valid, validasi radius di-skip",
            );
          }
        }
      } catch (error) {
        console.log("Load visit data error:", error);
      }
    };

    loadVisitData();
  }, [params.visit_id]);

  // ================= REALTIME JAM =================
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();

      setJam(
        now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }) + " WIB",
      );

      setTanggal(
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

  // ================= LOAD FOTO =================
  useEffect(() => {
    const loadFoto = async () => {
      if (step === "foto-selfie") return;

      if (Platform.OS === "web") {
        const savedFoto = sessionStorage.getItem("preview_foto_absen");
        if (savedFoto) setFoto(savedFoto);
      } else {
        const savedMobileFoto = await AsyncStorage.getItem(
          "preview_foto_absen_mobile",
        );
        if (savedMobileFoto) setFoto(savedMobileFoto);
      }
    };

    loadFoto();
  }, [step]);

  // ================= GET LOCATION =================
  const getLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();

      if (status !== "granted") {
        setAlamat("Izin lokasi ditolak");
        return;
      }

      // ⭐ FIX BUG: expo-location versi WEB defaultnya `maximumAge: Infinity`
      // (bisa balikin lokasi cache lama tanpa batas, ini yang bikin absen
      // masih kebaca lokasi lama walau device-nya udah pindah). Override
      // maximumAge: 0 biar selalu fresh — PENTING buat validasi radius absen.
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Highest,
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

      if (data.status !== "OK") {
        setAlamat(`Google Maps Error: ${data.status}`);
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
    } catch (error) {
      console.log(error);
    } finally {
      setRefreshingLocation(false);
    }
  };

  // ================= GEOFENCE: HITUNG JARAK KE LOKASI TARGET =================
  // Dihitung ulang otomatis tiap kali koordinat GPS user atau lokasi target
  // berubah. Radius maksimal diatur di utils/geofence.ts
  // (MAX_CHECKIN_RADIUS_METERS) — ubah di sana kalau mau ganti dari 100m.
  const geofenceResult: GeofenceResult | null = useMemo(() => {
    if (!targetLocation) return null;

    return checkGeofence(coords, targetLocation, gpsAccuracy);
  }, [coords, targetLocation, gpsAccuracy]);

  // ================= AUTO CAMERA =================
  useEffect(() => {
    if (step !== "foto-selfie") return;

    const initCamera = async () => {
      if (Platform.OS === "web") {
        startWebCamera();
      } else {
        // ⭐ Minta izin kamera aja, CameraView-nya dirender langsung di
        // step "foto-selfie" (lock kamera depan, sama kayak checkout).
        if (!permission?.granted) {
          await requestPermission();
        }
      }
    };

    initCamera();
  }, [step]);

  // ================= WEB CAMERA =================
  const startWebCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err) {
      Alert.alert("Error", "Tidak bisa akses kamera");
    }
  };

  // ================= MOBILE CAMERA: AMBIL FOTO (CameraView, lock depan) =================
  const takePictureMobile = async () => {
    try {
      if (!cameraRef.current) return;

      const result = await cameraRef.current.takePictureAsync({
        quality: 0.7,
        skipProcessing: true,
        // ⭐ Matiin suara shutter kamera pas ambil foto selfie absen
        shutterSound: false,
      });

      const image = result.uri;
      setFoto(image);
      await AsyncStorage.setItem("preview_foto_absen_mobile", image);
      router.replace("/absenmasuk-kunjungan?step=preview-selfie");
    } catch (error) {
      console.log(error);
    }
  };

  // ================= CAPTURE WEB PHOTO =================
  const captureWebPhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas) return;

    const context = canvas.getContext("2d");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0);

    const image = canvas.toDataURL("image/png");
    setFoto(image);

    if (Platform.OS === "web") {
      sessionStorage.setItem("preview_foto_absen", image);
    }

    const stream = video.srcObject;
    if (stream) {
      const tracks = stream.getTracks();
      tracks.forEach((track: any) => track.stop());
    }

    router.replace("/absenmasuk-kunjungan?step=preview-selfie");
  };

  // ================= KONVERSI GAMBAR KE BASE64 (MOBILE) =================
  const convertImageToBase64 = async (uri: string): Promise<string> => {
    // Kalau sudah base64, langsung return
    if (uri.startsWith("data:image")) return uri;

    try {
      // Pakai ImageManipulator yang sudah ada
      const result = await ImageManipulator.manipulateAsync(uri, [], {
        compress: 0.7,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      });
      return `data:image/jpeg;base64,${result.base64}`;
    } catch (error) {
      console.log("Convert image error:", error);

      // Fallback: fetch method untuk web
      try {
        const response = await fetch(uri);
        const blob = await response.blob();
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      } catch (fallbackError) {
        console.log("Fallback error:", fallbackError);
        throw new Error("Gagal konversi gambar");
      }
    }
  };

  // ================= KIRIM CHECK-IN KE API =================
  const sendCheckInToAPI = async () => {
    try {
      setLoading(true);

      // Validasi token
      const token = await AsyncStorage.getItem("token");
      if (!token) {
        Alert.alert("Error", "Token tidak ditemukan, silakan login ulang");
        router.replace("/login");
        return;
      }

      // Validasi visit ID
      if (!visitId) {
        Alert.alert("Error", "ID Kunjungan tidak ditemukan");
        return;
      }

      // Validasi foto
      if (!foto) {
        Alert.alert("Peringatan", "Silakan ambil foto selfie terlebih dahulu");
        return;
      }

      // Konversi foto ke base64
      let photoBase64 = foto;
      if (Platform.OS !== "web" && foto && !foto.startsWith("data:image")) {
        photoBase64 = await convertImageToBase64(foto);
      }

      // Format waktu ISO 8601 dengan timezone
      const now = new Date();
      const timezoneOffset = -now.getTimezoneOffset();
      const timezoneSign = timezoneOffset >= 0 ? "+" : "-";
      const timezoneHours = Math.abs(Math.floor(timezoneOffset / 60));
      const timezoneMinutes = Math.abs(timezoneOffset % 60);
      const timezoneString = `${timezoneSign}${String(timezoneHours).padStart(2, "0")}:${String(timezoneMinutes).padStart(2, "0")}`;

      const checkinAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}${timezoneString}`;

      // Payload sesuai API
      const payload = {
        checkin_at: checkinAt,
        location: {
          latitude: coords.lat,
          longitude: coords.lng,
          accuracy: 10,
        },
        photo: photoBase64,
        notes: "",
      };

      console.log(
        "Sending check-in payload:",
        JSON.stringify(payload, null, 2),
      );

      // Panggil API
      const response = await fetch(
        `${Env.API_BASE_URL}/api/visit/${visitId}/start`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        },
      );

      const result: CheckInResponse = await response.json();
      console.log("Check-in response:", result);

      // Handle response
      if (response.ok && result.status === "success") {
        // ================= SIMPAN DATA CHECK-IN =================
        await AsyncStorage.setItem("lastCheckin", JSON.stringify(result.data));

        // ⭐ UPDATE ACTIVE VISIT DENGAN CHECKIN_AT
        const activeVisit = await AsyncStorage.getItem("activeVisit");
        if (activeVisit) {
          const parsed = JSON.parse(activeVisit);
          parsed.checkin_at = result.data?.checkin_at || checkinAt;
          parsed.checkin_time = result.data?.checkin_at || checkinAt;
          parsed.checkin_location = result.data?.location || coords;
          parsed.checkin_photo = result.data?.photo_url || "";
          await AsyncStorage.setItem("activeVisit", JSON.stringify(parsed));
          console.log("✅ ACTIVE VISIT UPDATED WITH CHECKIN:", parsed);
        } else {
          // Kalau activeVisit gak ada, bikin baru
          const newVisit = {
            visit_id: visitId,
            checkin_at: result.data?.checkin_at || checkinAt,
            checkin_time: result.data?.checkin_at || checkinAt,
            checkin_location: result.data?.location || coords,
          };
          await AsyncStorage.setItem("activeVisit", JSON.stringify(newVisit));
          console.log("✅ NEW ACTIVE VISIT CREATED:", newVisit);
        }

        // Simpan checkin timestamp terpisah, diambil dari checkin_at asli
        // (bukan waktu saat ini) supaya konsisten dengan yang tersimpan di
        // activeVisit dan gak drift kalau ada delay.
        const timestamp = new Date(result.data?.checkin_at || checkinAt).getTime();
        await AsyncStorage.setItem("checkinTimestamp", timestamp.toString());
        console.log("✅ CHECKIN TIMESTAMP SAVED:", timestamp);

        // Hapus foto preview sementara
        if (Platform.OS === "web") {
          sessionStorage.removeItem("preview_foto_absen");
        } else {
          await AsyncStorage.removeItem("preview_foto_absen_mobile");
        }

        Alert.alert("Berhasil", "Absen masuk berhasil!");
        router.push("/laporan-kerja");
      } else {
        Alert.alert("Gagal", result.message || "Gagal melakukan check-in");
      }
    } catch (error) {
      console.log("Check-in error:", error);
      Alert.alert("Error", "Tidak dapat terhubung ke server");
    } finally {
      setLoading(false);
    }
  };

  // ================= VALIDASI & KONFIRMASI =================
  const handleKonfirmasi = async () => {
    if (!foto) {
      Alert.alert("Peringatan", "Silakan ambil foto selfie terlebih dahulu");
      return;
    }

    if (!visitId) {
      Alert.alert("Error", "Data kunjungan tidak ditemukan");
      return;
    }

    // Validasi koordinat (jika masih default)
    if (coords.lat === -6.2 && coords.lng === 106.8) {
      Alert.alert("Peringatan", "Lokasi belum valid, silakan refresh GPS");
      return;
    }

    // ================= VALIDASI RADIUS (GEOFENCE) =================
    // ⭐ Kalau jarak user ke lokasi customer/klinik yang di-lock LEBIH dari
    // MAX_CHECKIN_RADIUS_METERS (lihat utils/geofence.ts), absen DITOLAK.
    // Kalau targetLocation gak tersedia (data lokasi tugas gak lengkap),
    // pengecekan ini di-skip biar user gak ke-block gara-gara masalah data,
    // bukan masalah jarak.
    if (geofenceResult && !geofenceResult.isWithinRadius) {
      Alert.alert(
        "❌ Absen Ditolak - Di Luar Radius",
        `Lokasi Anda terlalu jauh dari titik kunjungan.\n\n${formatGeofenceMessage(
          geofenceResult,
        )}\n\nSilakan mendekat ke lokasi customer lalu refresh GPS.`,
      );
      return;
    }

    await sendCheckInToAPI();
  };

  // ================= STEP 1: FOTO SELFIE =================
  if (step === "foto-selfie") {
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
            paddingHorizontal: width >= 680 ? 20 : 12,
            alignItems: "center",
          }}
        >
          <Text style={styles.cameraTitle}>📸 Ambil Selfie Kunjungan</Text>
          <Text style={styles.cameraSubtitle}>
            Pastikan wajah terlihat jelas dan tidak blur
          </Text>

          {Platform.OS === "web" ? (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{
                  width: "100%",
                  maxWidth: 700,
                  height: 500,
                  borderRadius: 28,
                  backgroundColor: "#000",
                  objectFit: "cover",
                }}
              />

              <canvas ref={canvasRef} style={{ display: "none" }} />

              <TouchableOpacity
                style={styles.captureButton}
                onPress={captureWebPhoto}
              >
                <Text style={styles.captureText}>Ambil Foto Absen Masuk</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              {/* ⭐ CameraView embedded, lock kamera depan (gak ada tombol flip) */}
              <View style={styles.cameraCard}>
                <CameraView
                  ref={cameraRef}
                  style={styles.camera}
                  facing={facing}
                />
              </View>

              <TouchableOpacity
                style={styles.captureButton}
                onPress={takePictureMobile}
              >
                <Text style={styles.captureText}>Ambil Foto Absen Masuk</Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </View>
    );
  }

  // ================= STEP 2: PREVIEW SELFIE =================
  if (step === "preview-selfie") {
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
            paddingHorizontal: width >= 600 ? 20 : 12,
            alignItems: "center",
          }}
        >
          <Text style={styles.time}>{jam}</Text>
          <Text style={styles.date}>{tanggal}</Text>
          <Text style={styles.lokasi}>
            <Feather name="map-pin" size={13} color="#16A34A" /> {alamat}
          </Text>

          <Image
            source={{ uri: foto || "" }}
            style={styles.previewStep2Image}
          />

          <View style={styles.previewButtonRow}>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => {
                setFoto(null);
                if (Platform.OS === "web") {
                  sessionStorage.removeItem("preview_foto_absen");
                } else {
                  AsyncStorage.removeItem("preview_foto_absen_mobile");
                }
                router.replace("/absenmasuk-kunjungan?step=foto-selfie");
              }}
            >
              <Text style={styles.retryText}>Ulangi Foto</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.okButton}
              onPress={() =>
                router.replace(
                  "/absenmasuk-kunjungan?step=konfirmasi-absen-masuk",
                )
              }
            >
              <Text style={styles.okText}>Sudah Oke</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ================= STEP 3: KONFIRMASI =================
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
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 1200,
            alignSelf: "center",
          }}
        >
          {/* ================= CARD WAKTU + ALAMAT ================= */}
          {/* ⭐ Sebelumnya cuma teks polos numpuk langsung di atas background
              abu-abu (kelihatan "acak-acakan"), alamat juga kekecilan
              (fontSize 12 di HP). Sekarang dibungkus card putih rapi kayak
              di dashboard, alamat dibesarin + dikasih icon (bukan emoji). */}
          <View style={styles.statusCard}>
            <Text style={styles.time}>{jam}</Text>
            <Text style={styles.date}>{tanggal}</Text>

            <View style={styles.addressBox}>
              <View style={styles.addressIconBadge}>
                <Feather name="map-pin" size={13} color="#FFF" />
              </View>
              <Text style={styles.addressText}>{alamat}</Text>
            </View>
          </View>

          {/* WARNING TEXT */}
          <View style={styles.warningBox}>
            <Feather name="alert-triangle" size={16} color="#DC2626" />
            <Text style={styles.warningText}>
              Pastikan foto Jelas dan Lokasi Anda sesuai Radius Maps !
            </Text>
          </View>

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
                  Akurasi GPS: ±{Math.round(geofenceResult.gpsAccuracyMeters)}{" "}
                  meter
                </Text>
              )}
            </View>
          )}

          <View style={styles.previewGrid}>
            {/* FOTO */}
            <View style={styles.previewCard}>
              {foto && (
                <Image source={{ uri: foto }} style={styles.previewImage} />
              )}
            </View>

            {/* MAP */}
            <View style={styles.mapCard}>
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
                <Map lat={coords.lat} lng={coords.lng} />
              </View>
            </View>
          </View>

          {/* TOMBOL KONFIRMASI DENGAN LOADING STATE */}
          <TouchableOpacity
            style={[
              styles.confirmButton,
              loading && styles.confirmButtonDisabled,
            ]}
            onPress={handleKonfirmasi}
            disabled={loading}
          >
            <Text style={styles.confirmText}>
              {loading ? "Mengirim..." : "Konfirmasi Absen"}
            </Text>
          </TouchableOpacity>

          {/* INFO VISIT ID (opsional, untuk debugging) */}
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
      </ScrollView>
    </View>
  );
}

// ================= STYLES =================
const styles = StyleSheet.create({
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
  lokasi: {
    textAlign: "center",
    fontSize: 14,
    color: "#16A34A",
    marginTop: 8,
    marginBottom: 18,
    fontWeight: "700",
    lineHeight: 22,
    paddingHorizontal: 24,
  },

  // ================= STATUS CARD (WAKTU + ALAMAT, STEP KONFIRMASI) =================
  statusCard: {
    backgroundColor: "#FFF",
    borderRadius: 24,
    padding: 18,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  addressBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 16,
    backgroundColor: "#F0FDF4",
    borderRadius: 16,
    padding: 12,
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
  addressText: {
    flex: 1,
    color: "#15803D",
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 22,
  },
  warningBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF2F2",
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: "#DC2626",
  },
  previewStep2Image: {
    width: "100%",
    maxWidth: 600,
    height: 460,
    borderRadius: 28,
    resizeMode: "cover",
    marginTop: 10,
  },
  previewButtonRow: {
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
  okButton: {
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
  okText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#FFF",
    letterSpacing: 0.2,
  },
  // ================= INFO RADIUS (GEOFENCE) =================
  radiusCard: {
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
  previewGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
  },
  previewCard: {
    width: "49.5%",
    backgroundColor: "#FFF",
    borderRadius: 24,
    padding: 4,
  },
  mapCard: {
    width: "49.5%",
    backgroundColor: "#FFF",
    borderRadius: 24,
    padding: 4,
    position: "relative",
  },
  previewImage: {
    width: "100%",
    height: 300,
    borderRadius: 18,
    resizeMode: "cover",
  },
  mapWrapper: {
    width: "100%",
    height: 300,
    borderRadius: 18,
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
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  gpsText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#222",
  },
  gpsIcon: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#ff0000",
  },
  confirmButton: {
    backgroundColor: "#0F766E",
    marginTop: 18,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: "center",
    shadowColor: "#0F766E",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  confirmButtonDisabled: {
    backgroundColor: "#9CA3AF",
    opacity: 0.7,
    shadowOpacity: 0,
    elevation: 0,
  },
  confirmText: {
    color: "#FFF",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
});
