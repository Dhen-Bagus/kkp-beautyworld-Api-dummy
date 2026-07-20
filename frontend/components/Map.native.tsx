// ================= MAP.NATIVE.TSX =================
import React, { useEffect, useRef, useState } from "react";

import {
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { Env } from "@/config/env";
import { Feather } from "@expo/vector-icons";
import MapView, { Marker } from "react-native-maps";
import type { MapMarkerItem } from "./Map";

// ================= PROPS =================
type Props = {
  lat: number;
  lng: number;
  markers?: MapMarkerItem[];
  onMarkerPress?: (id: string) => void;
};

// ================= COMPONENT =================
export default function MapNative({ lat, lng, markers, onMarkerPress }: Props) {
  const mapRef = useRef<MapView>(null);

  const [mapType, setMapType] = useState<"standard" | "satellite" | "hybrid">(
    "standard",
  );

  // ⭐ FIX: cek API key disimpan di variabel biasa (BUKAN early-return
  // sebelum hooks), karena early-return sebelum useRef/useState/useEffect
  // melanggar Rules of Hooks React (bisa bikin behaviour hooks kacau).
  const hasGoogleMapsKey = Boolean(Env.GOOGLE_MAPS_API_KEY);
  const hasMultipleMarkers = !!markers && markers.length > 0;

  // ================= AUTO FOCUS (SATU LOKASI) =================
  useEffect(() => {
    if (!mapRef.current) return;
    if (!hasGoogleMapsKey) return;
    if (hasMultipleMarkers) return; // biar gak rebutan sama fitToCoordinates

    mapRef.current.animateToRegion(
      {
        latitude: lat,
        longitude: lng,
        latitudeDelta: 0.003,
        longitudeDelta: 0.003,
      },
      1500,
    );
  }, [hasGoogleMapsKey, hasMultipleMarkers, lat, lng]);

  // ================= FIT SEMUA PIN (BANYAK HASIL PENCARIAN) =================
  // ⭐ FITUR BARU: sama kayak di web, kalau lagi nampilin beberapa hasil
  // pencarian sekaligus, kamera peta otomatis nge-zoom biar semua pin
  // kelihatan barengan.
  useEffect(() => {
    if (!mapRef.current || !hasMultipleMarkers) return;

    mapRef.current.fitToCoordinates(
      markers!.map((m) => ({ latitude: m.lat, longitude: m.lng })),
      {
        edgePadding: { top: 60, right: 60, bottom: 60, left: 60 },
        animated: true,
      },
    );
  }, [markers, hasMultipleMarkers]);

  // ================= STREET VIEW =================
  const openStreetView = () => {
    Linking.openURL(
      `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`,
    );
  };

  // ================= FALLBACK KALO API KEY GAK ADA =================
  if (!hasGoogleMapsKey) {
    return (
      <View
        style={[
          styles.map,
          {
            justifyContent: "center",
            alignItems: "center",
            backgroundColor: "#E5E7EB",
            padding: 20,
          },
        ]}
      >
        <Feather
          name="map-pin"
          size={22}
          color="#374151"
          style={{ marginBottom: 6 }}
        />
        <Text
          style={{
            color: "#374151",
            fontWeight: "bold",
            textAlign: "center",
            fontSize: 16,
          }}
        >
          Peta Tidak Dapat Dimuat
        </Text>
        <Text
          style={{
            color: "#6B7280",
            fontSize: 13,
            marginTop: 6,
            textAlign: "center",
            lineHeight: 18,
          }}
        >
          Google Maps API Key belum dikonfigurasi pada environment proyek.
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {/* ================= MAP TYPE ================= */}
      <View style={styles.mapTypeContainer}>
        <TouchableOpacity
          style={[
            styles.mapButton,
            mapType === "standard" && styles.activeButton,
          ]}
          onPress={() => setMapType("standard")}
        >
          <Text
            style={[
              styles.mapButtonText,
              mapType === "standard" && styles.activeText,
            ]}
          >
            Map
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.mapButton,
            mapType === "satellite" && styles.activeButton,
          ]}
          onPress={() => setMapType("satellite")}
        >
          <Text
            style={[
              styles.mapButtonText,
              mapType === "satellite" && styles.activeText,
            ]}
          >
            Satellite
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.mapButton,
            mapType === "hybrid" && styles.activeButton,
          ]}
          onPress={() => setMapType("hybrid")}
        >
          <Text
            style={[
              styles.mapButtonText,
              mapType === "hybrid" && styles.activeText,
            ]}
          >
            Hybrid
          </Text>
        </TouchableOpacity>
      </View>

      {/* ================= MAP ================= */}
      <MapView
        ref={mapRef}
        provider={undefined}
        mapType={mapType}
        showsCompass={true}
        showsBuildings={true}
        showsTraffic={true}
        showsUserLocation={true}
        showsMyLocationButton={true}
        style={styles.map}
        initialRegion={{
          latitude: lat,
          longitude: lng,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        }}
      >
        {hasMultipleMarkers ? (
          // ⭐ Mode banyak pin (hasil pencarian) — tap pin = pilih lokasi itu
          markers!.map((m) => (
            <Marker
              key={m.id}
              coordinate={{ latitude: m.lat, longitude: m.lng }}
              title={m.title}
              pinColor={m.selected ? "#0F766E" : "#DC2626"}
              onPress={() => onMarkerPress?.(m.id)}
            />
          ))
        ) : (
          <Marker
            coordinate={{
              latitude: lat,
              longitude: lng,
            }}
            title="Lokasi Anda"
          />
        )}
      </MapView>

      {/* ================= STREET VIEW ================= */}
      <TouchableOpacity
        style={styles.streetViewButton}
        onPress={openStreetView}
        activeOpacity={0.8}
      >
        <Feather name="user" size={24} color="#0F172A" />
      </TouchableOpacity>
    </View>
  );
}

// ================= STYLE =================
const styles = StyleSheet.create({
  map: {
    flex: 1,
    borderRadius: 20,
  },

  mapTypeContainer: {
    position: "absolute",

    top: 12,
    left: 12,

    zIndex: 999,

    flexDirection: "row",

    backgroundColor: "#FFF",

    borderRadius: 16,

    overflow: "hidden",

    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,

    elevation: 5,
  },

  mapButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },

  activeButton: {
    backgroundColor: "#0F766E",
    shadowColor: "#0F766E",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },

  mapButtonText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#111",
  },

  activeText: {
    color: "#FFF",
    letterSpacing: 0.3,
  },

  streetViewButton: {
    position: "absolute",

    right: 14,
    bottom: 14,

    width: 52,
    height: 52,

    borderRadius: 16,

    backgroundColor: "#FFFFFF",

    justifyContent: "center",
    alignItems: "center",

    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,

    elevation: 8,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
});
