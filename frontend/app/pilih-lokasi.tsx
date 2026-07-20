// ================= IMPORT =================
import Map from "@/components/Map";
import { Env } from "@/config/env";
import { formatDistance } from "@/utils/geofence";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import * as Location from "expo-location";
import { getDistance } from "geolib";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

// ⭐ FIX: `alert()` polos itu API BROWSER, GAK ADA di native (Expo Go/APK).
// Kalau dipanggil di native dia throw ReferenceError, ke-tangkep diam-diam
// oleh try/catch tanpa feedback apapun ke user — makanya kelihatan kayak
// tombolnya gak berfungsi padahal errornya cuma gak kelihatan. Sekarang
// pakai Alert.alert (native) / alert() (web) sesuai platform.
const showAlert = (message: string, title = "Info") => {
  if (Platform.OS === "web") {
    // eslint-disable-next-line no-alert
    alert(message);
  } else {
    Alert.alert(title, message);
  }
};

// ================= TYPES =================
// ⭐ Pindah dari Places AUTOCOMPLETE ke Places TEXT SEARCH:
// - Autocomplete API cuma balikin MAKS 5 saran & TIDAK ada koordinat
//   langsung (harus fetch Detail lagi per item, boros & lambat).
// - Text Search balikin sampai ~20 hasil SEKALIGUS dengan koordinat
//   (geometry) langsung nempel di tiap hasil, jadi bisa langsung dihitung
//   jaraknya & diurutkan dari yang PALING DEKAT tanpa API call tambahan.
type PlaceResult = {
  place_id: string;
  name: string;
  formatted_address: string;
  lat: number;
  lng: number;
  distanceMeters?: number;
};

