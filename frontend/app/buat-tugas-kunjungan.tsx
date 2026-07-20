// ================= IMPORT =================
import Map from "@/components/Map";
import Header from "@/components/ui/Header";
import { Env } from "@/config/env";

import AsyncStorage from "@react-native-async-storage/async-storage";

import React, { useCallback, useEffect, useRef, useState } from "react";

import { router, useFocusEffect } from "expo-router";

import {
  ActivityIndicator,
  Alert,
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

import { Calendar, LocaleConfig } from "react-native-calendars";

import { Feather } from "@expo/vector-icons";

// ================= CALENDAR CONFIG =================
LocaleConfig.locales["id"] = {
  monthNames: [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ],
  monthNamesShort: [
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
  ],
  dayNames: ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"],
  dayNamesShort: ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"],
  today: "Hari Ini",
};

LocaleConfig.defaultLocale = "id";

function formatDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function formatIndonesia(dateString: string) {
  return new Date(dateString).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// ⭐ REVERSE GEOCODE: API list/detail visit gak pernah balikin "location.address"
// (cuma name/latitude/longitude), jadi buat pertahankan ALAMAT ASLI pas edit,
// kita reverse-geocode dari koordinat asli tugasnya lewat Google Maps —
// hasilnya alamat asli/akurat, bukan cuma nama klinik.
async function reverseGeocodeAddress(
  latitude: number,
  longitude: number,
): Promise<string> {
  try {
    if (!Env.GOOGLE_MAPS_API_KEY) return "";

    const response = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&language=id&key=${Env.GOOGLE_MAPS_API_KEY}`,
    );
    const data = await response.json();

    if (data.status === "OK" && data.results?.length > 0) {
      return data.results[0].formatted_address || "";
    }
    return "";
  } catch (error) {
    console.log("REVERSE GEOCODE ERROR:", error);
    return "";
  }
}

// ================= COMPONENT =================
export default function BuatTugasKunjungan() {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  // ================= REFS =================
  const scrollViewRef = useRef<any>(null);
  const titleInputRef = useRef<any>(null);
  const descInputRef = useRef<any>(null);
  const meetingWithInputRef = useRef<any>(null);
  const customerBtnRef = useRef<any>(null);
  const addressInputRef = useRef<any>(null);
  const timeInputRef = useRef<any>(null);
  const teknisiBtnRef = useRef<any>(null);

  // ================= STATE =================
  const [title, setTitle] = useState("Kunjungan Customer");
  const [description, setDescription] = useState("");
  const [meetingWith, setMeetingWith] = useState("");

  const [visitDate, setVisitDate] = useState(formatDate(new Date()));
  const [visitTime, setVisitTime] = useState(":");
  const [showCalendar, setShowCalendar] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState("-6.23982");
  const [lng, setLng] = useState("106.74453");

  const [teknisiUsers, setTeknisiUsers] = useState<any[]>([]);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const [loading, setLoading] = useState(false);

  // ================= EDIT MODE STATE =================
  const [isEditMode, setIsEditMode] = useState(false);
  const [editTaskId, setEditTaskId] = useState<number | null>(null);

  // ================= ERROR STATE =================
  const [errors, setErrors] = useState({
    title: false,
    description: false,
    meetingWith: false,
    customer: false,
    address: false,
    time: false,
    teknisi: false,
    coord: false,
  });

  const [errorMessages, setErrorMessages] = useState({
    title: "",
    description: "",
    meetingWith: "",
    customer: "",
    address: "",
    time: "",
    teknisi: "",
    coord: "",
  });

  // ================= CEK EDIT MODE =================
  const checkEditMode = async () => {
    try {
      const isEditing = await AsyncStorage.getItem("is_editing_task");
      const editDataStr = await AsyncStorage.getItem("edit_task_data");

      if (isEditing === "true" && editDataStr) {
        const data = JSON.parse(editDataStr);
        console.log("EDIT MODE - Loading data:", data);

        setIsEditMode(true);
        setEditTaskId(data.id);
        setTitle(data.title || "Kunjungan Customer");
        setDescription(data.description || "");
        setMeetingWith(data.meeting_with || "");

        if (data.visit_date) {
          setVisitDate(data.visit_date);
        }

        if (data.visit_time && data.visit_time !== ":") {
          // ⭐ API balikin jam format "HH:mm:ss" (contoh: 20:50:00), tapi form
          // ini cuma pakai format "HH:mm", jadi detiknya harus dipotong biar
          // gak muncul "20:50:00" di field Jam Kunjungan.
          const timeParts = String(data.visit_time).split(":");
          const formattedVisitTime =
            timeParts.length >= 2
              ? `${timeParts[0]}:${timeParts[1]}`
              : data.visit_time;
          setVisitTime(formattedVisitTime);
        }

        if (data.location) {
          setCustomerName(data.location.name || "");

          const editLat = Number(data.location.latitude) || -6.23982;
          const editLng = Number(data.location.longitude) || 106.74453;
          setLat(String(editLat));
          setLng(String(editLng));

          if (data.location.address) {
            // Alamat asli udah tersedia langsung dari data edit
            setAddress(data.location.address);
          } else {
            // ⭐ API gak balikin address, jadi tampilkan nama klinik dulu
            // sambil nunggu, lalu upgrade ke alamat asli hasil reverse-geocode
            // dari koordinat asli tugas ini
            setAddress(data.location.name || "");
            const realAddress = await reverseGeocodeAddress(editLat, editLng);
            if (realAddress) {
              setAddress(realAddress);
            }
          }
        }

        if (data.assigned_user) {
          setSelectedUser(data.assigned_user);
        }

        // Hapus flag setelah di-load
        await AsyncStorage.removeItem("is_editing_task");
        await AsyncStorage.removeItem("edit_task_data");

        Alert.alert(
          "Edit Mode",
          "Silakan edit data tugas, lalu klik Update & Kirim Tugas",
        );
      }
    } catch (error) {
      console.log("CHECK EDIT MODE ERROR:", error);
    }
  };

  // ================= SCROLL KE FIELD =================
  const scrollToField = (ref: any) => {
    if (ref?.current) {
      ref.current.measureLayout(
        scrollViewRef?.current,
        (x: number, y: number) => {
          scrollViewRef?.current?.scrollTo({ y: y - 100, animated: true });
        },
        () => {},
      );
    }
  };

  // ================= VALIDASI FORM =================
  const validateForm = () => {
    setErrors({
      title: false,
      description: false,
      meetingWith: false,
      customer: false,
      address: false,
      time: false,
      teknisi: false,
      coord: false,
    });
    setErrorMessages({
      title: "",
      description: "",
      meetingWith: "",
      customer: "",
      address: "",
      time: "",
      teknisi: "",
      coord: "",
    });

    if (!title.trim()) {
      setErrors((prev) => ({ ...prev, title: true }));
      setErrorMessages((prev) => ({
        ...prev,
        title: "Judul tugas wajib diisi",
      }));
      scrollToField(titleInputRef);
      return false;
    }

    if (!description.trim()) {
      setErrors((prev) => ({ ...prev, description: true }));
      setErrorMessages((prev) => ({
        ...prev,
        description: "Deskripsi tugas wajib diisi",
      }));
      scrollToField(descInputRef);
      return false;
    }

    if (!meetingWith.trim()) {
      setErrors((prev) => ({ ...prev, meetingWith: true }));
      setErrorMessages((prev) => ({
        ...prev,
        meetingWith: "PIC / Bertemu Dengan wajib diisi",
      }));
      scrollToField(meetingWithInputRef);
      return false;
    }

    if (!customerName.trim()) {
      setErrors((prev) => ({ ...prev, customer: true }));
      setErrorMessages((prev) => ({
        ...prev,
        customer: "Customer / Klinik wajib dipilih",
      }));
      scrollToField(customerBtnRef);
      return false;
    }

    if (!address.trim()) {
      setErrors((prev) => ({ ...prev, address: true }));
      setErrorMessages((prev) => ({
        ...prev,
        address: "Alamat customer wajib diisi",
      }));
      scrollToField(addressInputRef);
      return false;
    }

    const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (!timeRegex.test(visitTime)) {
      setErrors((prev) => ({ ...prev, time: true }));
      setErrorMessages((prev) => ({
        ...prev,
        time: "Format jam harus HH:mm (contoh: 09:00)",
      }));
      scrollToField(timeInputRef);
      return false;
    }

    if (!selectedUser) {
      setErrors((prev) => ({ ...prev, teknisi: true }));
      setErrorMessages((prev) => ({
        ...prev,
        teknisi: "Pilih teknisi terlebih dahulu",
      }));
      scrollToField(teknisiBtnRef);
      return false;
    }

    const latitude = Number(lat);
    const longitude = Number(lng);
    if (isNaN(latitude) || isNaN(longitude)) {
      setErrors((prev) => ({ ...prev, coord: true }));
      setErrorMessages((prev) => ({
        ...prev,
        coord: "Latitude dan longitude harus berupa angka",
      }));
      return false;
    }

    return true;
  };

  // ================= LOAD TEKNISI USERS =================
  const getTeknisiUsers = async () => {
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
      console.log("GET TEKNISI USERS RESPONSE :", result);

      if (response.ok && result.status === "success") {
        let userData = result.data || [];
        const mappedUsers = userData.map((item: any) => ({
          id: item.id,
          full_name:
            item.display_name || item.full_name || item.name || "Tanpa Nama",
          email: item.email || "-",
          nik: item.nik || item.details?.nik || "-",
          role: item.position_name || item.details?.position_name || "-",
        }));

        setTeknisiUsers(mappedUsers);
      } else {
        Alert.alert("Gagal", result.message || "Gagal mengambil data teknisi.");
      }
    } catch (error) {
      console.log("GET TEKNISI USERS ERROR :", error);
      Alert.alert("Error", "Tidak dapat mengambil data teknisi.");
    } finally {
      setLoadingUsers(false);
    }
  };

  // ================= LOAD DATA SAAT FOKUS =================
  useFocusEffect(
    useCallback(() => {
      const loadData = async () => {
        try {
          await checkEditMode();

          const locationData = await AsyncStorage.getItem("selectedLocation");
          if (locationData) {
            const location = JSON.parse(locationData);
            console.log("LOCATION :", location);
            setCustomerName(location.name || "");
            setAddress(location.address || "");
            setLat(String(location.lat ?? location.latitude ?? ""));
            setLng(String(location.lng ?? location.longitude ?? ""));
            await AsyncStorage.removeItem("selectedLocation");
          }

          const savedTitle = await AsyncStorage.getItem("temp_title");
          const savedMeetingWith =
            await AsyncStorage.getItem("temp_meetingWith");
          const savedDescription =
            await AsyncStorage.getItem("temp_description");

          if (savedTitle) {
            setTitle(savedTitle);
            await AsyncStorage.removeItem("temp_title");
          }
          if (savedMeetingWith) {
            setMeetingWith(savedMeetingWith);
            await AsyncStorage.removeItem("temp_meetingWith");
          }
          if (savedDescription) {
            setDescription(savedDescription);
            await AsyncStorage.removeItem("temp_description");
          }
        } catch (error) {
          console.log("LOAD DATA ERROR :", error);
        }
      };

      loadData();
    }, []),
  );

  useEffect(() => {
    getTeknisiUsers();
  }, []);

  const currentYear = new Date().getFullYear();

  // ================= UPDATE TUGAS (EDIT MODE) =================
  const updateVisit = async () => {
    if (!validateForm()) {
      return;
    }

    try {
      setLoading(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Token tidak ditemukan", "Silakan login ulang.");
        return;
      }

      const latitude = Number(lat);
      const longitude = Number(lng);

      const payload = {
        title,
        description,
        meeting_with: meetingWith,
        visit_date: visitDate,
        visit_time: visitTime,
        location: {
          name: customerName,
          address,
          latitude,
          longitude,
        },
        assigned_user_id: selectedUser.id,
      };

      console.log("UPDATE VISIT PAYLOAD :", JSON.stringify(payload, null, 2));

      const response = await fetch(
        `${Env.API_BASE_URL}/api/visit/${editTaskId}`,
        {
          method: "PUT",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        },
      );

      const result = await response.json();
      console.log("UPDATE VISIT RESPONSE :", result);

      if (response.ok) {
        // UPDATE STORAGE LOKAL
        const myCreatedTasks = await AsyncStorage.getItem("my_created_tasks");
        let tasksList = myCreatedTasks ? JSON.parse(myCreatedTasks) : [];

        const updatedTasksList = tasksList.map((task: any) => {
          if (task.id === editTaskId || task.visit_id === editTaskId) {
            return {
              ...task,
              title,
              description,
              meeting_with: meetingWith,
              visit_date: visitDate,
              visit_time: visitTime,
              location: {
                name: customerName,
                address,
                latitude: Number(lat),
                longitude: Number(lng),
              },
              assigned_user: {
                id: selectedUser.id,
                full_name: selectedUser.full_name,
                nik: selectedUser.nik,
                role: selectedUser.role,
              },
            };
          }
          return task;
        });

        await AsyncStorage.setItem(
          "my_created_tasks",
          JSON.stringify(updatedTasksList),
        );

        Alert.alert("Berhasil", "Tugas berhasil diupdate");
        setIsEditMode(false);
        setEditTaskId(null);
        router.replace("/tugas-dibuat");
      } else {
        Alert.alert("Gagal", result?.message || "Gagal mengupdate tugas");
      }
    } catch (error) {
      console.log("UPDATE VISIT ERROR:", error);
      Alert.alert("Error", "Tidak dapat terhubung ke server");
    } finally {
      setLoading(false);
    }
  };

  // ================= CREATE TUGAS =================
  const createVisit = async () => {
    if (!validateForm()) {
      return;
    }

    try {
      setLoading(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Token tidak ditemukan", "Silakan login ulang.");
        return;
      }

      const latitude = Number(lat);
      const longitude = Number(lng);

      const payload = {
        title,
        description,
        meeting_with: meetingWith,
        visit_date: visitDate,
        visit_time: visitTime,
        location: {
          name: customerName,
          address,
          latitude,
          longitude,
        },
        assigned_user_id: selectedUser.id,
      };

      console.log("CREATE VISIT PAYLOAD :", JSON.stringify(payload, null, 2));

      const response = await fetch(`${Env.API_BASE_URL}/api/visit`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();
      console.log("CREATE VISIT RESPONSE :", result);

      if (response.ok) {
        const myCreatedTasks = await AsyncStorage.getItem("my_created_tasks");
        let tasksList = myCreatedTasks ? JSON.parse(myCreatedTasks) : [];

        const newTask = {
          id: result.data?.visit_id || Date.now(),
          visit_id: result.data?.visit_id,
          title,
          description,
          meeting_with: meetingWith,
          visit_date: visitDate,
          visit_time: visitTime,
          location: {
            name: customerName,
            address,
            latitude: Number(lat),
            longitude: Number(lng),
          },
          assigned_user: {
            id: selectedUser.id,
            full_name: selectedUser.full_name,
            nik: selectedUser.nik,
            role: selectedUser.role,
          },
          status: "pending",
          created_at: new Date().toISOString(),
        };

        tasksList.unshift(newTask);
        await AsyncStorage.setItem(
          "my_created_tasks",
          JSON.stringify(tasksList),
        );

        Alert.alert("Berhasil", "Tugas berhasil dibuat");
        router.replace("/tugas-dibuat");
      } else {
        Alert.alert("Gagal", result?.message || "Gagal membuat tugas");
      }
    } catch (error) {
      console.log("CREATE VISIT ERROR:", error);
      Alert.alert("Error", "Tidak dapat terhubung ke server");
    } finally {
      setLoading(false);
    }
  };

  // ================= HANDLE SUBMIT =================
  const handleSubmit = () => {
    if (isEditMode) {
      updateVisit();
    } else {
      createVisit();
    }
  };

  // ⭐ UX FIX: form panjang ini (Judul, Deskripsi, PIC, Alamat, dll) belum
  // dibungkus KeyboardAvoidingView — di iOS field paling bawah bisa
  // ketutupan keyboard pas lagi diketik. Disamain sama fix di laporan-kerja.
  return (
    <View style={{ flex: 1 }}>
      <Header />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 80 : 0}
      >
      <ScrollView
        ref={scrollViewRef}
        style={{
          marginLeft: width >= 1024 ? 260 : 0,
          backgroundColor: "#F3F4F6",
        }}
        contentContainerStyle={[
          styles.container,
          isMobile && {
            paddingTop: width < 380 ? 18 : 50,
            paddingHorizontal: 12,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.heroCard}>
          <Text style={styles.heroTitle}>
            {isEditMode ? "✏️ Edit Tugas Kunjungan" : "📑 Buat Tugas Kunjungan"}
          </Text>
          <Text style={styles.heroSubtitle}>
            {isEditMode
              ? "Edit tugas kunjungan yang sudah dibuat"
              : "Team Leader dapat membuat tugas kunjungan untuk karyawan."}
          </Text>
        </View>

        <View style={styles.card}>
          {/* ================= JUDUL TUGAS ================= */}
          <Text style={styles.label}>
            <Feather name="edit-3" size={12} color="#374151" /> Judul Tugas *
          </Text>
          <TextInput
            ref={titleInputRef}
            style={[styles.input, errors.title && styles.inputError]}
            value={title}
            onChangeText={(text) => {
              setTitle(text);
              setErrors((prev) => ({ ...prev, title: false }));
              setErrorMessages((prev) => ({ ...prev, title: "" }));
            }}
            placeholder="Contoh : Maintenance Customer"
            placeholderTextColor="#9CA3AF"
          />
          {errorMessages.title ? (
            <Text style={styles.errorText}>
              <Feather name="alert-triangle" size={12} color="#DC2626" /> {errorMessages.title}
            </Text>
          ) : null}

          {/* ================= DESKRIPSI TUGAS ================= */}
          <Text style={styles.label}>
            <Feather name="file-text" size={12} color="#374151" /> Deskripsi Tugas *
          </Text>
          <TextInput
            ref={descInputRef}
            style={[
              styles.input,
              styles.textAreaAuto,
              errors.description && styles.inputError,
            ]}
            multiline
            value={description}
            onChangeText={(text) => {
              setDescription(text);
              setErrors((prev) => ({ ...prev, description: false }));
              setErrorMessages((prev) => ({ ...prev, description: "" }));
            }}
            placeholder="Contoh : Maintenance alat kecantikan"
            placeholderTextColor="#9CA3AF"
            numberOfLines={1}
          />
          {errorMessages.description ? (
            <Text style={styles.errorText}>
              <Feather name="alert-triangle" size={12} color="#DC2626" /> {errorMessages.description}
            </Text>
          ) : null}

          {/* ================= PIC / MEETING WITH ================= */}
          <Text style={styles.label}>
            <Feather name="user" size={12} color="#374151" /> PIC / Bertemu Dengan *
          </Text>
          <TextInput
            ref={meetingWithInputRef}
            style={[styles.input, errors.meetingWith && styles.inputError]}
            value={meetingWith}
            onChangeText={(text) => {
              setMeetingWith(text);
              setErrors((prev) => ({ ...prev, meetingWith: false }));
              setErrorMessages((prev) => ({ ...prev, meetingWith: "" }));
            }}
            placeholder="Nama PIC yang akan ditemui"
            placeholderTextColor="#9CA3AF"
          />
          {errorMessages.meetingWith ? (
            <Text style={styles.errorText}>
              <Feather name="alert-triangle" size={12} color="#DC2626" /> {errorMessages.meetingWith}
            </Text>
          ) : null}

          {/* ================= CARI CUSTOMER ================= */}
          <Text style={styles.label}>
            <Feather name="map-pin" size={12} color="#374151" /> Cari Customer / Klinik *
          </Text>
          <Text style={styles.helperText}>
            Cari customer maka nama dan alamat akan terisi otomatis.
          </Text>

          <TouchableOpacity
            ref={customerBtnRef}
            onPress={async () => {
              await AsyncStorage.setItem("temp_title", title);
              await AsyncStorage.setItem("temp_meetingWith", meetingWith);
              await AsyncStorage.setItem("temp_description", description);
              router.push("/pilih-lokasi");
            }}
            style={[styles.searchButton, errors.customer && styles.inputError]}
          >
            <Text style={styles.searchButtonText}>
              Cari Customer di Google Maps
            </Text>
          </TouchableOpacity>
          {errorMessages.customer ? (
            <Text style={styles.errorText}>
              <Feather name="alert-triangle" size={12} color="#DC2626" /> {errorMessages.customer}
            </Text>
          ) : null}

          {/* Customer Terpilih */}
          {customerName ? (
            <View style={styles.customerNameBox}>
              <Text style={styles.customerNameLabel}>
                <Feather name="home" size={12} color="#0F766E" /> Customer / Klinik Terpilih
              </Text>
              <Text style={styles.customerNameValue}>{customerName}</Text>
            </View>
          ) : null}

          {/* ================= ALAMAT LENGKAP ================= */}
          <Text style={styles.label}>
            <Feather name="map-pin" size={12} color="#374151" /> Alamat Lengkap *
          </Text>
          <TextInput
            ref={addressInputRef}
            style={[
              styles.input,
              styles.textArea,
              errors.address && styles.inputError,
            ]}
            multiline
            value={address}
            onChangeText={(text) => {
              setAddress(text);
              setErrors((prev) => ({ ...prev, address: false }));
              setErrorMessages((prev) => ({ ...prev, address: "" }));
            }}
            placeholder="Otomatis terisi setelah pilih customer"
            placeholderTextColor="#9CA3AF"
          />
          {errorMessages.address ? (
            <Text style={styles.errorText}>
              <Feather name="alert-triangle" size={12} color="#DC2626" /> {errorMessages.address}
            </Text>
          ) : null}

          {/* ================= LATITUDE & LONGITUDE ================= */}
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>
                <Feather name="globe" size={12} color="#374151" /> Latitude
              </Text>
              <TextInput
                style={[
                  styles.input,
                  styles.coordInput,
                  errors.coord && styles.inputError,
                ]}
                value={lat}
                onChangeText={(text) => {
                  setLat(text);
                  setErrors((prev) => ({ ...prev, coord: false }));
                  setErrorMessages((prev) => ({ ...prev, coord: "" }));
                }}
                keyboardType="numeric"
                placeholder="Latitude"
                placeholderTextColor="#9CA3AF"
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.label}>
                <Feather name="globe" size={12} color="#374151" /> Longitude
              </Text>
              <TextInput
                style={[
                  styles.input,
                  styles.coordInput,
                  errors.coord && styles.inputError,
                ]}
                value={lng}
                onChangeText={(text) => {
                  setLng(text);
                  setErrors((prev) => ({ ...prev, coord: false }));
                  setErrorMessages((prev) => ({ ...prev, coord: "" }));
                }}
                keyboardType="numeric"
                placeholder="Longitude"
                placeholderTextColor="#9CA3AF"
              />
            </View>
          </View>
          {errorMessages.coord ? (
            <Text style={styles.errorText}>
              <Feather name="alert-triangle" size={12} color="#DC2626" /> {errorMessages.coord}
            </Text>
          ) : null}

          {/* ================= MAP ================= */}
          <View style={styles.mapBox}>
            <Map lat={Number(lat) || -6.23982} lng={Number(lng) || 106.74453} />
          </View>

          {/* ================= PILIH TEKNISI ================= */}
          <Text style={styles.label}>
            <Feather name="users" size={12} color="#374151" /> Buat Tugas Untuk *
          </Text>

          <TouchableOpacity
            ref={teknisiBtnRef}
            activeOpacity={0.85}
            style={[styles.dropdownButton, errors.teknisi && styles.inputError]}
            onPress={() => setShowDropdown(!showDropdown)}
            disabled={loadingUsers}
          >
            <View style={styles.dropdownButtonLeft}>
              <Feather name="user" size={20} color="#B8860B" />
              <View style={styles.dropdownButtonTextContainer}>
                <Text style={styles.dropdownTitle}>
                  {loadingUsers
                    ? "Memuat teknisi..."
                    : selectedUser
                      ? selectedUser.full_name
                      : "Pilih Teknisi"}
                </Text>
                {selectedUser && (
                  <Text style={styles.dropdownSubtitle}>
                    {selectedUser.nik} • {selectedUser.role}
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
          {errorMessages.teknisi ? (
            <Text style={styles.errorText}>
              <Feather name="alert-triangle" size={12} color="#DC2626" /> {errorMessages.teknisi}
            </Text>
          ) : null}

          {/* Dropdown Menu */}
          {showDropdown && (
            <View style={styles.dropdownMenu}>
              <ScrollView nestedScrollEnabled style={{ maxHeight: 320 }}>
                {teknisiUsers.length === 0 ? (
                  <View style={styles.dropdownItem}>
                    <Text style={styles.dropdownItemName}>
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
                        setShowDropdown(false);
                        setErrors((prev) => ({ ...prev, teknisi: false }));
                        setErrorMessages((prev) => ({ ...prev, teknisi: "" }));
                      }}
                    >
                      <View style={styles.dropdownItemLeft}>
                        <Feather name="user" size={24} color="#9CA3AF" />
                        <View style={styles.dropdownItemTextContainer}>
                          <Text style={styles.dropdownItemName}>
                            {user.full_name}
                          </Text>
                          <Text style={styles.dropdownItemDetail}>
                            NIK: {user.nik} • {user.role}
                          </Text>
                          <Text style={styles.dropdownItemDetail}>
                            {user.email}
                          </Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                  ))
                )}
              </ScrollView>
            </View>
          )}

          {/* Info Karyawan Terpilih */}
          {selectedUser && (
            <View style={styles.selectedUserBox}>
              <Text style={styles.selectedUserTitle}>
                Data Karyawan Terpilih
              </Text>
              <Text style={styles.selectedUserText}>
                Nama: {selectedUser.full_name}
              </Text>
              <Text style={styles.selectedUserText}>
                NIK: {selectedUser.nik}
              </Text>
              <Text style={styles.selectedUserText}>
                Role: {selectedUser.role}
              </Text>
              <Text style={styles.selectedUserText}>
                Email: {selectedUser.email}
              </Text>
            </View>
          )}

          {/* ================= TANGGAL KUNJUNGAN ================= */}
          <Text style={styles.label}>📅 Tanggal Kunjungan *</Text>

          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.selectWrapper}
            onPress={() => setShowCalendar(!showCalendar)}
          >
            <View style={styles.selectIconButton}>
              <Text style={styles.selectIcon}>📅</Text>
            </View>
            <View style={styles.selectTextBox}>
              <Text style={styles.timeText}>
                Silahkan pilih tanggal kunjungan
              </Text>
            </View>
            <Text style={styles.dropdownArrow}>{showCalendar ? "▲" : "▼"}</Text>
          </TouchableOpacity>

          {/* Calendar */}
          {showCalendar && (
            <View style={styles.calendarContainer}>
              <Calendar
                current={visitDate}
                minDate={`${currentYear}-01-01`}
                maxDate={`${currentYear}-12-31`}
                markedDates={{
                  [visitDate]: {
                    selected: true,
                    selectedColor: "#16A34A",
                  },
                }}
                onDayPress={(day) => {
                  setVisitDate(day.dateString);
                  setShowCalendar(false);
                }}
                theme={{
                  todayTextColor: "#16A34A",
                  arrowColor: "#16A34A",
                  textMonthFontWeight: "700",
                  textDayHeaderFontWeight: "700",
                  textDayFontSize: 13,
                  textMonthFontSize: 16,
                }}
              />
            </View>
          )}

          {/* Selected Date Display */}
          <View style={styles.selectedDateBox}>
            <Text style={styles.selectedDateText}>
              📅 {formatIndonesia(visitDate)}
            </Text>
          </View>

          {/* ================= JAM KUNJUNGAN ================= */}
          <Text style={styles.label}>
            🕐 Jam Kunjungan *
          </Text>

          <TextInput
            ref={timeInputRef}
            style={[styles.input, errors.time && styles.inputError]}
            value={visitTime}
            onChangeText={(text) => {
              const numbers = text.replace(/\D/g, "").slice(0, 4);
              if (numbers.length <= 2) {
                setVisitTime(`${numbers}:`);
              } else {
                setVisitTime(`${numbers.slice(0, 2)}:${numbers.slice(2)}`);
              }
              setErrors((prev) => ({ ...prev, time: false }));
              setErrorMessages((prev) => ({ ...prev, time: "" }));
            }}
            placeholder="Contoh: 09:00"
            keyboardType="numeric"
            maxLength={5}
          />
          <Text style={styles.timeHint}>Format jam: 24jam (contoh: 09:00)</Text>
          {errorMessages.time ? (
            <Text style={styles.errorText}>
              <Feather name="alert-triangle" size={12} color="#DC2626" /> {errorMessages.time}
            </Text>
          ) : null}

          {/* ================= TOMBOL SUBMIT ================= */}
          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleSubmit}
            disabled={loading}
          >
            <Text style={styles.buttonText}>
              {loading
                ? "Loading..."
                : isEditMode
                  ? "Update & Kirim Tugas"
                  : "Simpan & Kirim Tugas"}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// ================= STYLES =================
const styles = StyleSheet.create({
  container: {
    paddingTop: 10,
    paddingBottom: 120,
    paddingHorizontal: 20,
    maxWidth: 1150,
    width: "100%",
    alignSelf: "center",
  },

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
  heroTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#C9992E",
  },
  heroSubtitle: {
    marginTop: 10,
    color: "#6B7280",
    fontSize: 15,
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 30,
    padding: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  label: {
    marginTop: 18,
    marginBottom: 10,
    fontWeight: "700",
    fontSize: 15,
    color: "#111827",
  },
  input: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 14,
    fontSize: 15,
    color: "#111827",
  },
  inputError: {
    borderColor: "#DC2626",
    borderWidth: 2,
    backgroundColor: "#FEF2F2",
  },
  errorText: {
    color: "#DC2626",
    fontSize: 12,
    marginTop: 6,
    marginLeft: 4,
  },
  textArea: {
    minHeight: 110,
    textAlignVertical: "top",
    paddingTop: 16,
  },
  textAreaAuto: {
    minHeight: 50,
    textAlignVertical: "top",
    paddingTop: 14,
  },
  helperText: {
    color: "#6B7280",
    fontSize: 13,
    marginBottom: 10,
    lineHeight: 18,
  },
  searchButton: {
    backgroundColor: "#1D4ED8",
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 16,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
    shadowColor: "#1D4ED8",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  searchButtonText: {
    color: "#FFF",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
  customerNameBox: {
    backgroundColor: "#F0FDF4",
    borderRadius: 20,
    padding: 16,
    marginTop: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#22C55E",
  },
  customerNameLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#166534",
    marginBottom: 6,
  },
  customerNameValue: {
    fontSize: 18,
    fontWeight: "800",
    color: "#16A34A",
  },
  row: {
    flexDirection: "row",
    gap: 12,
  },
  coordInput: {
    color: "#DC2626",
    fontWeight: "600",
  },
  mapBox: {
    height: 300,
    borderRadius: 28,
    overflow: "hidden",
    marginTop: 20,
    marginBottom: 10,
  },
  dropdownButton: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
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
  dropdownTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  dropdownSubtitle: {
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
  selectedUserBox: {
    backgroundColor: "#F9FAFB",
    borderRadius: 18,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  selectedUserTitle: {
    fontWeight: "800",
    color: "#111827",
    marginBottom: 8,
  },
  selectedUserText: {
    color: "#374151",
    fontSize: 14,
    marginBottom: 4,
  },
  selectWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 18,
    overflow: "hidden",
    minHeight: 72,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  selectIconButton: {
    width: 72,
    height: 72,
    alignItems: "center",
    justifyContent: "center",
    borderRightWidth: 1,
    borderRightColor: "#E5E7EB",
    backgroundColor: "#F3F4F6",
  },
  selectIcon: {
    fontSize: 28,
  },
  selectTextBox: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  timeText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
    textTransform: "capitalize",
  },
  calendarContainer: {
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: 20,
    overflow: "hidden",
    alignSelf: "center",
    width: "100%",
    maxWidth: 500,
  },
  selectedDateBox: {
    marginTop: 12,
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  selectedDateText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  timeHint: {
    color: "#6B7280",
    fontSize: 13,
    marginTop: 8,
  },
  button: {
    backgroundColor: "#0F766E",
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 32,
    shadowColor: "#0F766E",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  buttonDisabled: {
    backgroundColor: "#9CA3AF",
    opacity: 0.7,
    shadowOpacity: 0,
    elevation: 0,
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 16,
    letterSpacing: 0.2,
  },
});
