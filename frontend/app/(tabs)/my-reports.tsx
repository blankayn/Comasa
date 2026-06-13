import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { api, Report } from "@/src/api/client";
import { CategoryBadge, EmptyState, StatusBadge } from "@/src/components/ui";
import { colors, radius, shadow } from "@/src/theme";

type Tab = "active" | "resolved";

export default function MyReports() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>("active");
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const all = await api.get<Report[]>("/reports?mine=true&limit=100");
      setReports(all);
    } catch (e) {
      console.warn("Mine fetch failed", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  const filtered = reports.filter((r) => tab === "active" ? r.status !== "resolved" : r.status === "resolved");

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="my-reports-screen">
      <View style={styles.header}>
        <Text style={styles.title}>My Reports</Text>
        <Text style={styles.subtitle}>Track everything you've submitted.</Text>
      </View>

      <View style={styles.tabs}>
        {(["active", "resolved"] as Tab[]).map((t) => (
          <Pressable
            key={t}
            testID={`my-tab-${t}`}
            onPress={() => setTab(t)}
            style={[styles.tabBtn, tab === t && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t === "active" ? "Active" : "Resolved"}
            </Text>
            <View style={[styles.tabCount, tab === t && { backgroundColor: colors.surface }]}>
              <Text style={[styles.tabCountText, tab === t && { color: colors.primary }]}>
                {reports.filter((r) => (t === "active" ? r.status !== "resolved" : r.status === "resolved")).length}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator color={colors.primary} size="large" /></View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(r) => r.report_id}
          contentContainerStyle={{ padding: 16, paddingBottom: 24 + insets.bottom }}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.primary} />}
          ListEmptyComponent={
            <EmptyState
              icon="clipboard-outline"
              title={tab === "active" ? "No active reports" : "No resolved reports yet"}
              subtitle={tab === "active" ? "Submit a report from the + button to see it here." : "Once your reports get marked Resolved, they&apos;ll appear here."}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              testID={`mine-card-${item.report_id}`}
              onPress={() => router.push(`/report/${item.report_id}`)}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.92 }]}
            >
              <View style={{ flexDirection: "row", gap: 12 }}>
                {item.photo_base64 ? (
                  <Image source={{ uri: dataUri(item.photo_base64) }} style={styles.thumb} />
                ) : (
                  <View style={[styles.thumb, { alignItems: "center", justifyContent: "center" }]}>
                    <Ionicons name="image-outline" size={24} color={colors.textSubtle} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                    <CategoryBadge category={item.category} small />
                    <StatusBadge status={item.status} small />
                  </View>
                  <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Ionicons name="business-outline" size={11} color={colors.textMuted} />
                    <Text style={styles.cardMeta} numberOfLines={1}>{item.department_name}</Text>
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

function dataUri(b64: string): string {
  return b64.startsWith("data:") ? b64 : `data:image/jpeg;base64,${b64}`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, gap: 4 },
  title: { fontSize: 24, fontWeight: "900", color: colors.text, letterSpacing: -0.4 },
  subtitle: { fontSize: 13, color: colors.textMuted },
  tabs: { flexDirection: "row", gap: 8, paddingHorizontal: 20, paddingBottom: 8 },
  tabBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    paddingVertical: 12, borderRadius: radius.md, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border,
  },
  tabBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontSize: 13, color: colors.text, fontWeight: "700" },
  tabTextActive: { color: colors.surface },
  tabCount: { backgroundColor: colors.slate100, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, minWidth: 24, alignItems: "center" },
  tabCountText: { color: colors.text, fontWeight: "800", fontSize: 11 },
  loader: { flex: 1, alignItems: "center", justifyContent: "center" },
  card: {
    backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12,
    borderWidth: 1, borderColor: colors.border, ...shadow.card,
  },
  thumb: { width: 72, height: 72, borderRadius: radius.md, backgroundColor: colors.slate100 },
  cardTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  cardMeta: { fontSize: 11, color: colors.textMuted, fontWeight: "600", flex: 1 },
});