// ================= COMPONENT =================
export default function PilihLokasi() {
  // ⭐ UI/UX HP: halaman ini sebelumnya gak punya logic responsive sama
  // sekali (padding/font/tinggi peta flat semua), jadi di layar sempit
  // kelihatan kepotong/kegedean. Sekarang disamain pola-nya kayak menu lain.
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const isSmallMobile = width < 380;

  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(false);
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<any>(null);
  const [lat, setLat] = useState(-6.23982);
  const [lng, setLng] = useState(106.74453);
  const [googleReady, setGoogleReady] = useState(false);
  const [mapsLoadError, setMapsLoadError] = useState(false);
  const [mapRefreshTrigger, setMapRefreshTrigger] = useState(0);
  const [retryCount, setRetryCount] = useState(0);

  // ================= LOKASI USER SEKARANG (BUAT REKOMENDASI TERDEKAT) =================
  const [myLocation, setMyLocation] = useState<{ lat: number; lng: number } | null>(
    null,
  );

  useEffect(() => {
    const getMyLocation = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          console.log("Izin lokasi ditolak, rekomendasi jarak dimatikan");
          return;
        }

        // ⭐ FIX BUG: expo-location versi WEB defaultnya `maximumAge: Infinity`
        // (bisa balikin lokasi cache lama). Override maximumAge: 0 biar fresh.
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
          maximumAge: 0,
        } as any);

        setMyLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      } catch (error) {
        console.log("GET MY LOCATION ERROR:", error);
      }
    };

    getMyLocation();
  }, []);

  // ================= LOAD GOOGLE MAPS API =================
  // ⭐ FIX PENTING: `document.createElement("script")` dan `window.google`
  // itu API BROWSER doang, GAK ADA di aplikasi native (Expo Go / APK).
  // Sebelumnya di HP (native, scan via Expo Go) halaman ini nge-hang
  // selamanya nunggu script yang emang gak akan pernah ke-load karena
  // gak ada `document` di lingkungan native.
  // Sekarang: kalau Platform.OS !== "web" (native), skip total proses
  // load script ini dan langsung tandai "ready" — soalnya pencarian
  // customer di native dipindah pakai fetch() ke REST API Google Places
  // langsung (lihat searchPlaces di bawah), TANPA butuh script/DOM sama
  // sekali.
  useEffect(() => {
    if (Platform.OS !== "web") {
      setGoogleReady(true);
      return;
    }

    let cancelled = false;
    let checkInterval: any = null;
    let waitInterval: any = null;
    let timeoutId: any = null;

    const cleanup = () => {
      if (checkInterval) clearInterval(checkInterval);
      if (waitInterval) clearInterval(waitInterval);
      if (timeoutId) clearTimeout(timeoutId);
    };

    const loadGoogleMapsScript = () => {
      return new Promise((resolve, reject) => {
        // Cek apakah sudah ada
        if ((window as any).google?.maps?.places) {
          console.log("Google Maps already loaded");
          resolve(true);
          return;
        }

        // ⭐ Timeout keseluruhan biar gak nunggu tanpa batas waktu
        timeoutId = setTimeout(() => {
          reject(new Error("Timeout memuat Google Maps"));
        }, 10000);

        // Cek apakah script sudah ditambahkan sebelumnya
        const existingScript = document.getElementById("google-maps-api");
        if (existingScript) {
          // Tunggu sebentar
          checkInterval = setInterval(() => {
            if ((window as any).google?.maps?.places) {
              clearInterval(checkInterval);
              clearTimeout(timeoutId);
              resolve(true);
            }
          }, 200);
          return;
        }

        const script = document.createElement("script");
        script.id = "google-maps-api";
        script.src = `https://maps.googleapis.com/maps/api/js?key=${Env.GOOGLE_MAPS_API_KEY}&libraries=places&v=weekly`;
        script.async = true;
        script.defer = true;

        script.onload = () => {
          console.log("Google Maps API loaded manually");
          // Tunggu places service siap
          waitInterval = setInterval(() => {
            if ((window as any).google?.maps?.places) {
              clearInterval(waitInterval);
              clearTimeout(timeoutId);
              resolve(true);
            }
          }, 100);
        };

        script.onerror = (error) => {
          console.log("Google Maps API load error:", error);
          clearTimeout(timeoutId);
          reject(error);
        };

        document.head.appendChild(script);
      });
    };

    loadGoogleMapsScript()
      .then(() => {
        if (!cancelled) setGoogleReady(true);
      })
      .catch((error) => {
        console.log("Failed to load Google Maps:", error);
        if (!cancelled) setMapsLoadError(true);
      });

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [retryCount]);

  // ================= SEARCH DEBOUNCE =================
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (keyword.trim().length >= 2 && googleReady) {
        searchPlaces();
      } else {
        setPlaces([]);
      }
    }, 500);

    return () => clearTimeout(timeout);
  }, [keyword, googleReady, myLocation]);

  // ================= HITUNG JARAK & URUTKAN TERDEKAT =================
  // ⭐ Dipakai buat ngitung jarak tiap hasil dari lokasi user sekarang
  // (pakai geolib, sama kayak logic geofence absen) lalu urutkan dari
  // yang PALING DEKAT di paling atas. Kalau izin lokasi ditolak
  // (myLocation null), urutan dibiarkan apa adanya dari Google.
  const sortByDistance = (list: PlaceResult[]): PlaceResult[] => {
    const withDistance = list.map((item) => ({
      ...item,
      distanceMeters: myLocation
        ? getDistance(
            { latitude: myLocation.lat, longitude: myLocation.lng },
            { latitude: item.lat, longitude: item.lng },
          )
        : undefined,
    }));

    return withDistance.sort((a, b) => {
      if (a.distanceMeters == null && b.distanceMeters == null) return 0;
      if (a.distanceMeters == null) return 1;
      if (b.distanceMeters == null) return -1;
      return a.distanceMeters - b.distanceMeters;
    });
  };

  // ================= SEARCH PLACE (TEXT SEARCH) =================
  // ⭐ Pakai Places TEXT SEARCH (bukan Autocomplete lagi) supaya hasil
  // lebih banyak (~20, bukan cuma 5) dan langsung dapat koordinatnya.
  // `location` + `radius` dikirim buat nge-BIAS hasil ke sekitar lokasi
  // user (50km), jadi cabang yang jauh banget (luar kota/pulau) gak
  // dominan di hasil pencarian.
  const searchPlaces = async () => {
    try {
      setLoading(true);
      console.log("Searching for:", keyword);

      const locationBias = myLocation
        ? `&location=${myLocation.lat},${myLocation.lng}&radius=50000`
        : "";

      if (Platform.OS !== "web") {
        const response = await fetch(
          `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(
            keyword,
          )}${locationBias}&region=id&key=${Env.GOOGLE_MAPS_API_KEY}`,
        );
        const data = await response.json();

        console.log("Search status (native):", data.status);

        if (data.status === "OK" && data.results) {
          const mapped: PlaceResult[] = data.results
            .filter((r: any) => r.geometry?.location)
            .map((r: any) => ({
              place_id: r.place_id,
              name: r.name,
              formatted_address: r.formatted_address,
              lat: r.geometry.location.lat,
              lng: r.geometry.location.lng,
            }));

          setPlaces(sortByDistance(mapped));
        } else {
          console.log("No results found, status:", data.status);
          setPlaces([]);
        }
        setLoading(false);
        return;
      }

      const google = (window as any).google;
      if (!google?.maps?.places) {
        console.log("Google Places not available");
        setLoading(false);
        return;
      }

      const dummyDiv = document.createElement("div");
      const service = new google.maps.places.PlacesService(dummyDiv);

      const request: any = { query: keyword, region: "id" };
      if (myLocation) {
        request.location = new google.maps.LatLng(myLocation.lat, myLocation.lng);
        request.radius = 50000;
      }

      service.textSearch(
        request,
        (results: any[] | null, status: string) => {
          console.log("Search status:", status);

          if (status === google.maps.places.PlacesServiceStatus.OK && results) {
            const mapped: PlaceResult[] = results
              .filter((r) => r.geometry?.location)
              .map((r) => ({
                place_id: r.place_id,
                name: r.name || "",
                formatted_address: r.formatted_address || "",
                lat: r.geometry.location.lat(),
                lng: r.geometry.location.lng(),
              }));

            setPlaces(sortByDistance(mapped));
          } else {
            console.log("No results found, status:", status);
            setPlaces([]);
          }
          setLoading(false);
        },
      );
    } catch (error) {
      console.log("SEARCH PLACE ERROR :", error);
      setLoading(false);
    }
  };

  // ================= SELECT PLACE =================
  // ⭐ Koordinat & alamat lengkap sudah ada langsung dari Text Search,
  // jadi gak perlu fetch Place Details lagi — tinggal pakai.
  const handleSelectPlace = (item: PlaceResult) => {
    const location = {
      name: item.name,
      address: item.formatted_address,
      lat: item.lat,
      lng: item.lng,
    };

    console.log("Selected location:", location);

    setSelectedLocation(location);
    setLat(location.lat);
    setLng(location.lng);
    setKeyword(location.name);
    setPlaces([]);
    setMapRefreshTrigger((prev) => prev + 1);
  };

  // ================= SAVE LOCATION =================
  const handleChooseLocation = async () => {
    try {
      if (!selectedLocation) {
        showAlert("Pilih lokasi terlebih dahulu");
        return;
      }

      await AsyncStorage.setItem(
        "selectedLocation",
        JSON.stringify(selectedLocation),
      );

      // ⭐ FIX: pakai router.back() (bukan router.replace) supaya layar
      // "buat-tugas-kunjungan" yang sudah ada TIDAK di-remount ulang.
      // router.replace() sebelumnya menghancurkan instance lama dan bikin
      // instance baru dari nol — akibatnya state isEditMode, editTaskId,
      // teknisi terpilih, tanggal, dan jam yang sudah diisi ikut ke-reset.
      // Ini yang bikin proses EDIT tugas malah kebaca sebagai CREATE baru
      // (karena flag "is_editing_task" di AsyncStorage sudah kepakai/kehapus
      // di mount pertama, jadi instance baru tidak tahu ini edit mode),
      // dan teknisi yang tadinya sudah dipilih ikut hilang.
      //
      // ⭐ FIX TAMBAHAN: kalau halaman ini kebuka TANPA riwayat navigasi
      // (misal di-reload langsung / dibuka lewat link langsung), gak ada
      // "layar sebelumnya" buat router.back(), jadi dulu tombolnya
      // kelihatan diam aja. Sekarang dicek dulu pakai canGoBack(), kalau
      // gak ada history baru fallback balik ke halaman buat tugas.
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace("/buat-tugas-kunjungan");
      }
    } catch (error) {
      console.log("SAVE LOCATION ERROR :", error);
      showAlert("Gagal menyimpan lokasi, coba lagi.");
    }
  };

  // ================= GAGAL / TIMEOUT LOAD GOOGLE MAPS =================
  if (mapsLoadError) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#F3F4F6",
          padding: 24,
        }}
      >
        <Text style={{ fontSize: 40, marginBottom: 12 }}>📍</Text>
        <Text
          style={{
            fontWeight: "800",
            fontSize: 16,
            color: "#111827",
            textAlign: "center",
          }}
        >
          Gagal Memuat Google Maps
        </Text>
        <Text
          style={{
            marginTop: 8,
            color: "#6B7280",
            textAlign: "center",
            lineHeight: 20,
          }}
        >
          Koneksi terlalu lambat atau Google Maps API tidak dapat diakses dari
          perangkat ini. Coba periksa koneksi internet lalu coba lagi.
        </Text>

        <TouchableOpacity
          style={{
            marginTop: 20,
            backgroundColor: "#0F766E",
            paddingHorizontal: 24,
            paddingVertical: 14,
            borderRadius: 16,
          }}
          onPress={() => {
            setMapsLoadError(false);
            setRetryCount((prev) => prev + 1);
          }}
        >
          <Text style={{ color: "#FFF", fontWeight: "800" }}>Coba Lagi</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={{ marginTop: 14, padding: 10 }}
          onPress={() => router.back()}
        >
          <Text style={{ color: "#6B7280", fontWeight: "600" }}>
            Kembali
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ================= LOADING =================
  if (!googleReady) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#F3F4F6",
        }}
      >
        <ActivityIndicator size="large" color="#B8860B" />
        <Text
          style={{
            marginTop: 12,
            color: "#6B7280",
          }}
        >
          Loading Google Maps...
        </Text>
      </View>
    );
  }

  // ================= MARKER UNTUK PETA =================
  // ⭐ Hasil pencarian ditampilkan sebagai pin di peta (kayak Google Maps
  // asli), user bisa tap pin-nya langsung buat pilih lokasi itu, gak
  // wajib pilih dari daftar list aja.
  const markersForMap = places.map((p) => ({
    id: p.place_id,
    lat: p.lat,
    lng: p.lng,
    title: p.name,
    selected:
      !!selectedLocation &&
      selectedLocation.lat === p.lat &&
      selectedLocation.lng === p.lng,
  }));

  const handleMarkerPress = (id: string) => {
    const item = places.find((p) => p.place_id === id);
    if (item) handleSelectPlace(item);
  };

  // ================= UI =================
  return (
    <ScrollView
      style={[
        styles.container,
        {
          paddingHorizontal: isMobile ? 12 : 20,
          paddingTop: isSmallMobile ? 40 : isMobile ? 50 : 60,
        },
      ]}
      contentContainerStyle={{ paddingBottom: isMobile ? 60 : 120 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* HEADER */}
      <View
        style={[
          styles.heroCard,
          isMobile && { padding: 16, marginBottom: 12, borderRadius: 20 },
        ]}
      >
        <Text style={[styles.heroTitle, isMobile && { fontSize: 22 }]}>
          📍 Pilih Customer / Klinik
        </Text>
        <Text style={styles.heroSubtitle}>
          Cari lokasi customer menggunakan Google Maps
        </Text>
      </View>

      {/* SEARCH */}
      <View
        style={[
          styles.searchCard,
          isMobile && { padding: 14, marginBottom: 12, borderRadius: 20 },
        ]}
      >
        <Text style={styles.label}>Cari Customer / Klinik</Text>
        <TextInput
          style={[
            styles.searchInput,
            isMobile && { paddingVertical: 12, fontSize: 14 },
          ]}
          value={keyword}
          onChangeText={setKeyword}
          placeholder="Contoh : Sozo Clinic Bintaro"
          placeholderTextColor="#9CA3AF"
        />

        {loading && (
          <ActivityIndicator
            size="large"
            color="#B8860B"
            style={{ marginTop: 12 }}
          />
        )}

        {/* HASIL PENCARIAN GOOGLE PLACES */}
        {/* ⭐ Daftar bisa berisi sampai ~20 hasil (bukan cuma 5 lagi),
            diurutkan dari yang PALING DEKAT ke lokasi Anda. Area ini bisa
            di-scroll (maxHeight dibatasi biar gak makan seluruh layar). */}
        {places.length > 0 && (
          <View
            style={[
              styles.resultContainer,
              { maxHeight: isMobile ? 320 : 420 },
            ]}
          >
            <ScrollView
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={true}
            >
              {places.map((item) => (
                <TouchableOpacity
                  key={item.place_id}
                  style={[styles.resultItem, isMobile && { paddingHorizontal: 14, paddingVertical: 12 }]}
                  onPress={() => handleSelectPlace(item)}
                >
                  <Text style={styles.resultTitle}>📍 {item.name}</Text>
                  <Text style={styles.resultAddress}>
                    {item.formatted_address}
                  </Text>

                  {/* ⭐ JARAK DARI LOKASI USER SEKARANG */}
                  {item.distanceMeters != null && (
                    <Text style={styles.resultDistance}>
                      📏 {formatDistance(item.distanceMeters)} dari lokasi Anda
                    </Text>
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* PESAN JIKA TIDAK ADA HASIL */}
        {!loading && keyword.trim().length >= 2 && places.length === 0 && (
          <Text style={styles.noResultText}>
            Tidak ada lokasi ditemukan. Coba kata kunci lain.
          </Text>
        )}
      </View>

      {/* MAP */}
      <View
        style={[
          styles.mapCard,
          isMobile && { padding: 14, marginBottom: 12, borderRadius: 20 },
        ]}
      >
        <Text style={[styles.mapTitle, isMobile && { fontSize: 15 }]}>
          {markersForMap.length > 0
            ? `🗺️ Hasil Pencarian (${markersForMap.length}) — tap pin buat pilih`
            : "🗺️ Lokasi Customer"}
        </Text>
        <View
          style={[
            styles.mapContainer,
            { height: isSmallMobile ? 240 : isMobile ? 280 : 350 },
          ]}
        >
          <Map
            lat={lat}
            lng={lng}
            refreshTrigger={mapRefreshTrigger}
            markers={markersForMap}
            onMarkerPress={handleMarkerPress}
          />
        </View>
      </View>

      {/* DETAIL LOKASI TERPILIH */}
      {selectedLocation && (
        <View
          style={[
            styles.detailCard,
            isMobile && { padding: 14, marginBottom: 12, borderRadius: 20 },
          ]}
        >
          <Text style={styles.detailTitle}>Customer Terpilih</Text>
          <Text style={styles.locationName}>{selectedLocation.name}</Text>
          <Text style={styles.locationAddress}>{selectedLocation.address}</Text>
          <Text style={styles.latitude}>Latitude : {selectedLocation.lat}</Text>
          <Text style={styles.longitude}>
            Longitude : {selectedLocation.lng}
          </Text>
        </View>
      )}

      {/* BUTTON */}
      <TouchableOpacity
        style={[styles.button, isMobile && { paddingVertical: 14 }]}
        onPress={handleChooseLocation}
      >
        <Text style={styles.buttonText}>Pilih Lokasi Ini</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ================= STYLES =================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 20,
    paddingTop: 60,
  },
  heroCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 24,
    marginBottom: 18,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#B8860B",
  },
  heroSubtitle: {
    marginTop: 8,
    color: "#6B7280",
    fontSize: 14,
  },
  searchCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 20,
    marginBottom: 18,
  },
  label: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 10,
  },
  searchInput: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 16,
    fontSize: 15,
  },
  resultContainer: {
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  resultItem: {
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  resultTitle: {
    fontWeight: "700",
    color: "#111827",
    fontSize: 15,
  },
  resultAddress: {
    marginTop: 6,
    color: "#6B7280",
    fontSize: 13,
  },
  resultDistance: {
    marginTop: 6,
    color: "#0F766E",
    fontSize: 12,
    fontWeight: "700",
  },
  noResultText: {
    marginTop: 12,
    textAlign: "center",
    color: "#EF4444",
    fontSize: 13,
  },
  mapCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 20,
    marginBottom: 18,
  },
  mapTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 14,
  },
  mapContainer: {
    height: 350,
    borderRadius: 22,
    overflow: "hidden",
  },
  detailCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 20,
    marginBottom: 18,
  },
  detailTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 12,
  },
  locationName: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
  },
  locationAddress: {
    marginTop: 8,
    color: "#6B7280",
    lineHeight: 22,
  },
  latitude: {
    marginTop: 12,
    color: "#f91a1a",
    fontWeight: "700",
  },
  longitude: {
    marginTop: 6,
    color: "#ffa238",
    fontWeight: "700",
  },
  button: {
    backgroundColor: "#0F766E",
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: 40,
    shadowColor: "#0F766E",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
});
