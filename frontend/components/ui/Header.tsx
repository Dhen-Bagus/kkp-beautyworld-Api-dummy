// ================= IMPORT =================
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Env } from "@/config/env";

import { usePathname, useRouter } from "expo-router";

import React, { useEffect, useRef, useState } from "react";

import {
  Alert,
  Animated,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

import { Feather } from "@expo/vector-icons";

// ================= MENU CONFIG =================
type MenuItem = {
  path: string;
  label: string;
  icon: keyof typeof Feather.glyphMap;
  leaderOnly?: boolean;
  showDot?: boolean;
};

// ================= COMPONENT =================
export default function Header() {
  const router = useRouter();

  const pathname = usePathname();

  const { width } = useWindowDimensions();

  const isMobile = width < 1024;

  // ================= STATE =================
  const [open, setOpen] = useState(false);

  const [userData, setUserData] = useState<any>(null);

  const [hasNewTask, setHasNewTask] = useState(false);

  const isSidebarOpen = isMobile ? open : true;

  // ================= BURGER AUTO-DIM (HP) =================
  // ⭐ Tombol hamburger di HP: kalau gak disentuh beberapa detik, dia
  // ngecil & transparan ke pojok biar gak terlalu mencolok nutupin
  // konten. Begitu disentuh/ditekan, langsung balik jelas & ukuran
  // normal, terus mulai lagi hitung mundur buat ngecil lagi.
  const burgerAnim = useRef(new Animated.Value(1)).current; // 1 = jelas, 0 = dim
  const burgerDimTimer = useRef<any>(null);

  const scheduleBurgerDim = () => {
    if (burgerDimTimer.current) clearTimeout(burgerDimTimer.current);
    burgerDimTimer.current = setTimeout(() => {
      Animated.timing(burgerAnim, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }).start();
    }, 2500);
  };

  const wakeBurger = () => {
    if (burgerDimTimer.current) clearTimeout(burgerDimTimer.current);
    Animated.timing(burgerAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start();
    scheduleBurgerDim();
  };

  useEffect(() => {
    if (isMobile) {
      scheduleBurgerDim();
    }

    return () => {
      if (burgerDimTimer.current) clearTimeout(burgerDimTimer.current);
    };
  }, [isMobile]);

  // ================= GET USER =================
  useEffect(() => {
    getUser();

    checkNewTask();
  }, []);

  const getUser = async () => {
    try {
      const data = await AsyncStorage.getItem("user");

      if (data) {
        const parsed = JSON.parse(data);

        setUserData(parsed);
      }
    } catch (error) {
      console.log("Get user error:", error);
    }
  };

  // ================= CHECK NEW TASK =================
  const checkNewTask = async () => {
    try {
      const token = await AsyncStorage.getItem("token");

      if (!token) return;

      // Wajib filter assigned_user_id, kalau tidak Team Leader dapat
      // visit milik semua user (bikin titik merah muncul terus).
      const userJson = await AsyncStorage.getItem("user");
      const currentUserId = userJson ? JSON.parse(userJson)?.id : null;
      const visitUrl = currentUserId
        ? `${Env.API_BASE_URL}/api/visit?assigned_user_id=${currentUserId}`
        : `${Env.API_BASE_URL}/api/visit`;

      const response = await fetch(visitUrl, {
        method: "GET",

        headers: {
          Accept: "application/json",

          Authorization: `Bearer ${token}`,
        },
      });

      const json = await response.json();

      const visits = json?.data?.visits || [];

      // ================= PENDING + ON PROGRESS =================
      const pendingTask = visits.some(
        (item: any) =>
          item.status === "pending" || item.status === "in_progress",
      );

      setHasNewTask(pendingTask);
    } catch (error) {
      console.log("Check task error:", error);
    }
  };

  // ================= VALIDASI ROLE =================
  const isLeader = userData?.roles?.includes("Team Leader");

  const isDriver = userData?.roles?.includes("Driver");

  // ================= TEXT DINAMIS =================
  const visitText = isDriver ? "Pengantaran" : "Kunjungan";

  // ================= NAVIGATE =================
  const navigateMenu = (path: any) => {
    router.push(path);

    if (isMobile) {
      setOpen(false);
    }
  };

  // ================= ACTIVE MENU =================
  const isActive = (path: string) => {
    return pathname === path;
  };

  // ================= LOGOUT =================
  const doLogout = async () => {
    try {
      await AsyncStorage.removeItem("user");

      await AsyncStorage.removeItem("token");

      if (isMobile) {
        setOpen(false);
      }

      router.replace("/login");
    } catch (e) {
      console.log("Logout error:", e);
    }
  };

  // ================= CONFIRM LOGOUT =================
  const handleLogout = () => {
    if (Platform.OS === "web") {
      doLogout();
    } else {
      Alert.alert("Logout", "Yakin mau keluar?", [
        {
          text: "Batal",
          style: "cancel",
        },

        {
          text: "Ya",
          onPress: doLogout,
        },
      ]);
    }
  };

  // ================= MENU ITEMS =================
  // Catatan: menu "Verifikasi Wajah" sengaja TIDAK ada di sini, sudah
  // dihapus permanen karena gak dipakai lagi.
  const menuItems: MenuItem[] = [
    { path: "/", label: "Dashboard", icon: "home" },
    {
      path: "/destinasi-route",
      label: "Destinasi / Route",
      icon: "map-pin",
      showDot: hasNewTask,
    },
    {
      path: "/riwayat-kunjungan",
      label: `Riwayat ${visitText}`,
      icon: "clock",
    },
    {
      path: "/laporan-statistik",
      label: "Laporan Statistik",
      icon: "bar-chart-2",
    },
    {
      path: "/buat-tugas-kunjungan",
      label: `Buat Tugas ${visitText}`,
      icon: "file-text",
      leaderOnly: true,
    },
    {
      path: "/tugas-dibuat",
      label: "Tugas Dibuat",
      icon: "clipboard",
      leaderOnly: true,
    },
  ];

  // ================= TOMBOL BACK (HALAMAN SUB-FLOW) =================
  // ⭐ UX FIX: halaman kayak Detail Kunjungan, Preview Kunjungan, Mulai
  // Kunjungan, Laporan Kerja, Absen, Checkout, dll BUKAN menu utama (gak
  // ada di sidebar) — sebelumnya satu-satunya cara balik cuma tombol back
  // fisik Android / swipe iOS, gak ada tombol back yang KELIHATAN di UI.
  // Sekarang: kalau halaman saat ini bukan salah satu menu utama DAN ada
  // riwayat navigasi buat di-back-in, munculin tombol back kecil di
  // sebelah hamburger.
  const mainPaths = menuItems.map((item) => item.path);
  const isSubPage = !mainPaths.includes(pathname);
  const showBackButton = isMobile && isSubPage && router.canGoBack();

  // ================= UI =================
  return (
    <>
      {/* ================= BURGER ================= */}
      {isMobile && (
        <Animated.View
          style={[
            styles.menuButtonWrap,
            {
              opacity: burgerAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.35, 1],
              }),
              transform: [
                {
                  scale: burgerAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.7, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <TouchableOpacity
            style={styles.menuButton}
            activeOpacity={0.8}
            onPressIn={wakeBurger}
            onPress={() => setOpen(!open)}
          >
            <Feather name="menu" size={22} color="#B8860B" />
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* ================= TOMBOL BACK (HALAMAN SUB-FLOW) ================= */}
      {showBackButton && (
        <Animated.View
          style={[
            styles.backButtonWrap,
            {
              opacity: burgerAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.35, 1],
              }),
              transform: [
                {
                  scale: burgerAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.7, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <TouchableOpacity
            style={styles.menuButton}
            activeOpacity={0.8}
            onPressIn={wakeBurger}
            onPress={() => router.back()}
          >
            <Feather name="arrow-left" size={22} color="#B8860B" />
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* ================= SIDEBAR ================= */}
      {isSidebarOpen && (
        <View style={styles.sidebar}>
          {/* ================= LOGO ================= */}
          <Image
            source={require("../../assets/images/logo.png")}
            style={styles.logo}
          />

          {/* ================= MENU TITLE ================= */}
          <Text style={styles.menuTitle}>MENU</Text>

          {/* ================= MENU ITEMS ================= */}
          {menuItems.map((item) => {
            if (item.leaderOnly && !isLeader) return null;

            const active = isActive(item.path);

            return (
              <TouchableOpacity
                key={item.path}
                activeOpacity={0.85}
                style={[styles.card, active && styles.activeCard]}
                onPress={() => navigateMenu(item.path)}
              >
                <View
                  style={[styles.iconWrap, active && styles.iconWrapActive]}
                >
                  <Feather
                    name={item.icon}
                    size={17}
                    color={active ? "#B8860B" : "#6B5B3D"}
                  />
                </View>

                <Text style={[styles.menuText, active && styles.activeText]}>
                  {item.label}
                </Text>

                {/* ================= RED DOT ================= */}
                {item.showDot && <View style={styles.redDot} />}
              </TouchableOpacity>
            );
          })}

          {/* ================= LOGOUT ================= */}
          <TouchableOpacity
            style={styles.logout}
            activeOpacity={0.85}
            onPress={handleLogout}
          >
            <Feather name="log-out" size={17} color="#FFF" />
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>
      )}
    </>
  );
}

// ================= STYLE =================
// ⭐ Palet warna disegarkan biar lebih hidup: dari abu-abu/biru polos ke
// tema gold-warm yang senada sama logo BeautyWorld, plus aksen gradasi
// warna solid yang lebih kontras & shadow lebih kerasa "hidup".
const GOLD = "#C9992E";
const GOLD_DARK = "#B8860B";
const GOLD_SOFT = "#FFF4DA";

const styles = StyleSheet.create({
  // ================= BURGER =================
  menuButtonWrap: {
    position: "absolute",
    top: 20,
    left: 16,
    zIndex: 1000,
  },

  // ⭐ Tombol back nempel di sebelah kanan hamburger (cuma muncul di
  // halaman sub-flow kayak Detail Kunjungan, Mulai Kunjungan, dll).
  backButtonWrap: {
    position: "absolute",
    top: 20,
    left: 66,
    zIndex: 1000,
  },

  menuButton: {
    backgroundColor: "#FFF",
    padding: 10,
    borderRadius: 12,
    elevation: 10,
    shadowColor: GOLD_DARK,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },

  // ================= SIDEBAR =================
  // ⭐ Dasar sidebar putih polos (bukan cream/gold) sesuai request Mas Bagus.
  sidebar: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 260,
    backgroundColor: "#FFFFFF",
    paddingTop: 20,
    paddingHorizontal: 20,
    zIndex: 999,
    borderRightWidth: 1,
    borderRightColor: "#EEEEEE",
  },

  // ================= LOGO =================
  logo: {
    width: 190,
    height: 60,
    resizeMode: "contain",
    alignSelf: "flex-start",
    marginBottom: 24,
  },

  // ================= TITLE =================
  menuTitle: {
    fontWeight: "bold",
    fontSize: 15,
    marginBottom: 12,
    color: GOLD_DARK,
    letterSpacing: 0.8,
  },

  // ================= MENU =================
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 18,
    marginBottom: 12,
    position: "relative",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },

  // ================= ACTIVE =================
  activeCard: {
    backgroundColor: GOLD_SOFT,
    borderWidth: 1.5,
    borderColor: GOLD,
    shadowColor: GOLD,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },

  // ================= ICON BADGE =================
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#F4EEDD",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },

  iconWrapActive: {
    backgroundColor: "#FFE8B8",
  },

  menuText: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    color: "#3F3620",
  },

  activeText: {
    color: GOLD_DARK,
    fontWeight: "bold",
  },

  // ================= RED DOT =================
  redDot: {
    width: 10,
    height: 10,
    borderRadius: 20,
    backgroundColor: "#FF3B3B",
    position: "absolute",
    top: 10,
    right: 10,
  },

  // ================= LOGOUT =================
  logout: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 22,
    backgroundColor: "#E0242F",
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 16,
    shadowColor: "#E0242F",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },

  logoutText: {
    color: "#FFF",
    fontWeight: "bold",
    fontSize: 16,
    letterSpacing: 0.3,
  },
});
