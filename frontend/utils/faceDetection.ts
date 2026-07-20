// utils/faceDetection.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

// Simpan reference wajah
const FACE_REFERENCE_KEY = "face_reference";

// ================= SIMPAN WAJAH REFERENCE =================
export const saveFaceReference = async (photoUri: string) => {
  try {
    await AsyncStorage.setItem(FACE_REFERENCE_KEY, photoUri);
    console.log("✅ Wajah reference tersimpan");
    return true;
  } catch (error) {
    console.log("❌ Gagal simpan wajah:", error);
    return false;
  }
};

// ================= AMBIL WAJAH REFERENCE =================
export const getFaceReference = async () => {
  try {
    const reference = await AsyncStorage.getItem(FACE_REFERENCE_KEY);
    return reference;
  } catch (error) {
    console.log("❌ Gagal ambil wajah:", error);
    return null;
  }
};

// ================= CEK APAKAH WAJAH SUDAH TERDAFTAR =================
export const isFaceRegistered = async () => {
  const reference = await getFaceReference();
  return reference !== null;
};

// ================= HAPUS WAJAH REFERENCE =================
export const deleteFaceReference = async () => {
  try {
    await AsyncStorage.removeItem(FACE_REFERENCE_KEY);
    console.log("✅ Wajah reference terhapus");
    return true;
  } catch (error) {
    console.log("❌ Gagal hapus wajah:", error);
    return false;
  }
};
