// ================= IMPORT =================
import Header from "@/components/ui/Header";
import { Env } from "@/config/env";

import AsyncStorage from "@react-native-async-storage/async-storage";

import { router } from "expo-router";

import React, { useCallback, useEffect, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

import { Feather } from "@expo/vector-icons";

// ================= TYPES =================
type VisitItem = {
  id: number;
  visit_id?: number;
  title: string;
  description?: string;
  meeting_with?: string;
  status: string;
  date?: string;
  visit_date?: string;
  time?: string;
  visit_time?: string;
  checkout_at?: string | null;
  created_at?: string;
  assigned_user?: {
    id: number;
    full_name?: string;
    name?: string;
    nik?: string;
    role?: string;
  };
  location?: {
    name: string;
    address?: string;
    latitude?: number;
    longitude?: number;
  };
};

// ================= HELPER FUNCTIONS =================
const formatDate = (dateString?: string) => {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const formatTime = (timeString?: string) => {
  if (!timeString) return "-";
  // Kalau format "10:00:00", ambil jam:menit aja
  const parts = timeString.split(":");
  if (parts.length >= 2) {
    return `${parts[0]}:${parts[1]}`;
  }
  return timeString;
};

const getStatusStyle = (status: string) => {
  if (status === "completed") {
    return {
      label: "Selesai",
      bg: "#DCFCE7",
      text: "#15803D",
      dot: "#22C55E",
    };
  }
  if (status === "in_progress") {
    return {
      label: "On Progress",
      bg: "#FEF3C7",
      text: "#B45309",
      dot: "#F59E0B",
    };
  }
  return {
    label: "Tugas Baru",
    bg: "#DBEAFE",
    text: "#1D4ED8",
    dot: "#3B82F6",
  };
};

// ================= COMPONENT =================
export default function TugasDibuat() {
  const { width } = useWindowDimensions();

  // ================= STATE =================
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [tasks, setTasks] = useState<VisitItem[]>([]);
  const [isLeader, setIsLeader] = useState(false);

  // ================= CEK AKSES LEADER =================
  const checkLeaderAccess = async () => {
    try {
      const userData = await AsyncStorage.getItem("user");
      if (userData) {
        const user = JSON.parse(userData);
        const leaderStatus = user?.roles?.includes("Team Leader") || false;
        setIsLeader(leaderStatus);
        if (!leaderStatus) {
          Alert.alert("Akses Ditolak", "Halaman ini hanya untuk Team Leader");
          router.replace("/dashboard");
        }
      } else {
        router.replace("/login");
      }
    } catch (error) {
      console.log("CHECK LEADER ERROR:", error);
      router.replace("/dashboard");
    }
  };

  // ================= HAPUS TUGAS =================
  const handleDeleteTask = async (task: VisitItem) => {
    const taskId = task.id || task.visit_id || 0;
    if (!taskId) {
      Alert.alert("Error", "ID tugas tidak ditemukan");
      return;
    }

    const customerName = task.location?.name || task.title || "Tugas";
    const shortName =
      customerName.length > 20
        ? customerName.substring(0, 20) + "..."
        : customerName;

    Alert.alert(
      "Hapus Tugas",
      `Yakin ingin menghapus tugas ini?\n\n🆔 ID: ${taskId}\n📍 Customer: ${shortName}`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            setDeletingId(taskId);
            try {
              const token = await AsyncStorage.getItem("token");
              if (!token) {
                Alert.alert("Error", "Token tidak ditemukan");
                setDeletingId(null);
                return;
              }

              const response = await fetch(
                `${Env.API_BASE_URL}/api/visit/${taskId}`,
                {
                  method: "DELETE",
                  headers: {
                    Accept: "application/json",
                    Authorization: `Bearer ${token}`,
                  },
                },
              );

              const result = await response.json();

              if (response.ok) {
                Alert.alert("Berhasil", "Tugas berhasil dihapus");
                await fetchTasks();
              } else {
                Alert.alert("Gagal", result.message || "Gagal menghapus tugas");
              }
            } catch (error) {
              console.log("DELETE ERROR:", error);
              Alert.alert("Error", "Terjadi kesalahan saat menghapus tugas");
            } finally {
              setDeletingId(null);
            }
          },
        },
      ],
    );
  };

  // ================= EDIT TUGAS =================
  const handleEditTask = async (task: VisitItem) => {
    const taskId = task.id || task.visit_id || 0;
    try {
      const editData = {
        id: taskId,
        title: task.title,
        description: task.description || "",
        meeting_with: task.meeting_with || "",
        visit_date: task.date || task.visit_date || "",
        visit_time: task.time || task.visit_time || "",
        // ⭐ Catatan: API list visit gak pernah balikin "location.address"
        // (cuma name/latitude/longitude). Address dibiarkan apa adanya (bisa
        // kosong) di sini — layar buat-tugas-kunjungan yang bakal reverse-
        // geocode dari koordinat asli tugas ini buat dapetin alamat aslinya.
        location: {
          name: task.location?.name || "",
          address: task.location?.address || "",
          latitude: task.location?.latitude ?? -6.23982,
          longitude: task.location?.longitude ?? 106.74453,
        },
        assigned_user: task.assigned_user || {
          id: 0,
          full_name: "",
          nik: "",
          role: "",
        },
      };

      await AsyncStorage.setItem("edit_task_data", JSON.stringify(editData));
      await AsyncStorage.setItem("is_editing_task", "true");

      router.push({
        pathname: "/buat-tugas-kunjungan",
        params: { edit_id: String(taskId) },
      });
    } catch (error) {
      console.log("EDIT TASK ERROR:", error);
      Alert.alert("Error", "Gagal membuka editor tugas");
    }
  };

  // ================= FETCH TUGAS =================
  const fetchTasks = async () => {
    try {
      setLoading(true);
      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Token tidak ditemukan", "Silakan login ulang.");
        return;
      }

      let url;
      if (isLeader) {
        url = `${Env.API_BASE_URL}/api/visit/subordinates?page=1&per_page=50`;
        console.log("📡 LEADER MODE - URL:", url);
      } else {
        url = `${Env.API_BASE_URL}/api/visit?page=1&limit=50`;
        console.log("📡 TEKNISI MODE - URL:", url);
      }

      const response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error("Gagal mengambil data");
      }

      const result = await response.json();
      const apiTasks: VisitItem[] = result?.data?.visits || [];

      console.log("📦 API TASKS:", apiTasks.length);

      const filteredTasks = apiTasks.filter(
        (item: any) =>
          item.status === "pending" || item.status === "in_progress",
      );

      // ⭐ FIX: urutan sebelumnya salah pakai field `date` (itu tanggal
      // KUNJUNGAN yang dijadwalkan, bisa aja tanggalnya di masa lalu/depan
      // dan gak nyambung sama kapan tugasnya beneran dibuat). Sekarang
      // diurutkan pakai `created_at` (waktu tugas dibuat) — tugas yang
      // BARU dibuat tampil PALING ATAS, yang paling lama di PALING BAWAH.
      // Kalau created_at gak ada, fallback ke id/visit_id (angka lebih
      // besar = dibuat lebih belakangan, biasanya auto-increment).
      const sortedTasks = filteredTasks.sort((a: any, b: any) => {
        const timeA = a.created_at ? new Date(a.created_at).getTime() : null;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : null;

        if (timeA != null && timeB != null && !isNaN(timeA) && !isNaN(timeB)) {
          if (timeA !== timeB) {
            return timeB - timeA; // terbaru duluan
          }
        }

        const idA = a.id || a.visit_id || 0;
        const idB = b.id || b.visit_id || 0;
        return idB - idA;
      });

      setTasks(sortedTasks);
    } catch (error) {
      console.log("FETCH TASKS ERROR:", error);
      Alert.alert("Error", "Tidak dapat mengambil data tugas");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ================= REFRESH =================
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchTasks();
  }, []);

  // ================= INIT =================
  useEffect(() => {
    checkLeaderAccess();
  }, []);

  useEffect(() => {
    if (isLeader) {
      fetchTasks();
    }
  }, [isLeader]);

  // ================= RENDER TASK CARD =================
  const renderTaskCard = (item: VisitItem) => {
    const statusStyle = getStatusStyle(item.status);
    const taskId = (item.id || item.visit_id) ?? 0;

    const taskDate = item.date || item.visit_date;
    const taskTime = formatTime(item.time);
    const teknisiName = item.assigned_user?.full_name || "Teknisi";
    const teknisiNik = item.assigned_user?.nik || "";
    const picName = item.meeting_with || "-";
    const locationName = item.location?.name || "-";
    const description = item.description || "-";

    const isDeleting = deletingId === taskId;

    return (
      <View key={taskId} style={styles.taskCard}>
        {/* ================= HEADER CARD ================= */}
        <View style={styles.cardHeader}>
          <View style={styles.titleContainer}>
            <Text style={styles.clinicName}>{item.title}</Text>
            <View
              style={[styles.statusDot, { backgroundColor: statusStyle.dot }]}
            />
          </View>
          <View
            style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}
          >
            <Text style={[styles.statusText, { color: statusStyle.text }]}>
              {statusStyle.label}
            </Text>
          </View>
        </View>

        {/* ================= ID TUGAS ================= */}
        <View style={styles.idRow}>
          <Feather name="hash" size={12} color="#64748B" />
          <Text style={styles.idText}>{taskId}</Text>
        </View>

        {/* ================= TEKNISI ================= */}
        <View style={styles.infoRow}>
          <Feather name="tool" size={15} color="#4B5563" style={styles.infoIconSvg} />
          <Text style={styles.infoText}>
            Teknisi: <Text style={styles.infoValue}>{teknisiName}</Text>
            {teknisiNik ? (
              <Text style={styles.infoNik}> ({teknisiNik})</Text>
            ) : null}
          </Text>
        </View>

        {/* ================= PIC ================= */}
        <View style={styles.infoRow}>
          <Feather name="user" size={15} color="#4B5563" style={styles.infoIconSvg} />
          <Text style={styles.infoText}>
            PIC: <Text style={styles.infoValue}>{picName}</Text>
          </Text>
        </View>

        {/* ================= TANGGAL ================= */}
        <View style={styles.infoRow}>
          <Text style={styles.infoIcon}>📅</Text>
          <Text style={styles.infoText}>
            Tanggal:{" "}
            <Text style={styles.infoValue}>{formatDate(taskDate)}</Text>
          </Text>
        </View>

        {/* ================= JAM ================= */}
        <View style={styles.infoRow}>
          <Text style={styles.infoIcon}>🕐</Text>
          <Text style={styles.infoText}>
            Jam: <Text style={styles.infoValue}>{taskTime}</Text>
          </Text>
        </View>

        {/* ================= DESKRIPSI ================= */}
        <View style={styles.infoRow}>
          <Feather name="file-text" size={15} color="#4B5563" style={styles.infoIconSvg} />
          <Text style={styles.infoText} numberOfLines={1}>
            Deskripsi: <Text style={styles.infoValue}>{description}</Text>
          </Text>
        </View>

        {/* ================= LOKASI ================= */}
        <View style={styles.infoRow}>
          <Feather name="map-pin" size={15} color="#16A34A" style={styles.infoIconSvg} />
          <Text style={styles.infoText} numberOfLines={2}>
            {locationName}
          </Text>
        </View>

        {/* ================= BUTTON CONTAINER ================= */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={[styles.deleteButton, isDeleting && styles.buttonDisabled]}
            onPress={async () => {
              const taskId = item.id || item.visit_id;
              if (!taskId) {
                alert("ID tugas tidak ditemukan");
                return;
              }

              if (
                !confirm(`Yakin hapus tugas "${item.title}" (ID: ${taskId})?`)
              )
                return;

              try {
                const token = await AsyncStorage.getItem("token");
                if (!token) {
                  alert("Token tidak ditemukan");
                  return;
                }

                const response = await fetch(
                  `${Env.API_BASE_URL}/api/visit/${taskId}`,
                  {
                    method: "DELETE",
                    headers: {
                      Accept: "application/json",
                      Authorization: `Bearer ${token}`,
                    },
                  },
                );

                const result = await response.json();

                if (response.ok) {
                  alert("✅ Tugas berhasil dihapus!");
                  await fetchTasks();
                } else {
                  alert("❌ Gagal: " + (result.message || "Unknown error"));
                }
              } catch (error: any) {
                alert("💥 Error: " + error.message);
              }
            }}
            disabled={isDeleting}
          >
            <Text style={styles.deleteText}>
              {isDeleting ? "Menghapus..." : "Hapus"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.editButton}
            onPress={() => handleEditTask(item)}
          >
            <Text style={styles.editText}>Edit</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // ================= LOADING STATE =================
  if (loading && !refreshing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#B8860B" />
        <Text style={styles.loadingText}>Memuat tugas...</Text>
      </View>
    );
  }

  // ================= UI RENDER =================
  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#F3F4F6" />
      <Header />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.container,
          {
            marginLeft: width >= 1024 ? 260 : 0,
            paddingTop: width < 380 ? 18 : width < 768 ? 50 : 10,
            paddingHorizontal: width < 768 ? 12 : 20,
          },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* ================= HERO CARD ================= */}
        <View style={styles.heroCard}>
          <Text style={styles.heroTitle}>📋 Tugas Dibuat</Text>
          <Text style={styles.heroSubtitle}>
            Daftar tugas yang telah Anda buat sebagai Team Leader
          </Text>
        </View>

        {/* ================= LIST TUGAS ================= */}
        {tasks.length === 0 ? (
          <View style={styles.emptyCard}>
            <Feather name="inbox" size={40} color="#9CA3AF" style={{ marginBottom: 8 }} />
            <Text style={styles.emptyTitle}>Belum ada tugas</Text>
            <Text style={styles.emptyDesc}>
              Tugas yang Anda buat akan muncul di sini
            </Text>
          </View>
        ) : (
          tasks.map(renderTaskCard)
        )}
      </ScrollView>
    </View>
  );
}

