// ================= IMPORT =================
import { Env } from "@/config/env";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";

import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { Feather } from "@expo/vector-icons";

// ================= CONSTANTS =================
const SAVED_LOGIN_KEY = "saved_login_data";

// ================= COMPONENT =================
export default function Login() {
  const router = useRouter();

  // ================= STATE =================
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [hasSavedLogin, setHasSavedLogin] = useState(false);

  // ================= LOAD SAVED LOGIN =================
  useEffect(() => {
    loadSavedLogin();
  }, []);

  const loadSavedLogin = async () => {
    try {
      const savedData = await AsyncStorage.getItem(SAVED_LOGIN_KEY);
      if (savedData) {
        const parsed = JSON.parse(savedData);
        setUsername(parsed.username || "");
        setPassword(parsed.password || "");
        setHasSavedLogin(true);
        console.log("✅ Loaded saved login:", parsed.username);
      }
    } catch (error) {
      console.log("Load saved login error:", error);
    }
  };

  // ================= SAVE LOGIN DATA =================
  const saveLoginData = async (username: string, password: string) => {
    try {
      const dataToSave = { username, password };
      await AsyncStorage.setItem(SAVED_LOGIN_KEY, JSON.stringify(dataToSave));
      setHasSavedLogin(true);
      console.log("✅ Saved login data");
    } catch (error) {
      console.log("Save login error:", error);
    }
  };

  // ================= HAPUS SAVED LOGIN =================
  const clearSavedLogin = async () => {
    try {
      await AsyncStorage.removeItem(SAVED_LOGIN_KEY);
      setUsername("");
      setPassword("");
      setHasSavedLogin(false);
      Alert.alert("Berhasil", "Data login tersimpan telah dihapus");
    } catch (error) {
      console.log("Clear saved login error:", error);
    }
  };

  // ================= HANDLE LOGIN =================
  const handleLogin = async () => {
    try {
      if (!username || !password) {
        Alert.alert("Warning", "Username & Password wajib diisi");
        return;
      }

      setLoading(true);

      const response = await fetch(`${Env.API_BASE_URL}/api/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          username,
          password,
          token_name: "Frontend App",
        }),
      });

      const data = await response.json();

      if (response.ok && data?.data?.token) {
        // SIMPAN LOGIN YANG BERHASIL
        await saveLoginData(username, password);

        await AsyncStorage.setItem("token", data.data.token);
        await AsyncStorage.setItem(
          "user",
          JSON.stringify({
            ...data.data.user,
            roles: data.data.roles,
          }),
        );

        Alert.alert("Sukses", "Login berhasil");
        router.replace("/dashboard");
      } else {
        Alert.alert(
          "Login Gagal",
          "Username atau Password salah, silakan cek kembali!",
        );
      }
    } catch (error) {
      console.log(error);
      Alert.alert("Server Error", "Tidak dapat terhubung ke server");
    } finally {
      setLoading(false);
    }
  };

  // ================= UI =================
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      // ⭐ FIX: sebelumnya Android gak dikasih behavior sama sekali
      // (undefined), jadi pas keyboard muncul field password ketutupan.
      // Sekarang pakai "height" di Android biar layar ikut geser ke atas.
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 40 : 0}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          {/* ================= LOGO ================= */}
          <Image
            source={require("../assets/images/logo.png")}
            style={styles.logo}
          />

          {/* ================= TITLE ================= */}
          <Text style={styles.title}>SELAMAT DATANG !</Text>
          <Text style={styles.subtitle}>Silakan Masuk Ke Akun Anda</Text>

          {/* ================= FORM LOGIN ================= */}
          <Text style={styles.label}>NIK / USERNAME</Text>
          <TextInput
            placeholder="Masukkan Username / NIK"
            placeholderTextColor="#999"
            style={styles.input}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
          />

          <Text style={styles.label}>PASSWORD</Text>
          <View style={styles.passwordContainer}>
            <TextInput
              placeholder="Masukkan Password"
              placeholderTextColor="#999"
              secureTextEntry={!showPassword}
              style={styles.passwordInput}
              value={password}
              onChangeText={setPassword}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
              <Feather
                name={showPassword ? "eye-off" : "eye"}
                size={20}
                color="#6B7280"
              />
            </TouchableOpacity>
          </View>

          {/* ================= BUTTON LOGIN ================= */}
          <TouchableOpacity
            style={styles.button}
            onPress={handleLogin}
            disabled={loading}
          >
            <Text style={styles.buttonText}>
              {loading ? "Loading..." : "LOGIN"}
            </Text>
          </TouchableOpacity>

          {/* ================= OPTION: HAPUS DATA TERSIMPAN ================= */}
          {hasSavedLogin && (
            <TouchableOpacity
              style={styles.clearButton}
              onPress={clearSavedLogin}
            >
              <Text style={styles.clearButtonText}>
                Ganti Akun / Hapus Data Login
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ================= STYLES =================
const styles = StyleSheet.create({
  // ================= CONTAINER =================
  container: {
    flexGrow: 1,
    backgroundColor: "#F5F5F5",
    justifyContent: "center",
    padding: 20,
  },

  // ================= CARD =================
  card: {
    width: "100%",
    maxWidth: 500,
    minHeight: 500,
    alignSelf: "center",
    backgroundColor: "#FFF",
    borderRadius: 24,
    padding: 28,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 5,
  },

  // ================= LOGO =================
  logo: {
    width: 230,
    height: 120,
    resizeMode: "contain",
    alignSelf: "center",
    marginBottom: 20,
  },

  // ================= TITLE =================
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#B8860B",
    textAlign: "center",
  },

  subtitle: {
    textAlign: "center",
    color: "#666",
    marginBottom: 32,
    marginTop: 4,
  },

  // ================= LABEL =================
  label: {
    color: "#B8860B",
    marginBottom: 6,
    fontWeight: "bold",
  },

  // ================= INPUT =================
  input: {
    borderWidth: 2,
    borderColor: "#D4AF37",
    borderRadius: 14,
    padding: 14,
    marginBottom: 22,
    backgroundColor: "#FFF",
    fontSize: 14,
    color: "#111827",
  },

  // ================= PASSWORD =================
  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#D4AF37",
    borderRadius: 14,
    paddingHorizontal: 14,
    marginBottom: 16,
    backgroundColor: "#FFF",
  },

  passwordInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,

    color: "#111827",
  },

  eye: {
    fontSize: 18,
  },

  // ================= BUTTON LOGIN =================
  button: {
    backgroundColor: "#0F766E",
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: "center",
    marginTop: 10,
    shadowColor: "#0F766E",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },

  buttonText: {
    fontWeight: "800",
    fontSize: 16,
    color: "#FFFFFF",
    letterSpacing: 0.2,
  },

  // ================= BUTTON CLEAR =================
  clearButton: {
    marginTop: 16,
    paddingVertical: 10,
    alignItems: "center",
  },

  clearButtonText: {
    fontSize: 13,
    color: "#EF4444",
    fontWeight: "500",
  },
});
