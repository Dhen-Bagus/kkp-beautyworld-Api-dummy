// ================= IMPORT =================
import { useEffect, useRef } from "react";

import { GoogleMap, Marker, useJsApiLoader } from "@react-google-maps/api";

import { Env } from "@/config/env";
import type { MapMarkerItem } from "./Map";

// ================= PROPS =================
type Props = {
  lat: number;
  lng: number;
  refreshTrigger?: number;
  markers?: MapMarkerItem[];
  onMarkerPress?: (id: string) => void;
};

// ================= COMPONENT =================
export default function MapWeb({
  lat,
  lng,
  refreshTrigger,
  markers,
  onMarkerPress,
}: Props) {
  const mapRef = useRef<any>(null);

  const center = {
    lat,
    lng,
  };

  const hasMultipleMarkers = !!markers && markers.length > 0;

  // ================= GOOGLE MAPS LOADER =================
  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: Env.GOOGLE_MAPS_API_KEY,
  });

  // ================= REFRESH ANIMATION (SATU LOKASI) =================
  useEffect(() => {
    if (!mapRef.current) return;
    // Kalau lagi nampilin banyak titik hasil pencarian, biarin fit-bounds
    // di effect di bawah yang atur kamera, jangan dobel sama animasi zoom
    // buat 1 titik ini.
    if (hasMultipleMarkers) return;

    const map = mapRef.current;

    map.panTo({
      lat,
      lng,
    });

    let zoom = map.getZoom() || 15;

    if (zoom > 15) {
      map.setZoom(15);
    }

    const interval = setInterval(() => {
      zoom += 1;

      map.setZoom(zoom);

      if (zoom >= 19) {
        clearInterval(interval);
      }
    }, 150);

    return () => clearInterval(interval);
  }, [refreshTrigger, lat, lng, hasMultipleMarkers]);

  // ================= FIT BOUNDS (BANYAK TITIK HASIL PENCARIAN) =================
  // ⭐ FITUR BARU: kalau lagi nampilin beberapa hasil pencarian sekaligus
  // (kayak "Sozo" yang punya banyak cabang), kamera peta otomatis di-zoom
  // out/pan biar SEMUA pin kelihatan sekaligus di layar — persis kayak
  // Google Maps asli pas nyari sesuatu.
  useEffect(() => {
    if (!mapRef.current || !hasMultipleMarkers) return;

    const google = (window as any).google;
    if (!google?.maps) return;

    const bounds = new google.maps.LatLngBounds();
    markers!.forEach((m) => {
      bounds.extend({ lat: m.lat, lng: m.lng });
    });

    mapRef.current.fitBounds(bounds, 60);
  }, [markers, hasMultipleMarkers]);

  // ================= LOADING =================
  if (!isLoaded) {
    return null;
  }

  // ================= UI =================
  return (
    <GoogleMap
      mapContainerStyle={{
        width: "100%",
        height: "100%",
        borderRadius: "20px",
      }}
      center={center}
      zoom={19}
      mapTypeId={hasMultipleMarkers ? "roadmap" : "satellite"}
      onLoad={(map) => {
        mapRef.current = map;
      }}
      options={{
        fullscreenControl: true,
        streetViewControl: true,
        mapTypeControl: true,
        zoomControl: true,
        gestureHandling: "greedy",
        rotateControl: true,
        scaleControl: true,
      }}
    >
      {hasMultipleMarkers ? (
        // ⭐ Mode banyak pin (hasil pencarian) — klik pin = pilih lokasi itu
        markers!.map((m) => (
          <Marker
            key={m.id}
            position={{ lat: m.lat, lng: m.lng }}
            title={m.title}
            onClick={() => onMarkerPress?.(m.id)}
            icon={
              m.selected
                ? {
                    url:
                      "https://maps.google.com/mapfiles/ms/icons/green-dot.png",
                  }
                : undefined
            }
          />
        ))
      ) : (
        <Marker
          position={{
            lat,
            lng,
          }}
          title="Lokasi Anda"
        />
      )}
    </GoogleMap>
  );
}
