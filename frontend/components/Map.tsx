import { Platform } from "react-native";

import MapNative from "./Map.native";
import MapWeb from "./Map.web";

// ⭐ MarkerItem: dipakai buat nampilin banyak titik lokasi sekaligus di
// peta (misal hasil pencarian "Sozo" yang punya banyak cabang), user bisa
// tap titiknya langsung buat pilih lokasi itu — gak wajib dipakai (kalau
// gak dikasih markers, peta tetap jalan seperti biasa cuma nampilin 1 pin
// di lat/lng utama).
export type MapMarkerItem = {
  id: string;
  lat: number;
  lng: number;
  title?: string;
  selected?: boolean;
};

type Props = {
  lat: number;
  lng: number;
  refreshTrigger?: number;
  markers?: MapMarkerItem[];
  onMarkerPress?: (id: string) => void;
};

export default function Map(props: Props) {
  return Platform.OS === "web" ? (
    <MapWeb {...props} />
  ) : (
    <MapNative {...props} />
  );
}
