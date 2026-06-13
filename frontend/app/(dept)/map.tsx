/** Dept map — same Leaflet WebView, but filtered to this dept's reports. */
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import WebView, { WebViewMessageEvent } from "react-native-webview";

import { api } from "@/src/api/client";
import { useAuth } from "@/src/auth/AuthContext";
import { colors, radius, shadow, statusMeta } from "@/src/theme";

type MapPoint = {
  report_id: string;
  title: string;
  category: string;
  status: "pending" | "in_progress" | "resolved";
  latitude: number;
  longitude: number;
  department_name?: string | null;
  department_id?: string | null;
};

const CEBU_CENTER = { lat: 10.3157, lng: 123.8854 };
const REFRESH_MS = 10000;

export default function DeptMap() {
  const router = useRouter();
  const { user } = useAuth();
  const [points, setPoints] = useState<MapPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const all = await api.get<MapPoint[]>("/reports/map?limit=500");
      const filtered = user?.dept_id ? all.filter((p) => p.department_id === user.dept_id) : all;
      setPoints(filtered);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  }, [user?.dept_id]);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  useEffect(() => {
    intervalRef.current = setInterval(() => { load(); }, REFRESH_MS);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [load]);

  const html = useMemo(() => buildHtml(points), [points]);

  function onMessage(e: WebViewMessageEvent) {
    try {
      const msg = JSON.parse(e.nativeEvent.data) as { type: string; report_id?: string };
      if (msg.type === "open" && msg.report_id) router.push(`/report/${msg.report_id}`);
    } catch { /* ignore */ }
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="dept-map-screen">
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Our Coverage</Text>
          <Text style={styles.subtitle}>{points.length} reports in {user?.dept_name}</Text>
        </View>
        <View style={styles.legend}>
          {(["pending", "in_progress", "resolved"] as const).map((s) => (
            <View key={s} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: statusMeta[s].text }]} />
              <Text style={styles.legendText}>{statusMeta[s].label}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={styles.mapWrap}>
        {loading ? (
          <View style={styles.loader}><ActivityIndicator size="large" color={colors.primary} /></View>
        ) : (
          <WebView originWhitelist={["*"]} source={{ html }} style={{ flex: 1, backgroundColor: colors.slate100 }} onMessage={onMessage} javaScriptEnabled domStorageEnabled />
        )}
      </View>
      <View style={styles.tip}>
        <Ionicons name="flash-outline" size={16} color={colors.primary} />
        <Text style={styles.tipText}>Auto-refreshes every {REFRESH_MS / 1000}s · Tap a pin to view the report.</Text>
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
  const map = L.map('map').setView([${CEBU_CENTER.lat}, ${CEBU_CENTER.lng}], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OSM', maxZoom: 19 }).addTo(map);

  function send(msg) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg)); }
  function escapeHtml(s) { return String(s||'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]); }

  const group = L.featureGroup();
  points.forEach(function(p) {
    const color = statusColor[p.status] || '#08415C';
    const icon = L.divIcon({ className: '', html: '<div class="pin" style="background:' + color + '">' + (p.category[0] || '?').toUpperCase() + '</div>', iconSize: [26, 26], iconAnchor: [13, 13] });
    const m = L.marker([p.latitude, p.longitude], { icon: icon }).addTo(map);
    const popup = '<div class="pop"><h4>' + escapeHtml(p.title) + '</h4><div class="meta">' + p.status.replace('_', ' ') + '</div><button onclick="send({type:\\'open\\',report_id:\\'' + p.report_id + '\\'})">Open</button></div>';
    m.bindPopup(popup);
    group.addLayer(m);
  });
  if (points.length > 0) { try { map.fitBounds(group.getBounds().pad(0.2)); } catch(e) {} }
</script>
</body></html>`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 6, paddingBottom: 10 },
  title: { fontSize: 22, fontWeight: "900", color: colors.text, letterSpacing: -0.4 },
  subtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  legend: { flexDirection: "row", gap: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 10, color: colors.textMuted, fontWeight: "700" },
  mapWrap: { flex: 1, marginHorizontal: 16, borderRadius: radius.xl, overflow: "hidden", borderWidth: 1, borderColor: colors.border, ...shadow.card },
  loader: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.slate100 },
  tip: { flexDirection: "row", alignItems: "center", gap: 8, margin: 16, padding: 10, backgroundColor: colors.primarySoft, borderRadius: radius.md },
  tipText: { fontSize: 12, color: colors.primary, fontWeight: "600", flex: 1 },
});
