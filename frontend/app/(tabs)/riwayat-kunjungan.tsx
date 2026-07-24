// ================= IMPORT =================
import Header from "@/components/ui/Header";
import { Env } from "@/config/env";

import AsyncStorage from "@react-native-async-storage/async-storage";

import { router } from "expo-router";

import React, { useCallback, useEffect, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Platform,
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
  id?: number;
  visit_id?: number;
  title?: string;
  status?: string;
  date?: string;
  time?: string;
  checkin_at?: string;
  checkout_at?: string;
  assigned_user?: {
    id?: number;
    name?: string;
    full_name?: string;
  };
  location?: {
    name?: string;
  };
};

type UserItem = {
  id: number;
  name: string;
  email: string;
  nik: string;
  role: string;
};

// ================= COMPONENT =================
export default function RiwayatKunjungan() {
  const { width } = useWindowDimensions();

  // ================= STATE =================
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [historyData, setHistoryData] = useState<VisitItem[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [selectedUser, setSelectedUser] = useState<UserItem | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [teknisiUsers, setTeknisiUsers] = useState<UserItem[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // ================= DETEKSI LEADER =================
  const isLeader = currentUser?.roles?.includes("Team Leader") || false;

  // ================= LABEL ROLE =================
  const visitLabel =
    currentUser?.role?.toLowerCase()?.includes("driver") ||
    currentUser?.roles?.some((r: string) => r.toLowerCase().includes("driver"))
      ? "Pengantaran"
      : "Kunjungan";

  // ================= GET CURRENT USER =================
  const getCurrentUser = async () => {
    try {
      const userData = await AsyncStorage.getItem("user");
      if (userData) {
        const parsedUser = JSON.parse(userData);
        console.log("=========================================");
        console.log("👤 CURRENT USER ID:", parsedUser?.id);
        console.log(
          "👤 IS LEADER:",
          parsedUser?.roles?.includes("Team Leader"),
        );
        console.log("=========================================");
        setCurrentUser(parsedUser);
      }
    } catch (error) {
      console.log("GET USER ERROR:", error);
    } finally {
      setLoading(false);
    }
  };

  // ================= FETCH TEKNISI USERS (UNTUK LEADER) =================
  const fetchTeknisiUsers = async () => {
    try {
      setLoadingUsers(true);
      const token = await AsyncStorage.getItem("token");
      if (!token) {
        Alert.alert("Token tidak ditemukan", "Silakan login ulang.");
        setLoadingUsers(false);
        return;
      }

      const response = await fetch(
        `${Env.API_BASE_URL}/api/users?role=Teknisi`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const result = await response.json();

      let userData: any[] = [];
      if (Array.isArray(result)) {
        userData = result;
      } else if (Array.isArray(result.data)) {
        userData = result.data;
      }

      // Filter: jangan tampilkan leader di dropdown teknisi
      const filteredUserData = userData.filter((item: any) => {
        const roles = item.roles || [];
        const isLeaderUser = roles.some(
          (r: any) => r.name === "Team Leader" || r === "Team Leader",
        );
        return !isLeaderUser;
      });

      const mappedUsers: UserItem[] = filteredUserData.map((item: any) => ({
        id: item.id,
        name: item.display_name || item.full_name || item.name || "Tanpa Nama",
        email: item.email || "-",
        nik: item.nik || item.details?.nik || "-",
        role: item.position_name || item.details?.position_name || "-",
      }));

      // ⭐ FIX: akun Team Leader sendiri gak pernah muncul di dropdown,
      // soalnya API /api/users?role=Teknisi cuma balikin teknisi bawahan.
      // Tambahin akun leader sendiri (dari currentUser) di paling atas
      // list, biar leader juga bisa lihat riwayat kunjungannya sendiri.
      const ownName =
        currentUser?.display_name ||
        currentUser?.full_name ||
        currentUser?.name ||
        "Saya";

      const ownUser: UserItem | null = currentUser
        ? {
            id: currentUser.id,
            name: `${ownName} (Anda)`,
            email: currentUser.email || "-",
            nik: currentUser.nik || currentUser.details?.nik || "-",
            role:
              currentUser.position_name ||
              currentUser.details?.position_name ||
              "Team Leader",
          }
        : null;

      const finalUsers = ownUser ? [ownUser, ...mappedUsers] : mappedUsers;

      console.log("✅ MAPPED TEKNISI USERS (+ akun sendiri):", finalUsers);
      setTeknisiUsers(finalUsers);

      if (finalUsers.length > 0) {
        setSelectedUser(finalUsers[0]);
      }
    } catch (error) {
      console.log("FETCH TEKNISI USERS ERROR:", error);
    } finally {
      setLoadingUsers(false);
    }
  };

  // ================= LOAD HISTORY =================
  const loadHistory = useCallback(async () => {
    try {
      setLoading(true);
      const token = await AsyncStorage.getItem("token");

      if (!token) {
        setLoading(false);
        return;
      }

      // ================= BEDAKAN URL UNTUK LEADER DAN TEKNISI =================
      let baseUrl = `${Env.API_BASE_URL}/api/visit?status=completed&per_page=100`;

      if (isLeader && selectedUser?.id) {
        // LEADER: pakai assigned_user_id untuk filter per teknisi
        baseUrl += `&assigned_user_id=${selectedUser.id}`;
        console.log("📡 LEADER MODE - assigned_user_id:", selectedUser.id);
      }
      // ⭐ FIX: Teknisi biasa JANGAN kirim assigned_user_id sendiri.
      // Backend sudah otomatis scope data ke token teknisi yg login,
      // kalau dipaksa kirim assigned_user_id malah bikin hasilnya kosong
      // (ini kesimpulan dari debugging sebelumnya, jangan diubah lagi).

      // ⭐ FIX: dulu cuma ambil page 1 (maks 100 data), jadi kalau riwayat
      // kunjungan sudah lebih dari 100, bulan-bulan lama (mis. Januari)
      // kepotong gak ke-load sama sekali karena data diurutkan terbaru
      // dulu. Sekarang tarik semua halaman biar riwayat lengkap.
      let page = 1;
      let lastPage = 1;
      const visits: any[] = [];

      do {
        const url = `${baseUrl}&page=${page}`;
        console.log("📡 LOAD HISTORY URL:", url);

        const response = await fetch(url, {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        const result = await response.json();
        console.log("📦 API RESPONSE PAGE", page, result?.data?.pagination);

        visits.push(...(result?.data?.visits || []));
        lastPage = result?.data?.pagination?.last_page || 1;
        page += 1;
      } while (page <= lastPage);

      console.log("📦 TOTAL VISITS:", visits.length);
      setHistoryData(visits);
    } catch (error) {
      console.log("LOAD HISTORY ERROR:", error);
      Alert.alert("Error", "Gagal memuat riwayat kunjungan");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isLeader, selectedUser, currentUser]);

  // ================= REFRESH =================
  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadHistory();
  }, [loadHistory]);

  // ================= INIT =================
  useEffect(() => {
    getCurrentUser();
  }, []);

  // ================= FETCH TEKNISI JIKA LEADER =================
  useEffect(() => {
    if (currentUser && isLeader) {
      fetchTeknisiUsers();
    }
  }, [currentUser, isLeader]);

  // ================= LOAD HISTORY SAAT FILTER BERUBAH =================
  useEffect(() => {
    if (currentUser) {
      loadHistory();
    }
  }, [currentUser, selectedUser]);

  // ================= FORMAT TIME =================
  const formatTime = (timeString?: string) => {
    if (!timeString) return "-";
    // Kalau format "10:00:00", ambil jam:menit aja
    const parts = timeString.split(":");
    if (parts.length >= 2) {
      return `${parts[0]}:${parts[1]}`;
    }
    return timeString;
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return "-";
    return new Date(dateString).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const getStatusColor = (status?: string) => {
    if (
      status === "finished" ||
      status === "completed" ||
      status === "success"
    ) {
      return { bg: "#DCFCE7", text: "#15803D" };
    }
    return { bg: "#F3F4F6", text: "#555" };
  };

  // ================= UI =================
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
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <Text style={styles.heroTitle}>🕘 Riwayat {visitLabel}</Text>
          <Text style={styles.heroSubtitle}>
            Seluruh aktivitas {visitLabel.toLowerCase()} yang telah diselesaikan
          </Text>
        </View>

        {isLeader && (
          <View style={styles.dropdownWrapper}>
            <Text style={styles.dropdownLabel}>
              <Feather name="users" size={13} color="#6B7280" /> Pilih Teknisi
            </Text>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.dropdownButton}
              onPress={() => setShowDropdown(!showDropdown)}
              disabled={loadingUsers}
            >
              <View style={styles.dropdownButtonLeft}>
                <Feather name="user" size={20} color="#B8860B" />
                <View style={styles.dropdownButtonTextContainer}>
                  <Text style={styles.dropdownText}>
                    {loadingUsers
                      ? "Memuat teknisi..."
                      : selectedUser?.name || "Pilih Teknisi"}
                  </Text>
                  {selectedUser && (
                    <Text style={styles.dropdownSubText}>
                      NIK: {selectedUser.nik}
                    </Text>
                  )}
                </View>
              </View>
              {loadingUsers ? (
                <ActivityIndicator size="small" color="#B8860B" />
              ) : (
                <Text style={styles.dropdownArrow}>
                  {showDropdown ? "▲" : "▼"}
                </Text>
              )}
            </TouchableOpacity>

            {showDropdown && (
              <View style={styles.dropdownMenu}>
                <ScrollView nestedScrollEnabled style={{ maxHeight: 300 }}>
                  {teknisiUsers.length === 0 ? (
                    <View style={styles.dropdownItem}>
                      <Text style={styles.dropdownItemText}>
                        Data teknisi kosong
                      </Text>
                    </View>
                  ) : (
                    teknisiUsers.map((user) => (
                      <TouchableOpacity
                        key={user.id}
                        style={styles.dropdownItem}
                        onPress={() => {
                          setSelectedUser(user);
                          setShowDropdown(false);
                        }}
                      >
                        <View style={styles.dropdownItemLeft}>
                          <Feather name="user" size={24} color="#9CA3AF" />
                          <View style={styles.dropdownItemTextContainer}>
                            <Text style={styles.dropdownItemName}>
                              {user.name}
                            </Text>
                            <Text style={styles.dropdownItemDetail}>
                              NIK: {user.nik}
                            </Text>
                            <Text style={styles.dropdownItemDetail}>
                              {user.role}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    ))
                  )}
                </ScrollView>
              </View>
            )}
          </View>
        )}

        {loading && (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color="#C9992E" />
            <Text style={styles.loadingText}>Mengambil data riwayat...</Text>
          </View>
        )}

        {!loading && historyData.length === 0 && (
          <View style={styles.emptyCard}>
            <Feather name="inbox" size={40} color="#9CA3AF" style={{ marginBottom: 8 }} />
            <Text style={styles.emptyTitle}>
              Belum ada histori {visitLabel.toLowerCase()}
            </Text>
            <Text style={styles.emptyDesc}>
              Riwayat selesai akan muncul di sini
            </Text>
          </View>
        )}

        {!loading &&
          historyData.map((item, index) => {
            const statusStyle = getStatusColor(item.status);
            const visitId = item.visit_id || item.id;

            return (
              <TouchableOpacity
                key={visitId || index}
                activeOpacity={0.9}
                style={[
                  styles.historyCard,
                  { flexDirection: width >= 768 ? "row" : "column" },
                ]}
                onPress={() =>
                  router.push({
                    pathname: "/preview-kunjungan",
                    params: { visit_id: visitId },
                  })
                }
              >
                <View style={styles.leftContent}>
                  <View
                    style={[styles.checkCircle, { backgroundColor: "#22C55E" }]}
                  >
                    <Text style={styles.checkText}>✓</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.clinicName}>{item.title || "-"}</Text>

                    {/* ================= TAMPILKAN ID KUNJUNGAN ================= */}
                    <Text style={styles.visitIdText}>
                      <Feather name="hash" size={11} color="#DC2626" /> ID: {visitId}
                    </Text>

                    <Text style={styles.dateText}>
                      📅 {formatDate(item.date)}
                    </Text>
                    <Text style={styles.timeText}>
                      🕐 {formatTime(item.time || item.checkout_at)}
                    </Text>
                    <Text style={styles.locationText}>
                      <Feather name="map-pin" size={12} color="#16A34A" /> {item.location?.name || "-"}
                    </Text>
                    <Text style={styles.durationText}>
                      <Feather name="check-circle" size={12} color="#15803D" /> {visitLabel} selesai
                    </Text>
                  </View>
                </View>
                <View
                  style={[
                    styles.rightContent,
                    { width: width >= 768 ? "auto" : "100%" },
                  ]}
                >
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: statusStyle.bg },
                    ]}
                  >
                    <Text
                      style={[styles.statusText, { color: statusStyle.text }]}
                    >
                      SELESAI
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.previewButton}
                    onPress={() =>
                      router.push({
                        pathname: "/preview-kunjungan",
                        params: { visit_id: visitId },
                      })
                    }
                  >
                    <Text style={styles.previewText}>Preview</Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          })}
      </ScrollView>
    </View>
  );
}

