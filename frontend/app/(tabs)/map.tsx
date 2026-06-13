import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import WebView, { WebViewMessageEvent } from "react-native-webview";

import { api } from "@/src/api/client";
import { CategoryBadge, EmptyState, StatusBadge } from "@/src/components/ui";
import { colors, radius, shadow, statusMeta } from "@/src/theme";

type MapPoint = {
  report_id: string;
  title: string;
  category: CategoryKey;
  status: "pending" | "in_progress" | "resolved";
  latitude: number;
  longitude: number;
  department_name?: string | null;
  created_at: string;
};

const CEBU_CENTER = { lat: 10.3157, lng: 123.8854 };

export default function MapScreen() {
  const router = useRouter();
  const [points, setPoints] = useState<MapPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "pending" | "in_progress" | "resolved">("all");
  const webRef = useRef<WebView>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get<MapPoint[]>("/reports/map?limit=500");
      setPoints(data);
    } catch (e) {
      console.warn("Map fetch failed", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  const filtered = useMemo(
    () => points.filter((p) => filter === "all" || p.status === filter),
    [points, filter],
  );

  const html = useMemo(() => buildHtml(filtered), [filtered]);

  function onMessage(e: WebViewMessageEvent) {
    try {
      const msg = JSON.parse(e.nativeEvent.data) as { type: string; report_id?: string };
      if (msg.type === "open" && msg.report_id) {
        router.push(`/report/${msg.report_id}`);
      }
    } catch { /* ignore */ }
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="map-screen">
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Cebu Map</Text>
          <Text style={styles.subtitle}>{filtered.length} reports visible</Text>
        </View>
        <View style={styles.legendBox}>
          {(["pending", "in_progress", "resolved"] as const).map((s) => (
            <View key={s} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: statusMeta[s].text }]} />
              <Text style={styles.legendText}>{statusMeta[s].label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.filterRow}>
        {(["all", "pending", "in_progress", "resolved"] as const).map((f) => (
          <Pressable
            key={f}
            testID={`map-filter-${f}`}
            onPress={() => setFilter(f)}
            style={[styles.fchip, filter === f && styles.fchipActive]}
          >
            <Text style={[styles.fchipText, filter === f && styles.fchipTextActive]}>
              {f === "all" ? "All" : statusMeta[f].label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.mapWrap}>
        {loading ? (
          <View style={styles.loader}><ActivityIndicator size="large" color={colors.primary} /></View>
        ) : (
          <WebView
            ref={webRef}
            originWhitelist={["*"]}
            source={{ html }}
            style={{ flex: 1, backgroundColor: colors.slate100 }}
            onMessage={onMessage}
            javaScriptEnabled
            domStorageEnabled
          />
        )}
      </View>

      <View style={styles.bottomCard}>
        <View style={styles.bottomIcon}>
          <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
        </View>
        <Text style={styles.bottomText}>
          Tap any pin to view the report. Markers are color-coded by status.
        </Text>
      </View>
    </SafeAreaView>
  );
}

function buildHtml(points: MapPoint[]): string {
  const pointsJson = JSON.stringify(points);
  const statusColor = {
    pending: colors.pendingText,
    in_progress: colors.progressText,
    resolved: colors.resolvedText,
  };
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
  html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #F1F5F9; }
  .pin { width: 26px; height: 26px; border-radius: 13px; display: flex; align-items: center; justify-content: center; color: white; font-weight: 800; font-size: 11px; border: 3px solid white; box-shadow: 0 2px 6px rgba(0,0,0,0.3); font-family: -apple-system, sans-serif; }
  .leaflet-popup-content-wrapper { border-radius: 12px; }
  .pop { font-family: -apple-system, sans-serif; min-width: 200px; }
  .pop h4 { margin: 0 0 6px 0; font-size: 14px; color: #1E293B; }
  .pop .meta { font-size: 11px; color: #64748B; margin-bottom: 8px; }
  .pop button { background: ${colors.primary}; color: white; border: 0; padding: 8px 12px; border-radius: 8px; font-weight: 700; font-size: 12px; cursor: pointer; width: 100%; }
</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
  const points = ${pointsJson};
  const statusColor = ${JSON.stringify(statusColor)};
  const map = L.map('map', { zoomControl: true }).setView([${CEBU_CENTER.lat}, ${CEBU_CENTER.lng}], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap', maxZoom: 19
  }).addTo(map);

  function send(msg) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  }

  const group = L.featureGroup();
  points.forEach(function(p) {
    const color = statusColor[p.status] || '#08415C';
    const icon = L.divIcon({
      className: '',
      html: '<div class="pin" style="background:' + color + '">' + (p.category[0] || '?').toUpperCase() + '</div>',
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });
    const m = L.marker([p.latitude, p.longitude], { icon: icon }).addTo(map);
    const popup = '<div class="pop"><h4>' + escapeHtml(p.title) + '</h4>'
      + '<div class="meta">' + (p.department_name || '') + ' · ' + p.status.replace('_', ' ') + '</div>'
      + '<button onclick="send({type:\\'open\\',report_id:\\'' + p.report_id + '\\'})">View report</button></div>';
    m.bindPopup(popup);
    group.addLayer(m);
  });

  if (points.length > 0) {
    try { map.fitBounds(group.getBounds().pad(0.2)); } catch (e) {}
  }

  function escapeHtml(s) {
    if (!s) return '';
    return String(s).replace(/[&<>"']/g, function(c) {
      return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];
    });
  }
</script>
</body></html>`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 6, paddingBottom: 8 },
  title: { fontSize: 22, fontWeight: "900", color: colors.text, letterSpacing: -0.4 },
  subtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  legendBox: { flexDirection: "row", gap: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 10, color: colors.textMuted, fontWeight: "700" },
  filterRow: { flexDirection: "row", gap: 8, paddingHorizontal: 20, paddingBottom: 10 },
  fchip: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  fchipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  fchipText: { fontSize: 12, fontWeight: "700", color: colors.text },
  fchipTextActive: { color: colors.surface },
  mapWrap: { flex: 1, marginHorizontal: 16, borderRadius: radius.xl, overflow: "hidden", borderWidth: 1, borderColor: colors.border, ...shadow.card },
  loader: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.slate100 },
  bottomCard: {
    flexDirection: "row", alignItems: "center", gap: 8,
    margin: 16, padding: 10, backgroundColor: colors.primarySoft, borderRadius: radius.md,
  },
  bottomIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  bottomText: { fontSize: 12, color: colors.primary, fontWeight: "600", flex: 1 },
});
