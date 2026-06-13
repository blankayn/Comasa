import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Report } from "@/src/api/client";
import { useAuth } from "@/src/auth/AuthContext";
import { CategoryBadge, EmptyState, StatusBadge } from "@/src/components/ui";
import { categoryMeta, CategoryKey, colors, radius, shadow } from "@/src/theme";

const CATEGORY_OPTIONS: { key: CategoryKey | "all"; label: string; icon: string }[] = [
  { key: "all", label: "All", icon: "apps-outline" },
  ...Object.entries(categoryMeta).map(([k, v]) => ({ key: k as CategoryKey, label: v.label, icon: v.icon })),
];

export default function FeedScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [category, setCategory] = useState<CategoryKey | "all">("all");
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState({ total: 0, pending: 0, in_progress: 0, resolved: 0 });
  const [unread, setUnread] = useState(0);

  const fetchData = useCallback(async () => {
    try {
      const [r, s, n] = await Promise.all([
        api.get<Report[]>(`/reports?category=${category}&limit=50`),
        api.get<typeof stats>("/stats"),
        api.get<{ unread: number }>("/notifications"),
      ]);
      setReports(r);
      setStats(s);
      setUnread(n.unread || 0);
    } catch (e) {
      console.warn("Feed fetch failed", e);
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    setLoading(true);
    fetchData();
  }, [fetchData]);

  useFocusEffect(useCallback(() => { fetchData(); }, [fetchData]));

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  }, []);

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="feed-screen">
      {/* Sticky header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.greeting}>{greeting},</Text>
          <Text style={styles.userName} numberOfLines={1}>{user?.name?.split(" ")[0] ?? "Friend"}</Text>
        </View>
        <Pressable
          testID="open-notifications-button"
          onPress={() => router.push("/notifications")}
          style={styles.iconBtn}
        >
          <Ionicons name="notifications-outline" size={22} color={colors.text} />
          {unread > 0 ? (
            <View style={styles.dot}>
              <Text style={styles.dotText}>{unread > 9 ? "9+" : String(unread)}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {/* Stats strip */}
      <View style={styles.statsRow}>
        <StatChip label="Total" value={stats.total} color={colors.primary} icon="layers-outline" />
        <StatChip label="Pending" value={stats.pending} color={colors.pendingText} icon="time-outline" />
        <StatChip label="Active" value={stats.in_progress} color={colors.progressText} icon="construct-outline" />
        <StatChip label="Fixed" value={stats.resolved} color={colors.resolvedText} icon="checkmark-done" />
      </View>

      {/* Chip row */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
        contentContainerStyle={styles.chipContent}
      >
        {CATEGORY_OPTIONS.map((c) => {
          const active = category === c.key;
          return (
            <Pressable
              key={c.key}
              testID={`chip-${c.key}`}
              onPress={() => setCategory(c.key)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Ionicons name={c.icon as keyof typeof Ionicons.glyphMap} size={14} color={active ? colors.surface : colors.text} />
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={reports}
          keyExtractor={(r) => r.report_id}
          contentContainerStyle={{ padding: 16, paddingBottom: 24 + insets.bottom }}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          ListEmptyComponent={
            <EmptyState
              icon="document-text-outline"
              title="No reports yet"
              subtitle="Be the first to report something in Cebu! Tap the + button below."
            />
          }
          renderItem={({ item }) => <ReportRow report={item} onPress={() => router.push(`/report/${item.report_id}`)} />}
        />
      )}
    </SafeAreaView>
  );
}

function StatChip({ label, value, color, icon }: { label: string; value: number; color: string; icon: string }) {
  return (
    <View style={[styles.statChip, { borderColor: color + "30" }]}>
      <View style={[styles.statIcon, { backgroundColor: color + "18" }]}>
        <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={14} color={color} />
      </View>
      <View>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
    </View>
  );
}

function ReportRow({ report, onPress }: { report: Report; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      testID={`report-card-${report.report_id}`}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.92, transform: [{ scale: 0.997 }] }]}
    >
      <View style={styles.cardTopRow}>
        <CategoryBadge category={report.category} small />
        <StatusBadge status={report.status} small />
      </View>
      <Text style={styles.cardTitle} numberOfLines={2}>{report.title}</Text>
      {report.photo_base64 ? (
        <Image source={{ uri: dataUri(report.photo_base64) }} style={styles.cardPhoto} />
      ) : null}
      <Text style={styles.cardDesc} numberOfLines={2}>{report.description}</Text>
      <View style={styles.cardFoot}>
        <View style={styles.footChip}>
          <Ionicons name="location-outline" size={13} color={colors.textMuted} />
          <Text style={styles.footText} numberOfLines={1}>{report.address ?? "Cebu City"}</Text>
        </View>
        <View style={styles.footChip}>
          <Ionicons name="business-outline" size={13} color={colors.primary} />
          <Text style={[styles.footText, { color: colors.primary, fontWeight: "700" }]} numberOfLines={1}>
            {report.department_name ?? "—"}
          </Text>
        </View>
      </View>
      <View style={styles.cardMeta}>
        <View style={styles.metaItem}>
          <Ionicons name={report.has_upvoted ? "arrow-up-circle" : "arrow-up-circle-outline"} size={15} color={report.has_upvoted ? colors.secondary : colors.textMuted} />
          <Text style={styles.metaText}>{report.upvote_count}</Text>
        </View>
        <View style={styles.metaItem}>
          <Ionicons name="chatbubble-outline" size={14} color={colors.textMuted} />
          <Text style={styles.metaText}>{report.comment_count}</Text>
        </View>
        <Text style={[styles.metaText, { marginLeft: "auto" }]}>{relTime(report.created_at)}</Text>
      </View>
    </Pressable>
  );
}