// ================= STYLES =================
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F3F4F6" },
  scroll: { flex: 1, backgroundColor: "#F3F4F6" },
  container: { paddingTop: 5, paddingBottom: 120, paddingHorizontal: 20 },
  loadingCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 40,
    alignItems: "center",
  },
  loadingText: { marginTop: 16, fontSize: 15, color: "#64748B" },
  heroCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 24,
    marginBottom: 20,
  },
  heroTitle: { fontSize: 28, fontWeight: "800", color: "#C9992E" },
  heroSubtitle: { marginTop: 8, fontSize: 14, color: "#64748B" },
  dropdownWrapper: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 20,
    marginBottom: 22,
    zIndex: 30,
  },
  dropdownLabel: {
    fontSize: 14,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 8,
  },
  dropdownButton: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dropdownButtonLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  dropdownIcon: { fontSize: 20, color: "#B8860B" },
  dropdownButtonTextContainer: { flex: 1 },
  dropdownText: { fontSize: 15, fontWeight: "700", color: "#111827" },
  dropdownSubText: { marginTop: 4, fontSize: 12, color: "#6B7280" },
  dropdownArrow: { fontSize: 16, color: "#6B7280", marginLeft: 12 },
  dropdownMenu: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    marginTop: 8,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  dropdownItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  dropdownItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  dropdownItemIcon: { fontSize: 24, color: "#9CA3AF" },
  dropdownItemTextContainer: { flex: 1 },
  dropdownItemText: { fontSize: 15, fontWeight: "700", color: "#111827" },
  dropdownItemName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 2,
  },
  dropdownItemDetail: { fontSize: 12, color: "#6B7280" },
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
    fontSize: 28,
    fontWeight: "800",
    color: "#111827",
    textAlign: "center",
  },
  emptyDesc: {
    marginTop: 10,
    fontSize: 15,
    textAlign: "center",
    color: "#64748B",
  },
  historyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 20,
    marginBottom: 18,
    justifyContent: "space-between",
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  leftContent: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    flex: 1,
  },
  checkCircle: {
    width: 48,
    height: 48,
    borderRadius: 999,
    justifyContent: "center",
    alignItems: "center",
  },
  checkText: { color: "#FFFFFF", fontWeight: "800", fontSize: 24 },
  clinicName: { fontSize: 18, fontWeight: "800", color: "#111827" },
  visitIdText: {
    fontSize: 11,
    color: "#999",
    marginTop: 4,
    marginBottom: 4,
  },
  dateText: { marginTop: 4, fontSize: 14, color: "#64748B" },
  timeText: { marginTop: 4, fontSize: 14, color: "#64748B" },
  locationText: {
    marginTop: 8,
    fontSize: 14,
    color: "#16A34A",
    fontWeight: "700",
  },
  durationText: {
    marginTop: 8,
    fontSize: 14,
    color: "#DC2626",
    fontWeight: "700",
  },
  rightContent: {
    alignItems: "flex-end",
    marginTop: Platform.OS === "web" ? 0 : 18,
  },
  statusBadge: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    marginBottom: 14,
  },
  statusText: { fontSize: 12, fontWeight: "800" },
  previewButton: {
    backgroundColor: "#1D4ED8",
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 16,
    alignItems: "center",
    shadowColor: "#1D4ED8",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  previewText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
});
