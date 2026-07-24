// ================= IMPORT =================
import Header from "@/components/ui/Header";
import { Env } from "@/config/env";

import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { WebView } from "react-native-webview";

import { Feather } from "@expo/vector-icons";

// ================= TYPE =================
type UserItem = {
  id: number;
  name: string;
  email: string;
  nik: string;
  role: string;
  position_name: string;
};

type SummaryData = {
  total_visits: number;
  average_daily_visit: number;
  average_visit_duration: number;
  total_visit_hours: number;
  total_visit_minutes: number;
  monthly_total_visits: Record<string, number>;
};

// ================= HELPER =================
const formatDurationMinute = (minutes: number) => {
  const totalMinutes = Number(minutes || 0);
  if (totalMinutes <= 0) return "0 Menit";
  const hour = Math.floor(totalMinutes / 60);
  const minute = Math.round(totalMinutes % 60);
  if (hour <= 0) return `${minute} Menit`;
  if (minute <= 0) return `${hour} Jam`;
  return `${hour} Jam ${minute} Menit`;
};

const calculateDurationMinutes = (
  checkinAt?: string,
  checkoutAt?: string,
): number => {
  if (!checkinAt || !checkoutAt) return 0;
  try {
    const start = new Date(checkinAt).getTime();
    const end = new Date(checkoutAt).getTime();
    if (isNaN(start) || isNaN(end) || start >= end) return 0;
    return Math.round((end - start) / (1000 * 60));
  } catch (e) {
    return 0;
  }
};

const isTeamLeader = (user: any): boolean => {
  const roles = user?.roles || [];
  return roles.includes("Team Leader");
};

const MONTH_NAMES_FULL = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

// ⭐ Dropdown bulan: FIX Januari - Desember (bukan rolling 12 bulan ke belakang)
const MONTH_OPTIONS = MONTH_NAMES_FULL.map((label, index) => ({
  value: index + 1,
  label,
}));

// ⭐ Dropdown tahun: tahun sekarang (real-time) + 9 tahun sebelumnya = 10 pilihan
const generateYearOptions = () => {
  const currentYear = new Date().getFullYear();
  const options: number[] = [];
  for (let i = 0; i < 10; i++) {
    options.push(currentYear - i);
  }
  return options;
};