function dataUri(b64: string): string {
  if (b64.startsWith("data:")) return b64;
  return `data:image/jpeg;base64,${b64}`;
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
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 20, paddingTop: 4, paddingBottom: 8, gap: 12,
  },
  greeting: { fontSize: 13, color: colors.textMuted, fontWeight: "600" },
  userName: { fontSize: 22, fontWeight: "900", color: colors.text, letterSpacing: -0.4 },
  iconBtn: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface,
    alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: colors.border,
  },
  dot: {
    position: "absolute", top: -2, right: -2,
    backgroundColor: colors.secondary, borderRadius: 10, minWidth: 18, height: 18,
    paddingHorizontal: 4, alignItems: "center", justifyContent: "center",
    borderWidth: 2, borderColor: colors.surface,
  },
  dotText: { color: colors.surface, fontSize: 10, fontWeight: "800" },
  statsRow: { flexDirection: "row", gap: 8, paddingHorizontal: 20, paddingBottom: 12 },
  statChip: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: colors.surface, borderRadius: radius.md, padding: 8,
    borderWidth: 1, borderColor: colors.border,
  },
  statIcon: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  statValue: { fontSize: 14, fontWeight: "900", color: colors.text, lineHeight: 16 },
  statLabel: { fontSize: 10, color: colors.textMuted, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.3 },
  chipScroll: { maxHeight: 56, minHeight: 56 },
  chipContent: { paddingHorizontal: 16, paddingVertical: 8, gap: 8, alignItems: "center" },
  chip: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    flexShrink: 0, height: 36,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "700", color: colors.text },
  chipTextActive: { color: colors.surface },
  loaderWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  card: {
    backgroundColor: colors.surface, borderRadius: radius.xl, padding: 14,
    borderWidth: 1, borderColor: colors.border, gap: 10, ...shadow.card,
  },
  cardTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardTitle: { fontSize: 16, fontWeight: "800", color: colors.text, letterSpacing: -0.2 },
  cardPhoto: { width: "100%", height: 160, borderRadius: radius.md, backgroundColor: colors.slate100 },
  cardDesc: { fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  cardFoot: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  footChip: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: colors.slate50, borderRadius: radius.sm,
    paddingHorizontal: 8, paddingVertical: 4, maxWidth: "60%",
  },
  footText: { fontSize: 11, color: colors.textMuted, fontWeight: "600" },
  cardMeta: { flexDirection: "row", alignItems: "center", gap: 14, paddingTop: 4, borderTopWidth: 1, borderTopColor: colors.border },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, color: colors.textMuted, fontWeight: "600" },
});
