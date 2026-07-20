// ================= IMPORT =================
import Header from "@/components/ui/Header";
import { Env } from "@/config/env";

import AsyncStorage from "@react-native-async-storage/async-storage";

import { useLocalSearchParams } from "expo-router";

import React, { useEffect, useState } from "react";

import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

import { Video } from "expo-av";

import { Feather } from "@expo/vector-icons";

// ================= HELPER =================
const renderSafeText = (value: any): string => {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "string" || typeof value === "number")
    return String(value);
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  if (Array.isArray(value))
    return value.map((item) => renderSafeText(item)).join(", ");
  if (typeof value === "object") {
    if (value.name) return String(value.name);
    if (value.title) return String(value.title);
    return "-";
  }
  return String(value);
};

const isValidUrl = (url: string) => {
  return url?.startsWith("http") || url?.startsWith("data:image") || url?.startsWith("data:video") || url?.startsWith("blob:");
};

// ⭐ CEK APAKAH URL ITU VIDEO (backend nyimpen video mp4 nyempil di array "photos",
// jadi kita deteksi dari ekstensi filenya biar gak dirender pakai <Image>)
const VIDEO_EXTENSIONS = ["mp4", "mov", "webm", "m4v", "avi", "3gp"];
const isVideoUrl = (url: string) => {
  if (!url) return false;
  const clean = url.split("?")[0].split("#")[0];
  const match = clean.match(/\.([a-zA-Z0-9]+)$/);
  const ext = match ? match[1].toLowerCase() : "";
  return url.startsWith("data:video") || VIDEO_EXTENSIONS.includes(ext);
};

