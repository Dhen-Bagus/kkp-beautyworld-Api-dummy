// ================= IMPORT =================
import Header from "@/components/ui/Header";
import { Env } from "@/config/env";

import AsyncStorage from "@react-native-async-storage/async-storage";

import { router, useLocalSearchParams } from "expo-router";

import React, { useEffect, useState } from "react";

import {
  ActivityIndicator,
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

// ================= HELPERS =================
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
      return { bg: "#DCFCE7", text: "#15803D" };
    case "in_progress":
      return { bg: "#FEF3C7", text: "#B45309" };
    default:
      return { bg: "#DBEAFE", text: "#1D4ED8" };
  }
};

const renderSafeText = (value: any): string => {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "string" || typeof value === "number")
    return String(value);
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  if (typeof value === "object") {
    if (value.name) return String(value.name);
    if (value.title) return String(value.title);
    return "-";
  }
  return String(value);
};

const formatDate = (date?: string) => {
  if (!date) return "-";
  const d = new Date(date);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", {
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

// ================= COMPONENT =================
export default function DetailKunjungan() {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const { id } = useLocalSearchParams();

  const [loading, setLoading] = useState(true);
  const [visitData, setVisitData] = useState<any>(null);

  useEffect(() => {
    fetchDetail();
  }, [id]);

  const fetchDetail = async () => {
    try {
      setLoading(true);
      const token = await AsyncStorage.getItem("token");
      const response = await fetch(`${Env.API_BASE_URL}/api/visit/${id}`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await response.json();
      console.log("📦 DETAIL VISIT:", JSON.stringify(json, null, 2));
      if (json.status === "success") {
        setVisitData(json.data);
      }
    } catch (error) {
      console.log("DETAIL ERROR :", error);
    } finally {
      setLoading(false);
    }
  };

  // ================= START VISIT =================
  const handleStart = async () => {
    try {
      if (!visitData) return;

      // Ambil data dari response API
      const meetingWith = visitData.meeting_with || "-";
      const visitTime = visitData.time || "-";
      const visitDate = visitData.date || "-";
      const description = visitData.description || "-";
      const assignedUser = visitData.assigned_user?.full_name || "Teknisi";

      const activeVisit = {
        visit_id: visitData.visit_id,
        title: visitData.title,
        clinic: visitData.location?.name || "-",
        address: visitData.location?.name || "-",
        latitude: visitData.location?.latitude || 0,
        longitude: visitData.location?.longitude || 0,
        status: visitData.status,
        meeting_with: meetingWith,
        visit_date: visitDate,
        visit_time: formatTime(visitTime),
        description: description,
        assigned_user: assignedUser,
      };

      console.log("📦 SAVING ACTIVE VISIT:", activeVisit);

      await AsyncStorage.setItem("activeVisit", JSON.stringify(activeVisit));

      router.push("/mulai-kunjungan");
    } catch (error) {
      console.log(error);
      Alert.alert("Error", "Gagal menyimpan data kunjungan");
    }
  };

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

  if (!visitData) {
    return (
      <View style={{ flex: 1 }}>
        <Header />
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Data kunjungan tidak ditemukan</Text>
        </View>
      </View>
    );
  }

  const statusColor = getStatusColor(visitData.status);

  // Ambil data untuk ditampilkan
  const meetingWith = visitData.meeting_with || "-";
  const visitTime = formatTime(visitData.time);
  const visitDate = visitData.date || "-";
  const description = visitData.description || "-";
  const teknisiName = visitData.assigned_user?.full_name || "Teknisi";

  return (
    <View style={{ flex: 1 }}>
      <Header />

      <ScrollView
        style={{
          marginLeft: width >= 1024 ? 260 : 0,
          backgroundColor: "#F3F4F6",
        }}
        contentContainerStyle={{
          paddingTop: width < 380 ? 18 : width < 768 ? 50 : 0,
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
          {/* ================= HEADER CARD ================= */}
          <View
            style={[
              styles.headerCard,
              isMobile && { padding: 16, marginBottom: 12, borderRadius: 20 },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>📋 Detail Kunjungan</Text>
              <Text style={styles.headerSubtitle}>
                Detail tugas dari leader
              </Text>
            </View>
            <View
              style={[styles.statusBadge, { backgroundColor: statusColor.bg }]}
            >
              <Text style={[styles.statusText, { color: statusColor.text }]}>
                {getStatusText(visitData.status)}
              </Text>
            </View>
          </View>

          {/* ================= MAIN CARD ================= */}
          <View style={[styles.card, isMobile && { padding: 16, borderRadius: 20 }]}>
            <Text style={styles.label}>Nama Klinik</Text>
            <Text style={styles.clinicName}>
              {renderSafeText(visitData.title)}
            </Text>
            <Text style={styles.location}>
              <Feather name="map-pin" size={13} color="#16A34A" />{" "}
              {renderSafeText(visitData.location?.name)}
            </Text>

            {/* ================= ID VISIT ================= */}
            <Text style={styles.visitIdText}>
              <Feather name="hash" size={12} color="#DC2626" /> Visit ID: {visitData.visit_id}
            </Text>

            {/* ================= TEKNISI ================= */}
            <View style={[styles.infoBoxFull, isMobile && { padding: 12 }]}>
              <Text style={styles.infoLabel}>
                <Feather name="tool" size={11} color="#6B7280" /> Teknisi
              </Text>
              <Text style={styles.infoValue}>{teknisiName}</Text>
            </View>

            {/* ================= INFO GRID: TANGGAL, JAM, PIC SEJAJAR ================= */}
            <View style={[styles.infoGrid, isMobile && { gap: 8 }]}>
              <View style={[styles.infoBox, isMobile && { padding: 10, minWidth: "30%" }]}>
                <Text style={styles.infoLabel}>
                  📅 Tanggal
                </Text>
                <Text style={[styles.infoValue, isMobile && { fontSize: 12 }]}>{formatDate(visitDate)}</Text>
              </View>
              <View style={[styles.infoBox, isMobile && { padding: 10, minWidth: "30%" }]}>
                <Text style={styles.infoLabel}>
                  🕐 Jam
                </Text>
                <Text style={[styles.infoValue, isMobile && { fontSize: 12 }]}>{visitTime}</Text>
              </View>
              <View style={[styles.infoBox, isMobile && { padding: 10, minWidth: "30%" }]}>
                <Text style={styles.infoLabel}>
                  <Feather name="user" size={11} color="#6B7280" /> PIC
                </Text>
                <Text style={[styles.infoValue, isMobile && { fontSize: 12 }]}>{meetingWith}</Text>
              </View>
            </View>

            {/* ================= DESKRIPSI TUGAS ================= */}
            <View style={[styles.descriptionBox, isMobile && { padding: 12, marginTop: 14 }]}>
              <Text style={styles.descriptionLabel}>
                <Feather name="file-text" size={13} color="#B45309" /> Deskripsi Tugas
              </Text>
              <Text style={styles.descriptionText}>
                {description && description !== "-" ? description : "-"}
              </Text>
            </View>

            {/* ================= TOMBOL MULAI ================= */}
            {visitData.status !== "completed" && (
              <TouchableOpacity
                style={[styles.actionButton, isMobile && { marginTop: 18, paddingVertical: 14 }]}
                onPress={handleStart}
              >
                <Text style={styles.actionButtonText}>Mulai Kunjungan</Text>
              </TouchableOpacity>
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
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 24,
    marginBottom: 20,
    marginTop: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
  },
  headerTitle: {
    fontSize: Platform.OS === "web" ? 24 : 20,
    fontWeight: "800",
    color: "#C9992E",
  },
  headerSubtitle: {
    marginTop: 6,
    fontSize: 14,
    color: "#6B7280",
  },
  statusBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 30,
  },
  statusText: {
    fontWeight: "700",
    fontSize: 13,
  },

  // ================= MAIN CARD =================
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 24,
    marginTop: 0,
  },
  label: {
    fontSize: 14,
    color: "#6B7280",
    marginBottom: 6,
  },
  clinicName: {
    fontSize: 22,
    fontWeight: "800",
    color: "#111827",
  },
  location: {
    marginTop: 8,
    fontSize: 15,
    color: "#16A34A",
    fontWeight: "600",
  },
  visitIdText: {
    marginTop: 12,
    fontSize: 13,
    color: "#DC2626",
    fontWeight: "600",
  },

  // ================= INFO GRID (3 KOLOM SEJAJAR) =================
  infoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 12,
  },
  infoBox: {
    flex: 1,
    minWidth: Platform.OS === "web" ? 150 : 100,
    backgroundColor: "#F9FAFB",
    padding: 14,
    borderRadius: 18,
  },
  infoBoxFull: {
    backgroundColor: "#F9FAFB",
    padding: 14,
    borderRadius: 18,
    marginTop: 12,
  },
  infoLabel: {
    fontSize: 11,
    color: "#6B7280",
    marginBottom: 6,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },

  // ================= DESKRIPSI =================
  descriptionBox: {
    marginTop: 20,
    backgroundColor: "#FEF3C7",
    padding: 16,
    borderRadius: 20,
  },
  descriptionLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#B45309",
    marginBottom: 8,
  },
  descriptionText: {
    fontSize: 14,
    color: "#78350F",
    lineHeight: 22,
  },

  // ================= ACTION BUTTON =================
  actionButton: {
    backgroundColor: "#0F766E",
    marginTop: 28,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: "center",
    shadowColor: "#0F766E",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  actionButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
});
