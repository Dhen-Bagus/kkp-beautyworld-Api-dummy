// ================= IMPORT =================
import Header from "@/components/ui/Header";
import { Env } from "@/config/env";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import React, { useEffect, useRef, useState } from "react";

import {
  Alert,
  Animated,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

// ================= IMPORT VIDEO UNTUK MOBILE =================
import { Video } from "expo-av";

import { Feather } from "@expo/vector-icons";

// ================= TYPES =================
type ReportResponse = {
  status: string;
  status_code: number;
  message: string;
  data: {
    visit_id: number;
    status: string;
    photo_urls: string[];
  };
};

// ================= SHAKE HOOK =================
function useShake() {
  const anim = useRef(new Animated.Value(0)).current;

  const shake = () => {
    anim.setValue(0);
    Animated.sequence([
      Animated.timing(anim, {
        toValue: 10,
        duration: 60,
        useNativeDriver: true,
      }),
      Animated.timing(anim, {
        toValue: -10,
        duration: 60,
        useNativeDriver: true,
      }),
      Animated.timing(anim, {
        toValue: 8,
        duration: 60,
        useNativeDriver: true,
      }),
      Animated.timing(anim, {
        toValue: -8,
        duration: 60,
        useNativeDriver: true,
      }),
      Animated.timing(anim, {
        toValue: 5,
        duration: 60,
        useNativeDriver: true,
      }),
      Animated.timing(anim, {
        toValue: 0,
        duration: 60,
        useNativeDriver: true,
      }),
    ]).start();
  };

  return { anim, shake };
}

// ================= COMPONENT =================
export default function LaporanKerja() {
  const { width } = useWindowDimensions();

  // ================= STATE =================
  const [hasilKunjungan, setHasilKunjungan] = useState("");
  const [meetingWith, setMeetingWith] = useState("");
  const [mediaList, setMediaList] = useState<any[]>([]);
  const [previewMedia, setPreviewMedia] = useState<any>(null);
  const [videoDurations, setVideoDurations] = useState<{
    [uri: string]: number;
  }>({});
  const [sentUris, setSentUris] = useState<Set<string>>(new Set());

  const [errorMeeting, setErrorMeeting] = useState(false);
  const [errorHasil, setErrorHasil] = useState(false);
  const [errorMedia, setErrorMedia] = useState(false);

  // ================= API STATE =================
  const [loading, setLoading] = useState(false);
  const [visitId, setVisitId] = useState<string | null>(null);
  const [visitData, setVisitData] = useState<any>({
    visit_id: null,
    title: "-",
    date: "-",
    status: "-",
    location: { name: "-" },
  });

  // ================= SHAKE ANIMATIONS =================
  const shakeMeeting = useShake();
  const shakeHasil = useShake();
  const shakeMedia = useShake();

  // ================= WEB CAMERA =================
  const videoRef = useRef<any>(null);
  const canvasRef = useRef<any>(null);
  const mediaRecorderRef = useRef<any>(null);
  const chunksRef = useRef<any[]>([]);
  const [isRecording, setIsRecording] = useState(false);

  // ================= LOAD VISIT DATA =================
  useEffect(() => {
    const loadVisitData = async () => {
      try {
        const activeVisit = await AsyncStorage.getItem("activeVisit");
        if (activeVisit) {
          const parsed = JSON.parse(activeVisit);
          setVisitId(parsed.visit_id || parsed.id);
          setVisitData({
            visit_id: parsed.visit_id || parsed.id,
            title: parsed.title || parsed.clinic || "-",
            date: parsed.date || new Date().toISOString().slice(0, 10),
            status: parsed.status || "On Progress",
            location: { name: parsed.clinic || parsed.location?.name || "-" },
          });
        }
      } catch (error) {
        console.log("Load visit error:", error);
      }
    };
    loadVisitData();
  }, []);

  // ================= FORMAT DURASI VIDEO (mm:ss) =================
  const formatDuration = (seconds: number) => {
    if (!seconds || !isFinite(seconds)) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // ================= START CAMERA WEB =================
  const startWebCamera = async (mode: "photo" | "video") => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: mode === "video",
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }

      if (mode === "video") {
        chunksRef.current = [];

        // ⭐ COMPRESS: batasi bitrate + prioritas MP4 biar kompatibel sama backend
        let mediaRecorder: MediaRecorder;
        const mimeTypes = [
          "video/mp4;codecs=avc1",
          "video/mp4",
          "video/webm;codecs=vp8",
          "video/webm",
        ];
        const supportedMime = mimeTypes.find((m) =>
          MediaRecorder.isTypeSupported(m),
        );
        try {
          mediaRecorder = new MediaRecorder(stream, {
            ...(supportedMime ? { mimeType: supportedMime } : {}),
            videoBitsPerSecond: 1_000_000,
          });
        } catch (e) {
          mediaRecorder = new MediaRecorder(stream);
        }
        mediaRecorderRef.current = mediaRecorder;

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunksRef.current.push(event.data);
        };

        mediaRecorder.onstop = () => {
          const recordedMime = mediaRecorder.mimeType || "video/mp4";
          const blob = new Blob(chunksRef.current, { type: recordedMime });

          if (blob.size > 50 * 1024 * 1024) {
            Alert.alert("Video terlalu besar", "Ukuran video maksimal 50MB");
            return;
          }

          const videoUrl = URL.createObjectURL(blob);
          setMediaList((prev) => [...prev, { uri: videoUrl, type: "video" }]);
          setErrorMedia(false);
          stream.getTracks().forEach((track) => track.stop());
        };

        mediaRecorder.start();
        setIsRecording(true);
        Alert.alert("Recording", "Perekaman video dimulai");
      }
    } catch (err) {
      Alert.alert("Error", "Tidak bisa akses kamera");
    }
  };

  // ================= STOP VIDEO =================
  const stopVideoRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      Alert.alert("Berhasil", "Video berhasil direkam");
    }
  };

  // ================= FOTO MOBILE =================
  const handleFotoMobile = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Izin kamera ditolak");
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.7,
      });

      if (!result.canceled) {
        const image = result.assets[0];
        const compressedImage = await ImageManipulator.manipulateAsync(
          image.uri,
          [{ resize: { width: 1080 } }],
          { compress: 0.5, format: ImageManipulator.SaveFormat.JPEG },
        );
        setMediaList((prev) => [
          ...prev,
          { ...compressedImage, type: "image" },
        ]);
        setErrorMedia(false);
      }
    } catch (err) {
      console.log(err);
    }
  };

  // ================= VIDEO MOBILE =================
  const handleVideoMobile = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Izin kamera ditolak");
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Videos,
        quality: 0.5,
        videoMaxDuration: 60, // batasi max 60 detik biar ukuran gak kegedean
        videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium, // iOS only
        videoExportPreset: ImagePicker.VideoExportPreset.MediumQuality, // iOS only
      });

      if (!result.canceled) {
        const video = result.assets[0];
        if (video.fileSize && video.fileSize > 50 * 1024 * 1024) {
          Alert.alert("Video terlalu besar", "Ukuran video maksimal 50MB");
          return;
        }
        setMediaList((prev) => [...prev, { ...video, type: "video" }]);
        setErrorMedia(false);
      }
    } catch (err) {
      console.log(err);
    }
  };

  // ================= FOTO WEB =================
  const captureWebPhoto = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const context = canvas.getContext("2d");
    const MAX_WIDTH = 1080;
    const scale =
      video.videoWidth > MAX_WIDTH ? MAX_WIDTH / video.videoWidth : 1;
    canvas.width = video.videoWidth * scale;
    canvas.height = video.videoHeight * scale;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const image = canvas.toDataURL("image/jpeg", 0.5);
    setMediaList((prev) => [...prev, { uri: image, type: "image" }]);
    setErrorMedia(false);

    const stream = video.srcObject;
    if (stream) stream.getTracks().forEach((track: any) => track.stop());
  };

  // ================= DELETE MEDIA =================
  const handleDeleteMedia = (index: number) => {
    const updated = [...mediaList];
    updated.splice(index, 1);
    setMediaList(updated);
  };

  // ================= KONVERSI GAMBAR KE BASE64 =================
  const convertToBase64 = async (uri: string): Promise<string> => {
    if (uri.startsWith("data:image")) return uri;

    try {
      const response = await fetch(uri);
      const blob = await response.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.log("Convert error:", error);
      throw new Error("Gagal konversi gambar");
    }
  };

  // ================= AMBIL EKSTENSI FILE VIDEO =================
  const getVideoExtension = (uri: string) => {
    if (Platform.OS === "web") {
      // cek dari blob type, default mp4
      return uri.startsWith("blob:") ? "mp4" : "webm";
    }
    const match = uri.split("?")[0].match(/\.([a-zA-Z0-9]+)$/);
    return match ? match[1] : "mp4";
  };

  // ================= KIRIM LAPORAN =================
  const handleKirim = async () => {
    let valid = true;

    if (!meetingWith.trim()) {
      setErrorMeeting(true);
      shakeMeeting.shake();
      valid = false;
    } else {
      setErrorMeeting(false);
    }

    if (!hasilKunjungan.trim()) {
      setErrorHasil(true);
      shakeHasil.shake();
      valid = false;
    } else {
      setErrorHasil(false);
    }

    if (mediaList.length === 0) {
      setErrorMedia(true);
      shakeMedia.shake();
      valid = false;
    } else {
      setErrorMedia(false);
    }

    if (!valid) return;

    if (!visitId) {
      Alert.alert("Error", "ID Kunjungan tidak ditemukan");
      return;
    }

    try {
      setLoading(true);

      const token = await AsyncStorage.getItem("token");
      if (!token) {
        Alert.alert("Error", "Token tidak ditemukan");
        router.replace("/login");
        return;
      }

      // ⭐ ANTI DUPLIKAT: filter hanya media BARU yang belum pernah terkirim
      const newPhotos = mediaList.filter(
        (m) => m.type === "image" && !sentUris.has(m.uri),
      );
      const newVideos = mediaList.filter(
        (m) => m.type === "video" && !sentUris.has(m.uri),
      );

      if (newPhotos.length === 0 && newVideos.length === 0) {
        // ⭐ FIX: Sebelumnya ini cuma nampilin alert "Sudah Terkirim" terus
        // berhenti (return) tanpa lanjut kemana-mana — jadi kalau user balik
        // ke halaman ini TANPA nambah foto/video baru, tombol "Kirim Laporan"
        // kelihatan kayak gak berfungsi sama sekali.
        //
        // Padahal semua dokumentasi yang ada emang udah sukses terkirim
        // sebelumnya (makanya semua URI-nya ada di sentUris). Jadi gak perlu
        // kirim ulang ke API — backend juga mewajibkan minimal 1 file foto
        // di tiap request (lihat validasi "Foto wajib diupload"), jadi kalau
        // dipaksa kirim ulang tanpa file baru malah bakal ke-reject.
        //
        // Solusinya: anggap laporan ini valid, langsung lanjut ke halaman
        // berikutnya biar user gak macet di sini.
        setLoading(false);
        router.push("/laporan-berhasil");
        return;
      }

      // ⭐ FIX BUG "Tidak dapat terhubung ke server" DI HP (NATIVE):
      // Sebelumnya SEMUA platform (termasuk native) foto-nya di-convert
      // dulu ke base64 (convertToBase64 -> fetch(uri).blob() -> FileReader
      // readAsDataURL), lalu base64 itu di-fetch() LAGI buat dijadiin blob
      // sebelum di-append ke FormData. Itu 2x round-trip fetch + 1 string
      // base64 raksasa (~33% lebih gede dari file aslinya) yang harus
      // lewat JS<->Native bridge di Expo Go/React Native.
      //
      // Di WEB gapapa karena fetch(data:...) itu native browser API, gak
      // lewat bridge apa-apa. Tapi di NATIVE, fetch() sebuah base64 data-URI
      // yang gede (foto kamera bisa beberapa MB) sering gagal/timeout di
      // level bridge -> exception ke-catch generic -> muncul alert
      // "Tidak dapat terhubung ke server" padahal bukan masalah koneksi
      // sama sekali.
      //
      // Fix: di NATIVE, skip semua base64/blob round-trip. Langsung kasih
      // object {uri, name, type} ke FormData.append() — ini cara standar
      // React Native buat upload file, ditangani langsung sama native
      // module (gak lewat JS bridge buat data filenya).
      const photoBase64List: string[] = [];
      if (Platform.OS === "web") {
        for (const media of newPhotos) {
          const base64 = await convertToBase64(media.uri);
          photoBase64List.push(base64);
        }
      }

      const now = new Date();
      const timezoneOffset = -now.getTimezoneOffset();
      const timezoneSign = timezoneOffset >= 0 ? "+" : "-";
      const timezoneHours = Math.abs(Math.floor(timezoneOffset / 60));
      const timezoneMinutes = Math.abs(timezoneOffset % 60);
      const timezoneString = `${timezoneSign}${String(timezoneHours).padStart(2, "0")}:${String(timezoneMinutes).padStart(2, "0")}`;
      const reportAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}T${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}${timezoneString}`;

      const formData = new FormData();
      formData.append("report_at", reportAt);
      formData.append("meeting_with", meetingWith);
      formData.append("report_notes", hasilKunjungan);

      if (Platform.OS === "web") {
        for (let i = 0; i < photoBase64List.length; i++) {
          const base64 = photoBase64List[i];
          const blob = await (await fetch(base64)).blob();
          formData.append("photos[]", blob, `photo_${Date.now()}_${i}.jpg`);
        }
      } else {
        // ⭐ NATIVE: langsung pakai uri asli, gak usah base64/blob sama sekali
        for (let i = 0; i < newPhotos.length; i++) {
          const media = newPhotos[i];
          formData.append("photos[]", {
            uri: media.uri,
            name: `photo_${Date.now()}_${i}.jpg`,
            type: "image/jpeg",
          } as any);
        }
      }

      // ⭐ Upload video yang baru juga
      // NOTE: API cuma kenal parameter "photos[]" (belum ada parameter "videos[]"
      // di backend), jadi video mp4 tetap dikirim lewat field "photos[]" biar
      // ke-attach ke laporan. Kalau backend nanti nambah parameter khusus video,
      // baris append di bawah ini yang perlu diubah.
      for (let i = 0; i < newVideos.length; i++) {
        const media = newVideos[i];
        const ext = getVideoExtension(media.uri);

        if (Platform.OS === "web") {
          const response = await fetch(media.uri);
          const blob = await response.blob();
          formData.append("photos[]", blob, `video_${Date.now()}_${i}.${ext}`);
        } else {
          // ⭐ NATIVE: sama kayak foto, langsung uri asli biar gak lewat
          // bridge JS buat data video-nya (file video jauh lebih besar
          // dari foto, jadi lebih rawan gagal kalau di-convert dulu).
          formData.append("photos[]", {
            uri: media.uri,
            name: `video_${Date.now()}_${i}.${ext}`,
            type: ext === "mov" ? "video/quicktime" : "video/mp4",
          } as any);
        }
      }

      const response = await fetch(
        `${Env.API_BASE_URL}/api/visit/${visitId}/report`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        },
      );

      const result: ReportResponse = await response.json();

      if (response.ok && result.status === "success") {
        // ================= UPDATE ACTIVE VISIT =================
        const visit = await AsyncStorage.getItem("activeVisit");
        const parsedVisit = visit ? JSON.parse(visit) : {};

        const updatedVisit = {
          ...parsedVisit,
          report_notes: hasilKunjungan,
          documentation: mediaList,
          meeting_with: meetingWith,
          report_at: reportAt,
          report_time: new Date().toISOString(),
          status: "REPORT_DONE",
          // ⭐ PASTIKAN CHECKIN_AT TETAP ADA
          checkin_at: parsedVisit.checkin_at || parsedVisit.checkin_time,
          checkin_time: parsedVisit.checkin_time || parsedVisit.checkin_at,
        };

        await AsyncStorage.setItem("activeVisit", JSON.stringify(updatedVisit));
        await AsyncStorage.setItem("lastReport", JSON.stringify(result.data));

        // ⭐ SIMPAN WAKTU KIRIM LAPORAN
        await AsyncStorage.setItem(
          "reportSubmitTime",
          new Date().toISOString(),
        );

        console.log("✅ LAPORAN BERHASIL - ACTIVE VISIT:", updatedVisit);

        // ⭐ ANTI DUPLIKAT: tandai semua media yang sudah terkirim
        setSentUris((prev) => {
          const updated = new Set(prev);
          mediaList.forEach((m) => updated.add(m.uri));
          return updated;
        });

        Alert.alert("Berhasil", "Laporan kunjungan berhasil dikirim");
        router.push("/laporan-berhasil");
      } else {
        Alert.alert("Gagal", result.message || "Gagal mengirim laporan");
      }
    } catch (error) {
      console.log("Report error:", error);
      Alert.alert("Error", "Tidak dapat terhubung ke server");
    } finally {
      setLoading(false);
    }
  };

  // ================= UI =================
  // ⭐ UX FIX: form ini (Meeting With, Hasil Kunjungan) sebelumnya gak
  // dibungkus KeyboardAvoidingView — di iOS keyboard bisa nutupin input
  // yang lagi difokus karena RN gak auto-adjust layout kayak Android.
  // Dibungkus di sini biar konsisten sama login.tsx yang udah bener.
  return (
    <View style={{ flex: 1 }}>
      <Header />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 80 : 0}
      >
      <ScrollView
        style={{
          marginLeft: width >= 1024 ? 260 : 0,
          backgroundColor: "#EFEFEF",
        }}
        contentContainerStyle={{
          paddingTop: width < 380 ? 18 : width < 768 ? 50 : 65,
          paddingBottom: 120,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{
            paddingHorizontal: width < 768 ? 12 : 16,
            maxWidth: 1200,
            alignSelf: "center",
            width: "100%",
          }}
        >
          {/* ================= HEADER ================= */}
          <View style={styles.headerCard}>
            <Text style={styles.headerTitle}>📋 Laporan Kerja</Text>
            <Text style={styles.headerSubtitle}>
              Isi laporan kunjungan Anda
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
              <View style={styles.stepActive}>
                <Text style={styles.stepActiveText}>2</Text>
              </View>
              <View>
                <Text style={styles.stepTitle}>Laporan</Text>
                <Text style={styles.stepSubtitle}>On Progress</Text>
              </View>
            </View>
            <View style={styles.lineInactive} />
            <View style={styles.stepItem}>
              <View style={styles.stepInactive}>
                <Text style={styles.stepInactiveText}>3</Text>
              </View>
              <View>
                <Text style={styles.stepTitle}>Check-Out</Text>
                <Text style={styles.stepSubtitle}>Belum</Text>
              </View>
            </View>
          </View>

          {/* ================= CARD ================= */}
          <View style={styles.card}>
            {/* ================= LEFT SECTION ================= */}
            <View style={styles.leftSection}>
              <View style={styles.detailCard}>
                <View style={styles.detailHeader}>
                  <Text style={styles.detailTitle}>Detail Kunjungan</Text>
                  <View>
                    <View style={styles.statusBadge}>
                      <View style={styles.statusDot} />
                      <Text style={styles.statusBadgeText}>
                        {visitData?.status || "-"}
                      </Text>
                    </View>
                    <Text style={styles.dateTop}>{visitData?.date || "-"}</Text>
                  </View>
                </View>
                <View style={styles.detailItem}>
                  <Text style={styles.detailLabel}>Nama Tugas</Text>
                  <Text style={styles.detailValue}>
                    {visitData?.title || "-"}
                  </Text>
                </View>
                <View style={styles.detailDivider} />
                <Text style={styles.locationText}>
                  <Feather name="map-pin" size={13} color="#16A34A" />{" "}
                  {visitData?.location?.name || "-"}
                </Text>

                <Text style={styles.label}>Meeting with / PIC</Text>
                <Animated.View
                  style={{ transform: [{ translateX: shakeMeeting.anim }] }}
                >
                  <TextInput
                    style={[styles.input, errorMeeting && styles.inputError]}
                    placeholder="Nama Customer / PIC yang ditemui"
                    placeholderTextColor="#999"
                    value={meetingWith}
                    onChangeText={(text) => {
                      setMeetingWith(text);
                      setErrorMeeting(false);
                    }}
                  />
                  {errorMeeting && (
                    <Text style={styles.errorText}>
                      <Feather name="alert-triangle" size={12} color="#DC2626" />{" "}
                      Isi nama Customer / PIC untuk melanjutkan laporan
                    </Text>
                  )}
                </Animated.View>

                {/* ================= WEB ONLY: HASIL KUNJUNGAN ================= */}
                {Platform.OS === "web" && (
                  <>
                    <Text style={styles.label}>Hasil Kunjungan</Text>
                    <Animated.View
                      style={{ transform: [{ translateX: shakeHasil.anim }] }}
                    >
                      <TextInput
                        style={[
                          styles.input,
                          styles.textarea,
                          errorHasil && styles.inputError,
                        ]}
                        placeholder="Tulis hasil kunjungan..."
                        placeholderTextColor="#999"
                        multiline
                        value={hasilKunjungan}
                        onChangeText={(text) => {
                          setHasilKunjungan(text);
                          setErrorHasil(false);
                        }}
                      />
                      {errorHasil && (
                        <Text style={styles.errorText}>
                          <Feather name="alert-triangle" size={12} color="#DC2626" />{" "}
                          Isi hasil kunjungan untuk menyelesaikan laporan
                        </Text>
                      )}
                    </Animated.View>
                    <TouchableOpacity
                      style={[styles.button, loading && styles.buttonDisabled]}
                      onPress={handleKirim}
                      disabled={loading}
                    >
                      <Text style={styles.buttonText}>
                        {loading ? "Mengirim..." : "Kirim Laporan"}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>

            {/* ================= RIGHT SECTION ================= */}
            <View style={styles.rightSection}>
              <Text style={styles.label}>Dokumentasi</Text>
              <Animated.View
                style={{ transform: [{ translateX: shakeMedia.anim }] }}
              >
                <View
                  style={[styles.uploadBox, errorMedia && styles.uploadError]}
                >
                  <Feather name="camera" size={30} color="#6B7280" style={{ marginBottom: 4 }} />
                  <Text style={styles.uploadTitle}>Foto / Video Kunjungan</Text>
                  <Text style={styles.uploadSubtitle}>
                    Ambil langsung dari kamera
                  </Text>
                  {errorMedia && (
                    <Text
                      style={[
                        styles.errorText,
                        { textAlign: "center", marginTop: 8 },
                      ]}
                    >
                      <Feather name="alert-triangle" size={12} color="#DC2626" />{" "}
                      Tambahkan dokumentasi foto/video untuk menyelesaikan
                      laporan
                    </Text>
                  )}

                  {/* ================= WEB CAMERA ================= */}
                  {Platform.OS === "web" && (
                    <>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        style={styles.webVideo}
                      />
                      <canvas ref={canvasRef} style={styles.hiddenCanvas} />
                      <TouchableOpacity
                        style={styles.mediaButton}
                        onPress={async () => {
                          await startWebCamera("photo");
                          setTimeout(() => captureWebPhoto(), 1200);
                        }}
                      >
                        <Text style={styles.mediaButtonText}>Ambil Foto</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.mediaButton,
                          styles.mediaButtonVideo,
                          isRecording && styles.mediaButtonRecording,
                        ]}
                        onPress={() => {
                          if (isRecording) stopVideoRecording();
                          else startWebCamera("video");
                        }}
                      >
                        <Text style={styles.mediaButtonText}>
                          {isRecording ? "Stop Rekaman" : "Rekam Video"}
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}

                  {/* ================= MOBILE CAMERA ================= */}
                  {Platform.OS !== "web" && (
                    <>
                      <TouchableOpacity
                        style={styles.mediaButton}
                        onPress={handleFotoMobile}
                      >
                        <Text style={styles.mediaButtonText}>Ambil Foto</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.mediaButton, styles.mediaButtonVideo]}
                        onPress={handleVideoMobile}
                      >
                        <Text style={styles.mediaButtonText}>Rekam Video</Text>
                      </TouchableOpacity>
                    </>
                  )}

                  {/* ================= PREVIEW MEDIA ================= */}
                  {mediaList.length > 0 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={styles.previewScroll}
                      contentContainerStyle={styles.previewScrollContent}
                    >
                      {mediaList.map((item, index) => (
                        <View key={index} style={styles.previewItem}>
                          <TouchableOpacity
                            onPress={() => handleDeleteMedia(index)}
                            style={styles.deleteMediaButton}
                            activeOpacity={0.7}
                          >
                            <Text style={styles.deleteMediaText}>✕</Text>
                          </TouchableOpacity>
                          {item.type === "video" ? (
                            <TouchableOpacity
                              onPress={() => setPreviewMedia(item)}
                            >
                              {Platform.OS === "web" ? (
                                <video
                                  src={item.uri}
                                  style={styles.previewVideo}
                                  onLoadedMetadata={(e: any) => {
                                    const dur = e.target?.duration;
                                    if (dur && isFinite(dur)) {
                                      setVideoDurations((prev) => ({
                                        ...prev,
                                        [item.uri]: dur,
                                      }));
                                    }
                                  }}
                                />
                              ) : (
                                <Video
                                  source={{ uri: item.uri }}
                                  style={styles.previewVideo}
                                  useNativeControls
                                  onLoad={(status: any) => {
                                    if (status?.durationMillis) {
                                      setVideoDurations((prev) => ({
                                        ...prev,
                                        [item.uri]:
                                          status.durationMillis / 1000,
                                      }));
                                    }
                                  }}
                                />
                              )}
                              <View
                                style={styles.playIconOverlay}
                                pointerEvents="none"
                              >
                                <View style={styles.playIconTriangle} />
                              </View>
                              {videoDurations[item.uri] !== undefined && (
                                <View
                                  style={styles.durationBadge}
                                  pointerEvents="none"
                                >
                                  <Text style={styles.durationText}>
                                    {formatDuration(videoDurations[item.uri])}
                                  </Text>
                                </View>
                              )}
                            </TouchableOpacity>
                          ) : (
                            <TouchableOpacity
                              onPress={() => setPreviewMedia(item)}
                            >
                              <Image
                                source={{ uri: item.uri }}
                                style={styles.previewImage}
                              />
                            </TouchableOpacity>
                          )}
                        </View>
                      ))}
                    </ScrollView>
                  )}

                  {/* ================= MODAL PREVIEW ================= */}
                  {previewMedia && (
                    <View style={styles.previewModal}>
                      <TouchableOpacity
                        style={styles.previewOverlay}
                        onPress={() => setPreviewMedia(null)}
                      >
                        {previewMedia.type === "video" ? (
                          Platform.OS === "web" ? (
                            <video
                              src={previewMedia.uri}
                              controls
                              autoPlay
                              style={styles.modalVideo}
                            />
                          ) : (
                            <Video
                              source={{ uri: previewMedia.uri }}
                              style={styles.modalVideo}
                              useNativeControls
                              shouldPlay
                            />
                          )
                        ) : (
                          <Image
                            source={{ uri: previewMedia.uri }}
                            style={styles.fullPreview}
                            resizeMode="contain"
                          />
                        )}
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* ================= MOBILE ONLY: HASIL KUNJUNGAN + KIRIM ================= */}
                  {Platform.OS !== "web" && (
                    <>
                      <Text style={styles.label}>Hasil Kunjungan</Text>
                      <Animated.View
                        style={{
                          alignSelf: "stretch",
                          width: "100%",
                          transform: [{ translateX: shakeHasil.anim }],
                        }}
                      >
                        <TextInput
                          style={[
                            styles.input,
                            styles.textarea,
                            errorHasil && styles.inputError,
                          ]}
                          placeholder="Tulis hasil kunjungan..."
                          multiline
                          value={hasilKunjungan}
                          onChangeText={(text) => {
                            setHasilKunjungan(text);
                            setErrorHasil(false);
                          }}
                        />
                        {errorHasil && (
                          <Text style={styles.errorText}>
                            <Feather name="alert-triangle" size={12} color="#DC2626" />{" "}
                          Isi hasil kunjungan untuk menyelesaikan laporan
                          </Text>
                        )}
                      </Animated.View>
                      <TouchableOpacity
                        style={[
                          styles.button,
                          loading && styles.buttonDisabled,
                        ]}
                        onPress={handleKirim}
                        disabled={loading}
                      >
                        <Text style={styles.buttonText}>
                          {loading ? "Mengirim..." : "Kirim Laporan"}
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </Animated.View>
            </View>
          </View>

          {/* ================= INFO VISIT ID ================= */}
          {visitId && (
            <Text style={styles.visitIdInfo}>Visit ID: #{visitId}</Text>
          )}
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ================= STYLES =================
const styles = StyleSheet.create({
  // ================= HEADER CARD =================
  headerCard: {
    backgroundColor: "#FFF",
    borderRadius: 24,
    padding: 20,
    marginBottom: 18,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#C9992E",
  },
  headerSubtitle: {
    marginTop: 5,
    fontSize: 15,
    color: "#555",
  },

  // ================= STEP CONTAINER =================
  stepContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
    justifyContent: "space-between",
  },
  stepItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Platform.OS === "web" ? 10 : 5,
  },
  stepDone: {
    width: Platform.OS === "web" ? 42 : 34,
    height: Platform.OS === "web" ? 42 : 34,
    borderRadius: 30,
    backgroundColor: "#28A745",
    justifyContent: "center",
    alignItems: "center",
  },
  stepDoneText: {
    color: "#FFF",
    fontWeight: "bold",
    fontSize: Platform.OS === "web" ? 20 : 16,
  },
  stepActive: {
    width: Platform.OS === "web" ? 42 : 34,
    height: Platform.OS === "web" ? 42 : 34,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: "#C9992E",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFF",
  },
  stepActiveText: {
    color: "#C9992E",
    fontWeight: "bold",
    fontSize: Platform.OS === "web" ? 18 : 15,
  },
  stepInactive: {
    width: Platform.OS === "web" ? 42 : 34,
    height: Platform.OS === "web" ? 42 : 34,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: "#DDD",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFF",
  },
  stepInactiveText: {
    color: "#AAA",
    fontWeight: "bold",
    fontSize: Platform.OS === "web" ? 18 : 15,
  },
  stepTitle: {
    fontSize: Platform.OS === "web" ? 15 : 12,
    fontWeight: "bold",
  },
  stepSubtitle: {
    color: "#666",
    fontSize: Platform.OS === "web" ? 13 : 10,
    marginTop: 2,
  },
  lineActive: {
    flex: 1,
    height: 3,
    backgroundColor: "#28A745",
    marginHorizontal: Platform.OS === "web" ? 10 : 4,
  },
  lineInactive: {
    flex: 1,
    height: 3,
    backgroundColor: "#DDD",
    marginHorizontal: Platform.OS === "web" ? 10 : 4,
  },

  // ================= MAIN CARD =================
  card: {
    backgroundColor: "#FFF",
    borderRadius: 28,
    padding: 18,
    flexDirection: Platform.OS === "web" ? "row" : "column",
    gap: 18,
  },
  leftSection: {
    flex: 1,
  },
  rightSection: {
    flex: 1,
  },

  // ================= DETAIL CARD =================
  detailCard: {
    backgroundColor: "#FAFAFA",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "#ECECEC",
  },
  detailHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  detailTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#222",
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF5E2",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 30,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: "bold",
    color: "#B78103",
  },
  dateTop: {
    marginTop: 4,
    fontSize: 11,
    color: "#a52f1a",
    textAlign: "right",
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 20,
    backgroundColor: "#F4B400",
    marginRight: 6,
  },
  detailItem: {
    marginVertical: 2,
  },
  detailLabel: {
    fontSize: 12,
    color: "#888",
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#222",
  },
  detailDivider: {
    height: 1,
    backgroundColor: "#E9E9E9",
    marginVertical: 10,
  },
  locationText: {
    fontSize: Platform.OS === "web" ? 16 : 14,
    fontWeight: "700",
    color: "#16A34A",
  },

  // ================= FORM INPUT =================
  label: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    borderWidth: 1.5,
    borderColor: "#DDD",
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#FAFAFA",
    fontSize: 15,
  },
  textarea: {
    // ⭐ FIX: pakai height TETAP (bukan minHeight) biar kotak input gak
    // auto-membesar ngikutin panjang teks tanpa batas. Kalau teksnya
    // panjang, tinggal scroll di dalam kotak (bawaan TextInput multiline
    // begitu height-nya fixed).
    height: 140,
    textAlignVertical: "top",
    width: "100%",
    alignSelf: "stretch",
    // ⭐ Padding horizontal dikecilin (16 -> 8) biar kolom "Hasil Kunjungan"
    // selebar garis putus-putus kuning, cuma kasih jarak dikit aja.
    paddingHorizontal: 8,
  },
  inputError: {
    borderColor: "#DC2626",
    borderWidth: 2,
    backgroundColor: "#FFF5F5",
  },
  errorText: {
    color: "#DC2626",
    marginTop: 6,
    fontSize: 13,
    fontWeight: "600",
  },

  // ================= UPLOAD BOX =================
  uploadBox: {
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#D5A24C",
    borderRadius: 22,
    // ⭐ Padding horizontal dikecilin (24 -> 10) biar kotak putus-putus
    // lebih lebar & lebih mepet ke card, sesuai request. Vertikal tetap
    // dikasih ruang biar gak sesak.
    paddingHorizontal: 10,
    paddingVertical: 22,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
  uploadError: {
    borderColor: "#DC2626",
    borderWidth: 2.5,
    backgroundColor: "#FFF5F5",
  },
  uploadIcon: {
    fontSize: 50,
  },
  uploadTitle: {
    fontSize: 20,
    fontWeight: "600",
    marginTop: 14,
  },
  uploadSubtitle: {
    marginTop: 6,
    color: "#666",
    fontSize: 15,
    textAlign: "center",
  },

  // ================= WEB CAMERA =================
  webVideo: {
    width: "100%",
    height: 260,
    borderRadius: 20,
    marginTop: 20,
    objectFit: "cover",
    backgroundColor: "#000",
  },
  hiddenCanvas: {
    display: "none",
  },

  // ================= MEDIA BUTTON =================
  mediaButton: {
    backgroundColor: "#0F766E",
    marginTop: 16,
    paddingVertical: 15,
    paddingHorizontal: 25,
    borderRadius: 16,
    width: "100%",
    alignItems: "center",
    shadowColor: "#0F766E",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.2,
    shadowRadius: 9,
    elevation: 4,
  },
  mediaButtonVideo: {
    backgroundColor: "#1D4ED8",
  },
  mediaButtonRecording: {
    backgroundColor: "#B91C1C",
  },
  mediaButtonText: {
    color: "#FFF",
    fontWeight: "800",
    fontSize: 16,
    letterSpacing: 0.2,
  },

  // ================= PREVIEW MEDIA =================
  previewScroll: {
    marginTop: 20,
  },
  previewScrollContent: {
    paddingTop: 10,
    paddingRight: 10,
    paddingLeft: 2,
  },
  previewItem: {
    marginRight: 12,
    position: "relative",
  },
  previewImage: {
    width: 90,
    height: 90,
    borderRadius: 14,
    marginRight: 10,
  },
  previewVideo: {
    width: 100,
    height: 90,
    borderRadius: 14,
    objectFit: "cover",
  },

  // ================= TOMBOL HAPUS MEDIA =================
  deleteMediaButton: {
    position: "absolute",
    top: -8,
    right: -8,
    zIndex: 99,
    backgroundColor: "#B91C1C",
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.5,
    elevation: 5,
  },
  deleteMediaText: {
    color: "#FFF",
    fontWeight: "bold",
    fontSize: 12,
    lineHeight: 14,
  },

  // ================= ICON PLAY DI THUMBNAIL VIDEO =================
  playIconOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.15)",
    borderRadius: 14,
  },
  playIconTriangle: {
    width: 0,
    height: 0,
    marginLeft: 3,
    borderTopWidth: 8,
    borderBottomWidth: 8,
    borderLeftWidth: 13,
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderLeftColor: "#FFFFFF",
  },
  durationBadge: {
    position: "absolute",
    bottom: 5,
    right: 5,
    backgroundColor: "rgba(0,0,0,0.65)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  durationText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "600",
  },

  // ================= BUTTON KIRIM =================
  button: {
    backgroundColor: "#0F766E",
    marginTop: 22,
    padding: 16,
    borderRadius: 16,
    alignItems: "center",
    width: "100%",
    shadowColor: "#0F766E",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  buttonText: {
    color: "#FFF",
    fontWeight: "800",
    fontSize: 16,
    letterSpacing: 0.2,
  },
  buttonDisabled: {
    backgroundColor: "#9CA3AF",
    opacity: 0.7,
    shadowOpacity: 0,
    elevation: 0,
  },

  // ================= MODAL PREVIEW =================
  previewModal: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.9)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 999,
  },
  previewOverlay: {
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  modalVideo: {
    width: "80%",
    height: 500,
    borderRadius: 20,
  },
  fullPreview: {
    width: "85%",
    height: "85%",
  },

  // ================= INFO VISIT ID =================
  visitIdInfo: {
    textAlign: "center",
    fontSize: 11,
    color: "#999",
    marginTop: 16,
  },
});