// ================= STYLES =================
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F3F4F6" },
  scroll: { flex: 1, backgroundColor: "#F3F4F6" },
  container: { paddingTop: 5, paddingBottom: 120, paddingHorizontal: 20 },

  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
  },
  loadingText: { marginTop: 16, fontSize: 15, color: "#64748B" },

  heroCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 24,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  heroTitle: { fontSize: 28, fontWeight: "800", color: "#C9992E" },
  heroSubtitle: { marginTop: 8, fontSize: 15, color: "#64748B" },

  taskCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 20,
    marginBottom: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },

  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  titleContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  clinicName: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
    flex: 1,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 10,
    flexShrink: 0,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusText: { fontSize: 12, fontWeight: "700" },

  idRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 12,
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: "flex-start",
  },
  idLabel: { fontSize: 12, color: "#64748B" },
  idText: { fontSize: 12, fontWeight: "600", color: "#475569" },

  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    gap: 8,
  },
  infoIcon: { fontSize: 16, width: 24, textAlign: "center" },
  infoIconSvg: { width: 24, textAlign: "center" },
  infoText: { fontSize: 14, color: "#4B5563", flex: 1 },
  infoValue: { fontWeight: "600", color: "#111827" },
  infoNik: { fontSize: 13, color: "#94A3B8", fontWeight: "400" },

  buttonContainer: {
    marginTop: 16,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 12,
  },
  deleteButton: {
    backgroundColor: "#B91C1C",
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 16,
    shadowColor: "#B91C1C",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  deleteText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  editButton: {
    backgroundColor: "#1D4ED8",
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 16,
    shadowColor: "#1D4ED8",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  editText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  buttonDisabled: { opacity: 0.6 },

  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 30,
    paddingVertical: 70,
    paddingHorizontal: 30,
    alignItems: "center",
  },
  emptyEmoji: { fontSize: 70 },
  emptyTitle: {
    marginTop: 20,
    fontSize: 24,
    fontWeight: "800",
    color: "#111827",
  },
  emptyDesc: {
    marginTop: 10,
    fontSize: 15,
    textAlign: "center",
    color: "#64748B",
  },
});
