import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  StyleSheet,
  Text,
  View,
} from "react-native";

export default function Home() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  // Animasi masuk buat logo + teks: fade-in + scale-up + geser dikit
  // dari bawah, biar splash-nya kerasa lebih "hidup" bukan cuma nongol
  // statis begitu aja.
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.85)).current;
  const translateAnim = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 650,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 6,
        tension: 60,
        useNativeDriver: true,
      }),
      Animated.timing(translateAnim, {
        toValue: 0,
        duration: 650,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  useEffect(() => {
    const checkLogin = async () => {
      const token = await AsyncStorage.getItem("token");

      // FIX: sebelumnya cek token + pindah halaman ini kelar dalam
      // sepersekian detik (AsyncStorage read-nya cepet banget), jadi
      // logo+nama aplikasi cuma keliatan sekilas doang. Dikasih delay
      // minimal 2.5 detik dulu biar splash brand-nya keliatan jelas
      // sebelum pindah ke dashboard/login.
      const delayMs = 2500;
      await new Promise((resolve) => setTimeout(resolve, delayMs));

      if (token) {
        router.replace("/dashboard");
      } else {
        router.replace("/login");
      }

      setLoading(false);
    };

    checkLogin();
  }, []);

  // Loading screen brand: dikasih dekorasi lingkaran gold transparan di
  // pojok-pojok (kesan modern/branded), logo+teks animasi masuk, font
  // nama aplikasi dibikin lebih tebal (900) + ada garis pemisah gold
  // tipis biar keliatan lebih rapi & "premium".
  return (
    <View style={styles.container}>
      {/* DEKORASI BACKGROUND */}
      <View style={styles.circleTopRight} pointerEvents="none" />
      <View style={styles.circleBottomLeft} pointerEvents="none" />

      <Animated.View
        style={[
          styles.content,
          {
            opacity: fadeAnim,
            transform: [{ scale: scaleAnim }, { translateY: translateAnim }],
          },
        ]}
      >
        <Image
          source={require("@/assets/images/logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />

        <View style={styles.divider} />

        <Text style={styles.appName}>
          ABSENSI DAN LAPORAN{"\n"}KUNJUNGAN BEAUTY WORLD
        </Text>
      </Animated.View>

      <ActivityIndicator size="small" color="#B8860B" style={styles.spinner} />
    </View>
  );
}

const GOLD = "#B8860B";

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 32,
    overflow: "hidden",
  },
  circleTopRight: {
    position: "absolute",
    top: -90,
    right: -70,
    width: 220,
    height: 220,
    borderRadius: 220,
    backgroundColor: "#FFF4DA",
  },
  circleBottomLeft: {
    position: "absolute",
    bottom: -110,
    left: -90,
    width: 260,
    height: 260,
    borderRadius: 260,
    backgroundColor: "#FDF6E7",
  },
  content: {
    alignItems: "center",
  },
  logo: {
    width: 320,
    height: 320 / 3,
  },
  divider: {
    width: 60,
    height: 3,
    borderRadius: 3,
    backgroundColor: GOLD,
    marginTop: 20,
    marginBottom: 20,
  },
  appName: {
    fontSize: 20,
    fontWeight: "900",
    color: "#1F2937",
    textAlign: "center",
    letterSpacing: 0.8,
    lineHeight: 28,
  },
  spinner: {
    position: "absolute",
    bottom: 70,
  },
});
