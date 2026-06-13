import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Report } from "@/src/api/client";
import { useAuth } from "@/src/auth/AuthContext";
import { CategoryBadge, EmptyState, StatusBadge } from "@/src/components/ui";
import { colors, radius, shadow, statusMeta } from "@/src/theme";

type DeptStats = { dept_id: string; dept_name: string; total: number; pending: number; in_progress: number; resolved: number };
type StatusFilter = "all" | "pending" | "in_progress" | "resolved";

const REFRESH_MS = 8000;

export default function DeptInbox() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [filter, setFilter] = useState<StatusFilter>("pending");
  const [reports, setReports] = useState<Report[]>([]);
  const [stats, setStats] = useState<DeptStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<number>(Date.now());
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const url = `/dept/reports${filter === "all" ? "" : `?status=${filter}`}`;
      const [r, s] = await Promise.all([
        api.get<Report[]>(url),
        api.get<DeptStats>("/dept/stats"),
      ]);
      setReports(r);
      setStats(s);
      setLastUpdate(Date.now());
    } catch (e) {
      console.warn("Dept inbox fetch failed", e);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    fetchData();
  }, [fetchData]);

  // Realtime polling — auto-refresh every 8s while screen is mounted
  useEffect(() => {
    intervalRef.current = setInterval(() => { fetchData(); }, REFRESH_MS);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [fetchData]);

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="dept-inbox-screen">
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <View style={styles.deptBadge}>
            <Ionicons name="business" size={11} color={colors.primary} />
            <Text style={styles.deptBadgeText}>{user?.dept_name ?? "Dept"}</Text>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
          <Text style={styles.title}>Inbox</Text>
          <Text style={styles.subtitle}>Refreshes every {REFRESH_MS / 1000}s · Last sync {fmt(lastUpdate)}</Text>
        </View>
      </View>

      {/* Stats */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statsScroll}>
        <StatCard label="Total" value={stats?.total ?? 0} color={colors.primary} icon="layers" />
        <StatCard label="Pending" value={stats?.pending ?? 0} color={colors.pendingText} icon="time" />
        <StatCard label="In Progress" value={stats?.in_progress ?? 0} color={colors.progressText} icon="construct" />
        <StatCard label="Resolved" value={stats?.resolved ?? 0} color={colors.resolvedText} icon="checkmark-done" />
      </ScrollView>

      {/* Filter chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipContent}>
        {(["all", "pending", "in_progress", "resolved"] as StatusFilter[]).map((s) => (
          <Pressable
            key={s}
            testID={`dept-filter-${s}`}
            onPress={() => setFilter(s)}
            style={[styles.chip, filter === s && styles.chipActive]}
          >
            <Text style={[styles.chipText, filter === s && styles.chipTextActive]}>
              {s === "all" ? "All" : statusMeta[s].label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator color={colors.primary} size="large" /></View>
      ) : (
        <FlatList
          data={reports}
          keyExtractor={(r) => r.report_id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 24 + insets.bottom }}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => { setRefreshing(true); await fetchData(); setRefreshing(false); }}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="checkmark-done-circle-outline"
              title="Inbox zero ✨"
              subtitle={filter === "pending" ? "No pending reports for your department." : "No reports match this filter."}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              testID={`dept-card-${item.report_id}`}
              onPress={() => router.push(`/report/${item.report_id}`)}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.94 }]}
            >
              <View style={{ flexDirection: "row", gap: 12 }}>
                {item.photo_base64 ? (
                  <Image source={{ uri: dataUri(item.photo_base64) }} style={styles.thumb} />
                ) : (
                  <View style={[styles.thumb, { alignItems: "center", justifyContent: "center" }]}>
                    <Ionicons name="image-outline" size={28} color={colors.textSubtle} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                    <CategoryBadge category={item.category} small />
                    <StatusBadge status={item.status} small />
                  </View>
                  <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>
                  <Text style={styles.cardDesc} numberOfLines={2}>{item.description}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Ionicons name="location-outline" size={11} color={colors.textMuted} />
                    <Text style={styles.cardMeta} numberOfLines={1}>{item.address ?? "Cebu City"}</Text>
                    <Text style={styles.cardMeta}>·</Text>
                    <Text style={styles.cardMeta}>{relTime(item.created_at)}</Text>
                  </View>
                </View>
              </View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function StatCard({ label, value, color, icon }: { label: string; value: number; color: string; icon: string }) {
  return (
    <View style={[styles.statCard, { borderColor: color + "30" }]}>
      <View style={[styles.statIcon, { backgroundColor: color + "15" }]}>
        <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={16} color={color} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function dataUri(b64: string): string {
  return b64.startsWith("data:") ? b64 : `data:image/jpeg;base64,${b64}`;
}

function fmt(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

function relTime(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 8, gap: 4 },
  deptBadge: {
    flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start",
    backgroundColor: colors.primarySoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill,
  },
  deptBadgeText: { fontSize: 11, fontWeight: "800", color: colors.primary, textTransform: "uppercase", letterSpacing: 0.4 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#22C55E", marginLeft: 6 },
  liveText: { fontSize: 9, fontWeight: "900", color: "#15803D", letterSpacing: 0.6 },
  title: { fontSize: 26, fontWeight: "900", color: colors.text, letterSpacing: -0.5, marginTop: 4 },
  subtitle: { fontSize: 11, color: colors.textMuted, fontWeight: "600" },
  statsScroll: { paddingHorizontal: 16, paddingVertical: 8, gap: 10 },
  statCard: {
    width: 100, padding: 12, gap: 4,
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1,
  },
  statIcon: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  statValue: { fontSize: 22, fontWeight: "900", color: colors.text, letterSpacing: -0.4, marginTop: 2 },
  statLabel: { fontSize: 11, color: colors.textMuted, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.3 },
  chipScroll: { maxHeight: 56, minHeight: 56 },
  chipContent: { paddingHorizontal: 16, paddingVertical: 8, gap: 8, alignItems: "center" },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, flexShrink: 0, height: 36, alignItems: "center", justifyContent: "center" },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "700", color: colors.text },
  chipTextActive: { color: colors.surface },
  loader: { flex: 1, alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  thumb: { width: 80, height: 80, borderRadius: radius.md, backgroundColor: colors.slate100 },
  cardTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  cardDesc: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  cardMeta: { fontSize: 11, color: colors.textMuted, fontWeight: "600" },
});