// ================= COMPONENT =================
export default function LaporanStatistikScreen() {
  const { width } = useWindowDimensions();

  const [checkingAccess, setCheckingAccess] = useState(true);
  const [loginUser, setLoginUser] = useState<any>(null);
  const [isLeader, setIsLeader] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [teknisiUsers, setTeknisiUsers] = useState<UserItem[]>([]);
  const [selectedUser, setSelectedUser] = useState<UserItem | null>(null);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [allVisits, setAllVisits] = useState<any[]>([]);
  // ⭐ Default: bulan & tahun berjalan sesuai kalender real-time
  const [selectedMonth, setSelectedMonth] = useState<number>(
    new Date().getMonth() + 1,
  );
  const [selectedYear, setSelectedYear] = useState<number>(
    new Date().getFullYear(),
  );
  const [showMonthDropdown, setShowMonthDropdown] = useState(false);
  const [showYearDropdown, setShowYearDropdown] = useState(false);
  const [summary, setSummary] = useState<SummaryData>({
    total_visits: 0,
    average_daily_visit: 0,
    average_visit_duration: 0,
    total_visit_hours: 0,
    total_visit_minutes: 0,
    monthly_total_visits: {},
  });

  // ================= PIECHART HTML (CHART.JS - WEB ONLY) =================
  const pieChartHTML = useMemo(() => {
    const total = summary.total_visits || 0;
    const avgDurasi = summary.average_visit_duration || 0;
    const totalJam = summary.total_visit_hours || 0;
    // ⭐ Label durasi yang mudah dibaca: kalau belum sejam, tampilkan menit aja
    const avgDurasiLabel = formatDurationMinute(avgDurasi);
    const totalDurasiLabel = formatDurationMinute(summary.total_visit_minutes);

    // ⭐ Total Kunjungan udah ditampilkan di tengah donut (center text), jadi
    // gak perlu jadi potongan/slice sendiri lagi. Donut cuma isi 2 slice: durasi & jam.
    const labels = ["Rata-rata Durasi", "Total Jam Visit"];
    const dataValues = [
      avgDurasi > 0 ? avgDurasi : 1,
      totalJam > 0 ? totalJam : 1,
    ];
    const colors = ["#22C55E", "#3B82F6"];
    // ⭐ Teks yang ditampilkan langsung di tiap potongan donut
    const sliceLabels = [avgDurasiLabel, totalDurasiLabel];

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.0/chart.umd.min.js"></script>
        <style>
          body { margin: 0; padding: 0; background: transparent; display: flex; justify-content: center; align-items: center; height: 100vh; font-family: system-ui, sans-serif; }
          .container { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 8px; }
          .chart-wrapper { width: 100%; max-width: 280px; max-height: 280px; aspect-ratio: 1/1; position: relative; }
          canvas { width: 100% !important; height: 100% !important; }
          .legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 12px; margin-top: 8px; font-size: 10px; color: #374151; }
          .legend-item { display: flex; align-items: center; gap: 4px; }
          .legend-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="chart-wrapper">
            <canvas id="pieChart"></canvas>
          </div>
          <div style="text-align:center;margin-top:4px;font-size:13px;font-weight:600;color:#374151;">
            Total: ${total} Kunjungan
          </div>
          <div class="legend">
            <span class="legend-item"><span class="legend-dot" style="background:#22C55E;"></span> Durasi: ${avgDurasiLabel}</span>
            <span class="legend-item"><span class="legend-dot" style="background:#3B82F6;"></span> Total Jam: ${totalDurasiLabel}</span>
          </div>
        </div>
        <script>
          (function() {
            try {
              const ctx = document.getElementById('pieChart').getContext('2d');
              new Chart(ctx, {
                type: 'doughnut',
                data: {
                  labels: ${JSON.stringify(labels)},
                  datasets: [{
                    data: ${JSON.stringify(dataValues)},
                    backgroundColor: ${JSON.stringify(colors)},
                    borderWidth: 2,
                    borderColor: '#FFFFFF',
                  }]
                },
                options: {
                  responsive: true,
                  maintainAspectRatio: true,
                  plugins: { legend: { display: false }, tooltip: { enabled: false } },
                  cutout: '60%',
                },
                plugins: [{
                  id: 'centerText',
                  beforeDraw: function(chart) {
                    const { width, height, ctx } = chart;
                    ctx.save();
                    const text = '${total}';
                    ctx.font = 'bold 24px system-ui, sans-serif';
                    ctx.fillStyle = '#111827';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(text, width / 2, height / 2 - 10);
                    ctx.font = '12px system-ui, sans-serif';
                    ctx.fillStyle = '#6B7280';
                    ctx.fillText('Total Kunjungan', width / 2, height / 2 + 20);
                    ctx.restore();
                  }
                }, {
                  id: 'sliceLabels',
                  afterDraw: function(chart) {
                    const ctx = chart.ctx;
                    const sliceLabelTexts = ${JSON.stringify(sliceLabels)};
                    const meta = chart.getDatasetMeta(0);
                    meta.data.forEach(function(arc, index) {
                      const label = sliceLabelTexts[index];
                      if (!label) return;
                      const props = arc.getProps(
                        ['startAngle', 'endAngle', 'innerRadius', 'outerRadius', 'x', 'y'],
                        true
                      );
                      const midAngle = (props.startAngle + props.endAngle) / 2;
                      const radius = (props.innerRadius + props.outerRadius) / 2;
                      const labelX = props.x + Math.cos(midAngle) * radius;
                      const labelY = props.y + Math.sin(midAngle) * radius;

                      ctx.save();
                      ctx.font = 'bold 12px system-ui, sans-serif';
                      ctx.textAlign = 'center';
                      ctx.textBaseline = 'middle';
                      ctx.lineWidth = 3;
                      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
                      ctx.strokeText(label, labelX, labelY);
                      ctx.fillStyle = '#FFFFFF';
                      ctx.fillText(label, labelX, labelY);
                      ctx.restore();
                    });
                  }
                }]
              });
            } catch (error) {
              document.body.innerHTML = '<div style="color:red;padding:20px;text-align:center;">Chart error</div>';
            }
          })();
        </script>
      </body>
      </html>
    `;
  }, [summary]);

  // ================= BARCHART 5 BULAN HTML =================
  const barChartHTML = useMemo(() => {
    const monthly = summary.monthly_total_visits || {};

    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    const months: string[] = [];
    const values: number[] = [];
    const monthNames = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Agu",
      "Sep",
      "Okt",
      "Nov",
      "Des",
    ];

    for (let i = 4; i >= 0; i--) {
      let month = currentMonth - i;
      let year = currentYear;
      if (month <= 0) {
        month += 12;
        year -= 1;
      }
      const key = `${String(month).padStart(2, "0")}-${year}`;
      const label = monthNames[month - 1] + " " + year;
      months.push(label);
      values.push(monthly[key] || 0);
    }

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.0/chart.umd.min.js"></script>
        <style>
          body { margin: 0; padding: 0; background: transparent; display: flex; justify-content: center; align-items: center; height: 100vh; font-family: system-ui, sans-serif; }
          .container { width: 100%; max-width: 600px; height: 100%; padding: 8px; display: flex; flex-direction: column; margin: 0 auto; }
          .chart-wrapper { flex: 1; min-height: 200px; width: 100%; }
          canvas { width: 100% !important; height: 100% !important; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="chart-wrapper">
            <canvas id="barChart"></canvas>
          </div>
        </div>
        <script>
          (function() {
            try {
              const ctx = document.getElementById('barChart').getContext('2d');
              new Chart(ctx, {
                type: 'bar',
                data: {
                  labels: ${JSON.stringify(months)},
                  datasets: [{
                    label: 'Total Kunjungan',
                    data: ${JSON.stringify(values)},
                    backgroundColor: ['rgba(185,134,11,0.6)','rgba(185,134,11,0.7)','rgba(185,134,11,0.8)','rgba(185,134,11,0.9)','#B8860B'],
                    borderColor: '#B8860B',
                    borderWidth: 2,
                    borderRadius: 8,
                    barPercentage: 0.6,
                  }]
                },
                options: {
                  indexAxis: 'y',
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: false },
                    tooltip: { enabled: false }
                  },
                  scales: {
                    x: {
                      beginAtZero: true,
                      grid: { color: '#F3F4F6' },
                      ticks: { stepSize: 1 }
                    },
                    y: {
                      grid: { display: false },
                      ticks: {
                        font: { size: 12, weight: 'bold' },
                        color: '#4B5563'
                      }
                    }
                  }
                },
                plugins: [{
                  id: 'barLabels',
                  afterDraw: function(chart) {
                    const ctx = chart.ctx;
                    chart.data.datasets.forEach(function(dataset, i) {
                      const meta = chart.getDatasetMeta(i);
                      meta.data.forEach(function(bar, index) {
                        const data = dataset.data[index];
                        if (data > 0) {
                          ctx.fillStyle = '#B8860B';
                          ctx.font = 'bold 14px system-ui, sans-serif';
                          ctx.textAlign = 'right';
                          ctx.textBaseline = 'middle';
                          ctx.fillText(data, bar.x - 6, bar.y);
                        }
                      });
                    });
                  }
                }]
              });
            } catch (error) {
              document.body.innerHTML = '<div style="color:red;padding:20px;text-align:center;">Chart error</div>';
            }
          })();
        </script>
      </body>
      </html>
    `;
  }, [summary]);

  // ================= API FUNCTIONS =================
  const checkAccess = async () => {
    try {
      const userStorage = await AsyncStorage.getItem("user");
      if (!userStorage) {
        setLoginUser(null);
        setIsLeader(false);
        return;
      }
      const user = JSON.parse(userStorage);
      const leaderStatus = isTeamLeader(user);
      setLoginUser(user);
      setIsLeader(leaderStatus);
    } catch (error) {
      console.log("CHECK ACCESS ERROR:", error);
      setLoginUser(null);
      setIsLeader(false);
    } finally {
      setCheckingAccess(false);
    }
  };

  const fetchTeknisiUsers = async () => {
    try {
      setLoadingUsers(true);
      const token = await AsyncStorage.getItem("token");
      if (!token) {
        Alert.alert("Token tidak ditemukan", "Silakan login ulang.");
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

      const mappedUsers: UserItem[] = userData.map((item: any) => ({
        id: item.id,
        name: item.display_name || item.full_name || item.name || "Tanpa Nama",
        email: item.email || "-",
        nik: item.nik || item.details?.nik || "-",
        role: item.position_name || item.details?.position_name || "-",
        position_name: item.position_name || "",
      }));

      // ⭐ FIX: akun Team Leader sendiri gak pernah muncul di dropdown,
      // soalnya API /api/users?role=Teknisi cuma balikin teknisi bawahan.
      // Tambahin akun leader sendiri (dari loginUser) di paling atas
      // list dan tandain "(Anda)", biar leader juga bisa lihat
      // statistiknya sendiri dan gampang bedain dari bawahan.
      const ownName =
        loginUser?.display_name ||
        loginUser?.full_name ||
        loginUser?.name ||
        "Saya";

      const alreadyInList = loginUser
        ? mappedUsers.some((u) => u.id === loginUser.id)
        : false;

      let finalUsers: UserItem[];

      if (loginUser && alreadyInList) {
        // Kalau ternyata akun leader udah ada di list dari API (kasus
        // leader juga punya role Teknisi), tinggal tandain aja jadi "(Anda)".
        finalUsers = mappedUsers.map((u) =>
          u.id === loginUser.id ? { ...u, name: `${u.name} (Anda)` } : u,
        );
      } else if (loginUser) {
        const ownUser: UserItem = {
          id: loginUser.id,
          name: `${ownName} (Anda)`,
          email: loginUser.email || "-",
          nik: loginUser.nik || loginUser.details?.nik || "-",
          role:
            loginUser.position_name ||
            loginUser.details?.position_name ||
            "Team Leader",
          position_name: loginUser.position_name || "",
        };
        finalUsers = [ownUser, ...mappedUsers];
      } else {
        finalUsers = mappedUsers;
      }

      setTeknisiUsers(finalUsers);
      if (finalUsers.length > 0) {
        const currentUserInList = finalUsers.find(
          (u) => u.id === loginUser?.id,
        );
        setSelectedUser(currentUserInList || finalUsers[0]);
      }
    } catch (error) {
      console.log("FETCH TEKNISI USERS ERROR:", error);
    } finally {
      setLoadingUsers(false);
    }
  };

  const fetchSummary = async () => {
    try {
      setLoading(true);
      const token = await AsyncStorage.getItem("token");
      if (!token) {
        Alert.alert("Token tidak ditemukan", "Silakan login ulang.");
        return;
      }

      let baseUrl = `${Env.API_BASE_URL}/api/visit?status=completed&limit=100`;

      if (isLeader && selectedUser?.id) {
        baseUrl += `&assigned_user_id=${selectedUser.id}`;
      }
      if (!isLeader && loginUser?.id) {
        baseUrl += `&assigned_user_id=${loginUser.id}`;
      }

      // ⭐ FIX: dulu cuma ambil page 1 (maks 100 data), jadi kalau riwayat
      // kunjungan sudah lebih dari 100 (mis. udah jalan berbulan-bulan),
      // bulan-bulan lama (Januari dst) kepotong gak ke-load sama sekali
      // karena data diurutkan terbaru dulu. Sekarang tarik semua halaman.
      let page = 1;
      let lastPage = 1;
      const visits: any[] = [];

      do {
        const url = `${baseUrl}&page=${page}`;
        console.log("📡 FETCH VISIT URL:", url);

        const response = await fetch(url, {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        const result = await response.json();
        console.log("📦 VISIT RESPONSE PAGE", page, result?.data?.pagination);

        visits.push(...(result?.data?.visits || []));
        lastPage = result?.data?.pagination?.last_page || 1;
        page += 1;
      } while (page <= lastPage);

      setAllVisits(visits);
    } catch (error) {
      console.log("FETCH SUMMARY ERROR:", error);
      Alert.alert("Error", "Tidak dapat mengambil data statistik.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    if (isLeader && !selectedUser) return;
    setRefreshing(true);
    fetchSummary();
  }, [isLeader, selectedUser]);

  // ================= HITUNG SUMMARY BERDASARKAN FILTER BULAN + TAHUN =================
  useMemo(() => {
    // ⭐ Statistik 1-3 SELALU dihitung per bulan+tahun yang dipilih (gak ada mode "semua bulan")
    const filtered = allVisits.filter((visit: any) => {
      if (!visit.date) return false;
      const dateParts = visit.date.split("-"); // format: YYYY-MM-DD
      if (dateParts.length !== 3) return false;
      const visitYear = parseInt(dateParts[0], 10);
      const visitMonth = parseInt(dateParts[1], 10);
      return visitMonth === selectedMonth && visitYear === selectedYear;
    });

    const totalVisits = filtered.length;
    let totalDurationMinutes = 0;

    filtered.forEach((visit: any) => {
      const duration = calculateDurationMinutes(
        visit.checkin_at,
        visit.checkout_at,
      );
      totalDurationMinutes += duration;
    });

    const averageDuration =
      totalVisits > 0 ? totalDurationMinutes / totalVisits : 0;
    const totalHours = totalDurationMinutes / 60;

    const monthlyMap: Record<string, number> = {};
    allVisits.forEach((visit: any) => {
      if (visit.date) {
        const dateParts = visit.date.split("-");
        if (dateParts.length === 3) {
          const key = `${dateParts[1]}-${dateParts[0]}`;
          monthlyMap[key] = (monthlyMap[key] || 0) + 1;
        }
      }
    });

    setSummary({
      total_visits: totalVisits,
      average_daily_visit: 0,
      average_visit_duration: averageDuration,
      total_visit_hours: totalHours,
      total_visit_minutes: totalDurationMinutes,
      monthly_total_visits: monthlyMap,
    });
  }, [allVisits, selectedMonth, selectedYear]);

  useEffect(() => {
    checkAccess();
  }, []);

  useEffect(() => {
    if (checkingAccess) return;
    if (isLeader) {
      fetchTeknisiUsers();
    } else {
      setTeknisiUsers([]);
      setSelectedUser(null);
    }
  }, [checkingAccess, isLeader]);

  useEffect(() => {
    if (checkingAccess) return;
    if (isLeader && !selectedUser) return;
    fetchSummary();
  }, [checkingAccess, isLeader, selectedUser]);

  if (checkingAccess) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#B8860B" />
        <Text style={styles.loadingText}>Memeriksa akses...</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#F3F4F6" />
      <Header />

      <ScrollView
        style={{ flex: 1, backgroundColor: "#F3F4F6" }}
        contentContainerStyle={[
          styles.container,
          {
            marginLeft: width >= 1024 ? 260 : 0,
            paddingTop: width < 380 ? 18 : width < 768 ? 50 : 10,
            paddingHorizontal: width < 768 ? 12 : 20,
          },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* ================= HERO ================= */}
        <View style={styles.heroCard}>
          <Text style={styles.heroTitle}>📊 Laporan Statistik</Text>
          <Text style={styles.heroSubtitle}>
            Monitoring statistik kunjungan berdasarkan periode.
          </Text>
        </View>

        {/* ================= DROPDOWN TEKNISI (UNTUK LEADER) ================= */}
        {isLeader && (
          <View style={styles.dropdownWrapper}>
            <Text style={styles.dropdownLabel}>
              <Feather name="users" size={13} color="#6B7280" /> Pilih Teknisi
            </Text>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.dropdownButton}
              onPress={() => setShowUserDropdown(!showUserDropdown)}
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
                      {selectedUser.nik} • {selectedUser.role}
                    </Text>
                  )}
                </View>
              </View>
              {loadingUsers ? (
                <ActivityIndicator size="small" color="#B8860B" />
              ) : (
                <Text style={styles.dropdownArrow}>
                  {showUserDropdown ? "▲" : "▼"}
                </Text>
              )}
            </TouchableOpacity>

            {showUserDropdown && (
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
                        activeOpacity={0.85}
                        style={styles.dropdownItem}
                        onPress={() => {
                          setSelectedUser(user);
                          setShowUserDropdown(false);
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

        {/* ================= DROPDOWN BULAN + TAHUN (SEMUA ROLE) ================= */}
        {/* ⭐ Statistik 1-3 selalu per bulan, jadi filter ini wajib ada buat
            leader (lihat statistik bawahan) maupun teknisi (lihat statistik sendiri) */}
        <View style={styles.periodRow}>
          {/* ================= DROPDOWN BULAN ================= */}
          <View style={[styles.dropdownWrapper, styles.periodDropdown]}>
            <Text style={styles.dropdownLabel}>
              📅 Pilih Bulan
            </Text>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.dropdownButton}
              onPress={() => {
                setShowMonthDropdown(!showMonthDropdown);
                setShowYearDropdown(false);
              }}
            >
              <View style={styles.dropdownButtonLeft}>
                <Text style={styles.dropdownIcon}>📅</Text>
                <View style={styles.dropdownButtonTextContainer}>
                  <Text style={styles.dropdownText}>
                    {MONTH_NAMES_FULL[selectedMonth - 1]}
                  </Text>
                </View>
              </View>
              <Text style={styles.dropdownArrow}>
                {showMonthDropdown ? "▲" : "▼"}
              </Text>
            </TouchableOpacity>

            {showMonthDropdown && (
              <View style={styles.dropdownMenu}>
                <ScrollView nestedScrollEnabled style={{ maxHeight: 300 }}>
                  {MONTH_OPTIONS.map((m) => (
                    <TouchableOpacity
                      key={m.value}
                      activeOpacity={0.85}
                      style={[
                        styles.dropdownItem,
                        selectedMonth === m.value && styles.dropdownItemActive,
                      ]}
                      onPress={() => {
                        setSelectedMonth(m.value);
                        setShowMonthDropdown(false);
                      }}
                    >
                      <View style={styles.dropdownItemLeft}>
                        <Text style={styles.dropdownItemIcon}>📅</Text>
                        <View style={styles.dropdownItemTextContainer}>
                          <Text style={styles.dropdownItemName}>{m.label}</Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>

          {/* ================= DROPDOWN TAHUN ================= */}
          <View style={[styles.dropdownWrapper, styles.periodDropdown]}>
            <Text style={styles.dropdownLabel}>
              📅 Pilih Tahun
            </Text>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.dropdownButton}
              onPress={() => {
                setShowYearDropdown(!showYearDropdown);
                setShowMonthDropdown(false);
              }}
            >
              <View style={styles.dropdownButtonLeft}>
                <Text style={styles.dropdownIcon}>📅</Text>
                <View style={styles.dropdownButtonTextContainer}>
                  <Text style={styles.dropdownText}>{selectedYear}</Text>
                </View>
              </View>
              <Text style={styles.dropdownArrow}>
                {showYearDropdown ? "▲" : "▼"}
              </Text>
            </TouchableOpacity>

            {showYearDropdown && (
              <View style={styles.dropdownMenu}>
                <ScrollView nestedScrollEnabled style={{ maxHeight: 300 }}>
                  {generateYearOptions().map((year) => (
                    <TouchableOpacity
                      key={year}
                      activeOpacity={0.85}
                      style={[
                        styles.dropdownItem,
                        selectedYear === year && styles.dropdownItemActive,
                      ]}
                      onPress={() => {
                        setSelectedYear(year);
                        setShowYearDropdown(false);
                      }}
                    >
                      <View style={styles.dropdownItemLeft}>
                        <Text style={styles.dropdownItemIcon}>📅</Text>
                        <View style={styles.dropdownItemTextContainer}>
                          <Text style={styles.dropdownItemName}>{year}</Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>
        </View>

        {/* ================= INFO AKUN TEKNISI ================= */}
        {!isLeader && (
          <View style={styles.userInfoBox}>
            <Text style={styles.userInfoTitle}>
              <Feather name="sunrise" size={16} color="#B8860B" /> Selamat Datang,{" "}
              {loginUser?.display_name ||
                loginUser?.full_name ||
                loginUser?.name ||
                "Teknisi"}
              !
            </Text>
            <Text style={styles.userInfoText}>
              Berikut adalah statistik kunjungan Anda.
            </Text>
          </View>
        )}

        {/* ================= LOADING ================= */}
        {loading && (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#B8860B" />
            <Text style={styles.loadingText}>Memuat statistik...</Text>
          </View>
        )}

        {/* ================= CARD 1: PIE CHART + 3 STAT ================= */}
        <View style={styles.chartCard}>
          <Text style={styles.chartTitle}>📊 Ringkasan Kunjungan</Text>
          <Text style={styles.chartSubtitle}>
            {MONTH_NAMES_FULL[selectedMonth - 1]} {selectedYear}
          </Text>

          <View style={styles.pieRow}>
            {/* ================= LEFT: 3 STAT CARD ================= */}
            <View style={styles.statsColumn}>
              <View style={styles.statItem}>
                <Feather name="map-pin" size={28} color="#C9992E" />
                <View>
                  <Text style={styles.statNumber}>{summary.total_visits}</Text>
                  <Text style={styles.statLabel}>Total Kunjungan</Text>
                </View>
              </View>
              <View style={styles.statItem}>
                <Feather name="clock" size={28} color="#C9992E" />
                <View>
                  <Text style={styles.statNumber}>
                    {formatDurationMinute(summary.average_visit_duration)}
                  </Text>
                  <Text style={styles.statLabel}>Rata-rata Durasi Visit</Text>
                </View>
              </View>
              <View style={styles.statItem}>
                <Feather name="trending-up" size={28} color="#C9992E" />
                <View>
                  <Text style={styles.statNumber}>
                    {formatDurationMinute(summary.total_visit_minutes)}
                  </Text>
                  <Text style={styles.statLabel}>Total Jam Visit</Text>
                </View>
              </View>
            </View>

            {/* ================= RIGHT: PIE CHART ================= */}
            {Platform.OS === "web" ? (
              // ================= WEB: CHART.JS PIE CHART =================
              <View style={styles.pieWrapper}>
                {summary.total_visits > 0 ||
                summary.average_visit_duration > 0 ||
                summary.total_visit_hours > 0 ? (
                  <iframe
                    srcDoc={pieChartHTML}
                    style={{
                      width: "100%",
                      height: 320,
                      border: "none",
                      borderRadius: 16,
                    }}
                    title="Pie Chart"
                  />
                ) : (
                  <View style={styles.emptyPie}>
                    <Text style={styles.emptyPieText}>Belum ada data</Text>
                  </View>
                )}
              </View>
            ) : (
              // ================= MOBILE: REACT NATIVE DONUT =================
              <View style={styles.pieWrapperNative}>
                {summary.total_visits > 0 ||
                summary.average_visit_duration > 0 ||
                summary.total_visit_hours > 0 ? (
                  <View style={styles.pieContainer}>
                    <View style={styles.donutWrapper}>
                      <View style={styles.donutChart}>
                        {/* ⭐ Total Kunjungan udah ditampilkan di tengah donut,
                            jadi donut cuma isi 2 slice: durasi & jam */}
                        <View
                          style={[
                            styles.donutSegment,
                            {
                              backgroundColor: "#22C55E",
                              transform: [{ rotate: "0deg" }],
                            },
                          ]}
                        />
                        <View
                          style={[
                            styles.donutSegment,
                            {
                              backgroundColor: "#3B82F6",
                              transform: [{ rotate: "180deg" }],
                            },
                          ]}
                        />
                        <View style={styles.donutHole}>
                          <Text style={styles.donutNumber}>
                            {summary.total_visits}
                          </Text>
                          <Text style={styles.donutLabel}>Total</Text>
                        </View>
                      </View>
                    </View>
                    <View style={styles.legendContainer}>
                      <View style={styles.legendItem}>
                        <View
                          style={[
                            styles.legendColor,
                            { backgroundColor: "#22C55E" },
                          ]}
                        />
                        <Text style={styles.legendText}>
                          Durasi:{" "}
                          {formatDurationMinute(summary.average_visit_duration)}
                        </Text>
                      </View>
                      <View style={styles.legendItem}>
                        <View
                          style={[
                            styles.legendColor,
                            { backgroundColor: "#3B82F6" },
                          ]}
                        />
                        <Text style={styles.legendText}>
                          Jam: {formatDurationMinute(summary.total_visit_minutes)}
                        </Text>
                      </View>
                    </View>
                  </View>
                ) : (
                  <View style={styles.emptyPie}>
                    <Text style={styles.emptyPieText}>Belum ada data</Text>
                  </View>
                )}
              </View>
            )}
          </View>
        </View>

        {/* ================= CARD 2: BAR CHART 5 BULAN ================= */}
        <View style={styles.chartCard}>
          <Text style={styles.chartTitle}>📊 Statistik 5 Bulan Terakhir</Text>
          <Text style={styles.chartSubtitle}>Total kunjungan per bulan</Text>

          <View style={styles.barRow}>
            {/* ================= LEFT: RINGKASAN ANGKA ================= */}
            <View style={styles.barSummary}>
              <Text style={styles.barSummaryTitle}>
                📅 5 Bulan Terakhir
              </Text>
              {Object.entries(summary.monthly_total_visits)
                .sort((a, b) => {
                  const [aMonth, aYear] = a[0].split("-");
                  const [bMonth, bYear] = b[0].split("-");
                  if (aYear !== bYear) return parseInt(aYear) - parseInt(bYear);
                  return parseInt(aMonth) - parseInt(bMonth);
                })
                .slice(-5)
                .map(([key, value]) => {
                  const [month, year] = key.split("-");
                  const monthNames = [
                    "Jan",
                    "Feb",
                    "Mar",
                    "Apr",
                    "Mei",
                    "Jun",
                    "Jul",
                    "Agu",
                    "Sep",
                    "Okt",
                    "Nov",
                    "Des",
                  ];
                  const monthName = monthNames[parseInt(month) - 1] || month;
                  return (
                    <View key={key} style={styles.barSummaryItem}>
                      <Text style={styles.barSummaryMonth}>
                        {monthName} {year}
                      </Text>
                      <Text style={styles.barSummaryValue}>{value}</Text>
                    </View>
                  );
                })}
            </View>

            {/* ================= RIGHT: BAR CHART ================= */}
            <View style={styles.barWrapper}>
              {Object.keys(summary.monthly_total_visits).length > 0 ? (
                Platform.OS === "web" ? (
                  <iframe
                    srcDoc={barChartHTML}
                    style={{
                      width: "100%",
                      height: 240,
                      border: "none",
                      borderRadius: 16,
                    }}
                    title="Bar Chart"
                  />
                ) : (
                  <WebView
                    source={{ html: barChartHTML }}
                    style={styles.webviewBar}
                    scrollEnabled={false}
                    javaScriptEnabled={true}
                    domStorageEnabled={true}
                    startInLoadingState={true}
                    renderLoading={() => (
                      <ActivityIndicator size="large" color="#B8860B" />
                    )}
                  />
                )
              ) : (
                <View style={styles.emptyBar}>
                  <Text style={styles.emptyBarText}>
                    Belum ada data 5 bulan terakhir
                  </Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.legendContainer}>
            <View style={styles.legendItem}>
              <View
                style={[styles.legendColor, { backgroundColor: "#B8860B" }]}
              />
              <Text style={styles.legendText}>Total Kunjungan</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

// ================= STYLES =================
const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#F3F4F6",
  },

  container: {
    paddingTop: 10,
    paddingBottom: 120,
    paddingHorizontal: 20,
  },

  loadingContainer: {
    flex: 1,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },

  loadingText: {
    marginTop: 16,
    fontSize: 15,
    color: "#64748B",
  },

  heroCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    padding: 24,
    marginBottom: 20,
  },

  heroTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#C9992E",
  },

  heroSubtitle: {
    marginTop: 8,
    fontSize: 14,
    color: "#64748B",
  },

  userInfoBox: {
    backgroundColor: "#EFF6FF",
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },

  userInfoTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#1D4ED8",
    marginBottom: 4,
  },

  userInfoText: {
    fontSize: 12,
    color: "#1E40AF",
  },

  loadingBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },

  dropdownWrapper: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 20,
    marginBottom: 22,
    zIndex: 30,
  },

  periodRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
  },

  periodDropdown: {
    flex: 1,
    minWidth: 160,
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

  dropdownIcon: {
    fontSize: 20,
    color: "#B8860B",
  },

  dropdownButtonTextContainer: {
    flex: 1,
  },

  dropdownText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },

  dropdownSubText: {
    marginTop: 4,
    fontSize: 12,
    color: "#6B7280",
  },

  dropdownArrow: {
    fontSize: 16,
    color: "#6B7280",
    marginLeft: 12,
  },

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

  dropdownItemIcon: {
    fontSize: 24,
    color: "#9CA3AF",
  },

  dropdownItemTextContainer: {
    flex: 1,
  },

  dropdownItemText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 2,
  },

  dropdownItemName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 2,
  },

  dropdownItemDetail: {
    fontSize: 12,
    color: "#6B7280",
  },

  dropdownItemActive: {
    backgroundColor: "#FFF7E6",
    borderLeftWidth: 3,
    borderLeftColor: "#B8860B",
  },

  chartCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 20,
    marginTop: 8,
    marginBottom: 16,
  },

  chartTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 6,
  },

  chartSubtitle: {
    fontSize: 13,
    color: "#6B7280",
    marginBottom: 16,
  },

  pieRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 16,
  },

  statsColumn: {
    flex: 1,
    minWidth: 160,
    gap: 12,
  },

  statItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F9FAFB",
    padding: 12,
    borderRadius: 16,
  },

  statIcon: {
    fontSize: 28,
  },

  statNumber: {
    fontSize: 20,
    fontWeight: "900",
    color: "#111827",
  },

  statLabel: {
    fontSize: 12,
    color: "#6B7280",
  },

  pieWrapper: {
    flex: 1,
    minWidth: 220,
    minHeight: 320,
    justifyContent: "center",
    alignItems: "center",
  },

  pieWrapperNative: {
    flex: 1,
    minWidth: 200,
    minHeight: 260,
    justifyContent: "center",
    alignItems: "center",
  },

  pieContainer: {
    alignItems: "center",
    justifyContent: "center",
  },

  donutWrapper: {
    width: 150,
    height: 150,
    justifyContent: "center",
    alignItems: "center",
  },

  donutChart: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: "#F3F4F6",
    overflow: "hidden",
    position: "relative",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
  },

  donutSegment: {
    position: "absolute",
    width: 150,
    height: 150,
    borderRadius: 75,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },

  donutHole: {
    position: "absolute",
    top: 35,
    left: 35,
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 4,
    borderWidth: 2,
    borderColor: "#F3F4F6",
  },

  donutNumber: {
    fontSize: 22,
    fontWeight: "800",
    color: "#111827",
    lineHeight: 28,
  },

  donutLabel: {
    fontSize: 10,
    color: "#6B7280",
    marginTop: 0,
  },

  emptyPie: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
  },

  emptyPieText: {
    color: "#9CA3AF",
    fontSize: 14,
  },

  barRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
    alignItems: "flex-start",
  },

  barSummary: {
    flex: 1,
    minWidth: 140,
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },

  barSummaryTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 4,
  },

  barSummaryItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    paddingVertical: 4,
  },

  barSummaryMonth: {
    fontSize: 13,
    color: "#4B5563",
  },

  barSummaryValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#B8860B",
  },

  barWrapper: {
    flex: 1,
    minWidth: 200,
    height: 240,
    marginVertical: 8,
  },

  webviewBar: {
    width: "100%",
    height: 240,
    backgroundColor: "transparent",
  },

  emptyBar: {
    height: 200,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
  },

  emptyBarText: {
    color: "#9CA3AF",
    fontSize: 14,
  },

  legendContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 8,
  },

  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  legendColor: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },

  legendText: {
    fontSize: 12,
    color: "#4B5563",
  },
});