const formatDate = (date?: string) => {
  if (!date) return "-";
  const parsedDate = new Date(date);
  if (isNaN(parsedDate.getTime())) return "-";
  return parsedDate.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

const formatTime = (date?: string) => {
  if (!date) return "-";
  const parsedDate = new Date(date);
  if (isNaN(parsedDate.getTime())) return "-";
  return parsedDate.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatDuration = (minutes?: number) => {
  if (!minutes) return "0 menit";
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  if (hour > 0) return `${hour} jam ${minute} menit`;
  return `${minute} menit`;
};

// ================= COMPONENT =================
export default function PreviewKunjungan() {
  const { width } = useWindowDimensions();
  const { visit_id } = useLocalSearchParams();
  const isMobile = width < 768;

  // ⭐ UI/UX HP: grid foto dokumentasi max 3 kolom sejajar di HP biar gak
  // kepanjangan ke bawah. Ukuran dihitung dinamis dari lebar layar dikurangi
  // semua padding card yang membungkusnya (card + documentationCard) supaya
  // pas 3 kolom tanpa kepotong/overflow.
  const PHOTO_GAP = 8;
  const PHOTO_COLUMNS = 3;
  const scrollPadding = isMobile ? 10 : 16; // paddingHorizontal ScrollView
  const outerCardPadding = isMobile ? 16 : 24;
  const docCardPadding = isMobile ? 14 : 20;
  const photoGridWidth =
    width - scrollPadding * 2 - outerCardPadding * 2 - docCardPadding * 2;
  const mobilePhotoSize = isMobile
    ? Math.floor(
        (photoGridWidth - PHOTO_GAP * (PHOTO_COLUMNS - 1)) / PHOTO_COLUMNS,
      )
    : null;

  const [loading, setLoading] = useState(true);
  const [visit, setVisit] = useState<any>(null);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [selectedImage, setSelectedImage] = useState("");

  console.log("🔵 PREVIEW PAGE - visit_id:", visit_id);

  const openPreview = (image: string) => {
    setSelectedImage(image);
    setPreviewVisible(true);
  };

  // ================= FETCH DATA =================
  const fetchVisitDetail = async () => {
    try {
      setLoading(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        console.log("❌ Token tidak ditemukan");
        return;
      }

      if (!visit_id) {
        console.log("❌ visit_id tidak ada");
        return;
      }

      const response = await fetch(
        `${Env.API_BASE_URL}/api/visit/${visit_id}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        },
      );

      const result = await response.json();
      console.log("🔵 PREVIEW RESPONSE:", result);

      if (result.status === "success") {
        setVisit(result.data);
      } else {
        console.log("❌ Gagal ambil data:", result.message);
      }
    } catch (error) {
      console.log("ERROR DETAIL VISIT:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visit_id) {
      fetchVisitDetail();
    } else {
      console.log("❌ Tidak ada visit_id");
      setLoading(false);
    }
  }, [visit_id]);

  // ================= LOADING =================
  if (loading) {
    return (
      <View style={{ flex: 1 }}>
        <Header />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#C9992E" />
          <Text style={styles.loadingText}>Memuat detail kunjungan...</Text>
        </View>
      </View>
    );
  }

  if (!visit) {
    return (
      <View style={{ flex: 1 }}>
        <Header />
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Data kunjungan tidak ditemukan</Text>
        </View>
      </View>
    );
  }

  // ================= DATA FOTO =================
  const checkinPhoto = visit.checkin?.photo_url
    ? isValidUrl(visit.checkin.photo_url)
      ? visit.checkin.photo_url
      : `data:image/jpeg;base64,${visit.checkin.photo_url}`
    : "https://picsum.photos/600/600";

  const checkoutPhoto = visit.checkout?.photo_url
    ? isValidUrl(visit.checkout.photo_url)
      ? visit.checkout.photo_url
      : `data:image/jpeg;base64,${visit.checkout.photo_url}`
    : checkinPhoto;

  // ⭐ Array "photos" dari backend isinya campur foto + video (video mp4 nyempil
  // di situ juga karena backend belum punya field "videos" terpisah). Jadi kita
  // pisahin dulu di sini berdasarkan ekstensi filenya sebelum dirender.
  const rawReportMedia = Array.isArray(visit.report?.photos)
    ? visit.report.photos
    : [];

  const reportPhotos = rawReportMedia
    .filter((item: string) => !isVideoUrl(item))
    .map((photo: string) =>
      isValidUrl(photo) ? photo : `data:image/jpeg;base64,${photo}`,
    );

  const reportVideosFromPhotos = rawReportMedia.filter((item: string) =>
    isVideoUrl(item),
  );

  const reportVideosField = Array.isArray(visit.report?.videos)
    ? visit.report.videos
    : [];

  const reportVideos = [...reportVideosField, ...reportVideosFromPhotos].map(
    (video: string) => (isValidUrl(video) ? video : video),
  );

  // ================= UI =================
  return (
    <View style={{ flex: 1 }}>
      <Header />

      <Modal visible={previewVisible} transparent animationType="fade">
        <View style={styles.modalContainer}>
          <Pressable
            style={styles.modalClose}
            onPress={() => setPreviewVisible(false)}
          >
            <Text style={styles.modalCloseText}>✕ Tutup</Text>
          </Pressable>
          <Image
            source={{ uri: selectedImage }}
            style={styles.previewImage}
            resizeMode="contain"
          />
        </View>
      </Modal>

      <ScrollView
        style={{
          marginLeft: width >= 1024 ? 260 : 0,
          backgroundColor: "#F3F4F6",
        }}
        contentContainerStyle={{
          paddingTop: width < 380 ? 18 : width < 768 ? 50 : 5,
          paddingBottom: isMobile ? 60 : 120,
          paddingHorizontal: width < 768 ? 10 : 16,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ width: "100%", maxWidth: 1100, alignSelf: "center" }}>
          {/* ================= HEADER ================= */}
          <View
            style={[
              styles.headerCard,
              isMobile && {
                padding: 16,
                marginBottom: 10,
                borderRadius: 22,
              },
            ]}
          >
            <View>
              <Text style={styles.headerTitle}>✅ Detail Histori Kunjungan</Text>
              <Text style={styles.headerSubtitle}>
                Detail aktivitas kunjungan teknisi
              </Text>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: "#DCFCE7" }]}>
              <Text style={[styles.statusText, { color: "#15803D" }]}>
                Kunjungan Selesai
              </Text>
            </View>
          </View>

          {/* ================= CARD UTAMA ================= */}
          <View
            style={[
              styles.card,
              isMobile && { padding: 16, borderRadius: 20 },
            ]}
          >
            <Text style={styles.label}>Nama Klinik</Text>
            <Text style={styles.clinicName}>{renderSafeText(visit.title)}</Text>
            <View style={styles.locationRow}>
              <Text style={styles.location}>
                <Feather name="map-pin" size={13} color="#16A34A" />{" "}
                {renderSafeText(visit.location?.name)}
              </Text>
              {/* ⭐ Dipindah dari bagian "Dokumentasi Kunjungan" (di bawah)
                  ke sini per request: badge "Status Report" sekarang
                  nempel di bawah nama lokasi, gak usah scroll jauh lagi. */}
              {visit.report && (
                <View style={styles.statusReportBox}>
                  <Text style={styles.statusReportText}>
                    <Feather name="bookmark" size={12} color="#15803D" />{" "}
                    {renderSafeText(visit.report.status)}
                  </Text>
                </View>
              )}
            </View>

            {/* ================= INFO GRID ================= */}
            {/* ⭐ UI/UX HP: urutan diganti jadi Tanggal+Durasi sebaris,
                lalu Check-In+Check-Out sebaris (kiri-kanan) biar dempet
                dan gak makan banyak scroll ke bawah kayak sebelumnya. */}
            <View
              style={[
                styles.infoGrid,
                isMobile && { marginTop: 16, gap: 8 },
              ]}
            >
              <View style={[styles.infoBox, isMobile && styles.infoBoxHalf]}>
                <Text style={styles.infoLabel}>
                  📅 Tanggal
                </Text>
                <Text style={styles.infoValue}>{formatDate(visit.date)}</Text>
              </View>
              <View style={[styles.infoBox, isMobile && styles.infoBoxHalf]}>
                <Text style={styles.infoLabel}>
                  🕐 Durasi Visit
                </Text>
                <Text style={styles.infoValue}>
                  {formatDuration(visit.checkout?.duration_minutes)}
                </Text>
              </View>
              <View style={[styles.infoBox, isMobile && styles.infoBoxHalf]}>
                <Text style={styles.infoLabel}>
                  <Feather name="log-in" size={11} color="#16A34A" /> Jam Check-In
                </Text>
                <Text style={styles.infoValue}>
                  {formatTime(visit.checkin?.checkin_at)}
                </Text>
              </View>
              <View style={[styles.infoBox, isMobile && styles.infoBoxHalf]}>
                <Text style={styles.infoLabel}>
                  <Feather name="log-out" size={11} color="#DC2626" /> Jam Check-Out
                </Text>
                <Text style={styles.infoValue}>
                  {formatTime(visit.checkout?.checkout_at)}
                </Text>
              </View>
            </View>

            {/* ================= MEETING WITH (FIX: ambil .name) ================= */}
            {visit.report?.meeting_with && (
              <View style={{ marginTop: isMobile ? 16 : 30 }}>
                <Text style={styles.label}>Meeting With</Text>
                <Text style={styles.picName}>
                  {renderSafeText(
                    visit.report.meeting_with?.name ||
                      visit.report.meeting_with,
                  )}
                </Text>
              </View>
            )}

            {/* ================= SELFIE CHECK-IN ================= */}
            {visit.checkin && (
              <View
                style={[styles.sectionCard, isMobile && { marginTop: 16 }]}
              >
                <Text
                  style={[styles.sectionTitle, isMobile && { fontSize: 16, marginBottom: 10 }]}
                >
                  <Feather name="camera" size={17} color="#111827" /> Selfie Check-In Teknisi
                </Text>
                <TouchableOpacity onPress={() => openPreview(checkinPhoto)}>
                  <Image
                    source={{ uri: checkinPhoto }}
                    style={[
                      styles.selfieImage,
                      isMobile && { width: 140, height: 140, borderRadius: 18 },
                    ]}
                  />
                </TouchableOpacity>
                <View
                  style={[styles.locationBox, isMobile && { marginTop: 10, padding: 12, borderRadius: 16 }]}
                >
                  <Text style={styles.locationTitle}>
                    <Feather name="map-pin" size={13} color="#111827" /> Lokasi Check-In
                  </Text>
                  <Text style={styles.locationText}>
                    Latitude: {renderSafeText(visit.checkin.location?.latitude)}
                  </Text>
                  <Text style={styles.locationText}>
                    Longitude:{" "}
                    {renderSafeText(visit.checkin.location?.longitude)}
                  </Text>
                  <Text style={styles.locationText}>
                    Radius:{" "}
                    {renderSafeText(visit.checkin.distance_from_target || 0)}m
                  </Text>
                </View>
              </View>
            )}

            {/* ================= DOKUMENTASI ================= */}
            {visit.report && (
              <View
                style={[
                  styles.documentationCard,
                  isMobile && { marginTop: 16, padding: 14, borderRadius: 18 },
                ]}
              >
                <Text
                  style={[styles.documentationTitle, isMobile && { fontSize: 16, marginBottom: 10 }]}
                >
                  <Feather name="image" size={17} color="#111827" /> Dokumentasi Kunjungan
                </Text>
                {reportPhotos.length > 0 ? (
                  <View style={[styles.imageGrid, isMobile && { gap: PHOTO_GAP }]}>
                    {reportPhotos.map((img: string, index: number) => (
                      <TouchableOpacity
                        key={index}
                        onPress={() => openPreview(img)}
                      >
                        <Image
                          source={{ uri: img }}
                          style={[
                            styles.documentationImage,
                            isMobile &&
                              mobilePhotoSize && {
                                width: mobilePhotoSize,
                                height: mobilePhotoSize,
                              },
                          ]}
                        />
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.emptyText}>
                    Belum ada dokumentasi foto
                  </Text>
                )}

                {/* ================= VIDEO DOKUMENTASI ================= */}
                {reportVideos.length > 0 && (
                  <View style={{ marginTop: isMobile ? 10 : 16 }}>
                    <Text
                      style={[styles.noteTitle, isMobile && { fontSize: 14, marginBottom: 8 }]}
                    >
                      <Feather name="video" size={15} color="#111827" /> Video Dokumentasi
                    </Text>
                    <View style={[styles.imageGrid, isMobile && { gap: PHOTO_GAP }]}>
                      {reportVideos.map((videoUrl: string, index: number) => (
                        <View key={`video-${index}`} style={styles.videoWrapper}>
                          {Platform.OS === "web" ? (
                            <video
                              src={videoUrl}
                              controls
                              style={{
                                width: Platform.OS === "web" ? 240 : 200,
                                height: 160,
                                borderRadius: 16,
                                backgroundColor: "#000",
                                objectFit: "cover",
                              }}
                            />
                          ) : (
                            <Video
                              source={{ uri: videoUrl }}
                              style={[
                                styles.documentationVideo,
                                isMobile && { width: 150, height: 120 },
                              ]}
                              useNativeControls
                              isLooping={false}
                            />
                          )}
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                <View style={{ marginTop: isMobile ? 14 : 24 }}>
                  <Text
                    style={[styles.noteTitle, isMobile && { fontSize: 14, marginBottom: 8 }]}
                  >
                    <Feather name="edit-3" size={15} color="#111827" /> Catatan Teknisi
                  </Text>
                  <View style={[styles.noteBox, isMobile && { padding: 12, borderRadius: 14 }]}>
                    <Text style={styles.noteText}>
                      {renderSafeText(visit.report.notes)}
                    </Text>
                  </View>
                </View>

              </View>
            )}

            {/* ================= SELFIE CHECK-OUT ================= */}
            {visit.checkout && (
              <View
                style={[styles.checkoutCard, isMobile && { marginTop: 16 }]}
              >
                <Text
                  style={[styles.checkoutTitle, isMobile && { fontSize: 16, marginBottom: 10 }]}
                >
                  <Feather name="camera" size={17} color="#111827" /> Selfie Check-Out
                </Text>
                <TouchableOpacity onPress={() => openPreview(checkoutPhoto)}>
                  <Image
                    source={{ uri: checkoutPhoto }}
                    style={[
                      styles.selfieImage,
                      isMobile && { width: 140, height: 140, borderRadius: 18 },
                    ]}
                  />
                </TouchableOpacity>
                <View
                  style={[styles.locationBox, isMobile && { marginTop: 10, padding: 12, borderRadius: 16 }]}
                >
                  <Text style={styles.locationTitle}>
                    <Feather name="map-pin" size={13} color="#111827" /> Lokasi Check-Out
                  </Text>
                  <Text style={styles.locationText}>
                    Latitude:{" "}
                    {renderSafeText(visit.checkout.location?.latitude)}
                  </Text>
                  <Text style={styles.locationText}>
                    Longitude:{" "}
                    {renderSafeText(visit.checkout.location?.longitude)}
                  </Text>
                  <Text style={styles.locationText}>
                    Radius:{" "}
                    {renderSafeText(visit.checkout.distance_from_target || 0)}m
                  </Text>
                </View>
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

// ================= STYLES =================
const styles = StyleSheet.create({
  // ================= LOADING =================
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 15,
    color: "#64748B",
  },

  // ================= HEADER CARD =================
  headerCard: {
    backgroundColor: "#FFF",
    borderRadius: 30,
    padding: 24,
    marginBottom: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
  },
  headerTitle: {
    fontSize: Platform.OS === "web" ? 24 : 20,
    fontWeight: "bold",
    color: "#C9992E",
  },
  headerSubtitle: {
    marginTop: 6,
    color: "#666",
    fontSize: 14,
  },
  statusBadge: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 30,
  },
  statusText: {
    fontWeight: "bold",
    fontSize: 13,
  },

  // ================= MAIN CARD =================
  card: {
    backgroundColor: "#FFF",
    borderRadius: 28,
    padding: 24,
  },
  label: {
    color: "#888",
    fontSize: 14,
    marginBottom: 6,
  },
  clinicName: {
    fontSize: Platform.OS === "web" ? 24 : 20,
    fontWeight: "bold",
    color: "#111",
  },
  location: {
    fontSize: 16,
    color: "#16A34A",
    fontWeight: "600",
  },
  locationRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },

  // ================= INFO GRID =================
  infoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 24,
  },
  infoBox: {
    backgroundColor: "#F7F7F7",
    padding: 16,
    borderRadius: 20,
    flex: 1,
    minWidth: Platform.OS === "web" ? 180 : "100%",
  },
  // ⭐ UI/UX HP: 2 kolom kiri-kanan (dipakai buat pasangan Tanggal+Durasi
  // dan Check-In+Check-Out) biar gak numpuk 4 baris ke bawah.
  infoBoxHalf: {
    minWidth: "47%",
    flexBasis: "47%",
    padding: 12,
  },
  infoLabel: {
    color: "#666",
    fontSize: 13,
    marginBottom: 6,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#111",
  },

  // ================= PIC =================
  picName: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#111",
    marginTop: 4,
  },

  // ================= SELFIE =================
  sectionCard: {
    marginTop: 28,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#111",
    marginBottom: 16,
  },
  selfieImage: {
    width: 200,
    height: 200,
    borderRadius: 24,
    backgroundColor: "#EEE",
  },
  locationBox: {
    marginTop: 16,
    backgroundColor: "#F8FAFC",
    padding: 16,
    borderRadius: 20,
  },
  locationTitle: {
    fontSize: 15,
    fontWeight: "bold",
    marginBottom: 10,
    color: "#111",
  },
  locationText: {
    color: "#444",
    fontSize: 13,
    marginBottom: 4,
  },

  // ================= DOKUMENTASI =================
  documentationCard: {
    marginTop: 28,
    backgroundColor: "#FAFAFA",
    borderRadius: 24,
    padding: 20,
  },
  documentationTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#111",
    marginBottom: 16,
  },
  imageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  documentationImage: {
    width: Platform.OS === "web" ? 160 : 120,
    height: Platform.OS === "web" ? 120 : 100,
    borderRadius: 16,
    backgroundColor: "#EEE",
  },
  videoWrapper: {
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#000",
  },
  documentationVideo: {
    width: 200,
    height: 160,
    borderRadius: 16,
    backgroundColor: "#000",
  },
  emptyText: {
    color: "#888",
    fontSize: 14,
  },
  noteTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 12,
    color: "#111",
  },
  noteBox: {
    backgroundColor: "#FFF4DE",
    padding: 16,
    borderRadius: 18,
  },
  noteText: {
    color: "#A16207",
    fontSize: 14,
    lineHeight: 22,
  },
  statusReportBox: {
    backgroundColor: "#DCFCE7",
    padding: 14,
    borderRadius: 16,
  },
  statusReportText: {
    color: "#15803D",
    fontWeight: "bold",
    fontSize: 14,
  },

  // ================= CHECKOUT =================
  checkoutCard: {
    marginTop: 28,
  },
  checkoutTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#111",
    marginBottom: 16,
  },

  // ================= MODAL =================
  modalContainer: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.95)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  previewImage: {
    width: "100%",
    height: "85%",
  },
  modalClose: {
    position: "absolute",
    top: 50,
    right: 20,
    zIndex: 99,
    backgroundColor: "#FFF",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  modalCloseText: {
    fontWeight: "bold",
    color: "#111",
  },
});
