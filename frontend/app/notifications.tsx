import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, Notification } from "@/src/api/client";
import { EmptyState } from "@/src/components/ui";
import { colors, radius, shadow } from "@/src/theme";

export default function NotificationsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const r = await api.get<{ items: Notification[]; unread: number }>("/notifications");
      setItems(r.items);
      if (r.unread > 0) await api.post("/notifications/read-all").catch(() => undefined);
    } finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]} testID="notifications-screen">
      <View style={styles.header}>
        <Pressable testID="notifications-back" onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Notifications</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator color={colors.primary} size="large" /></View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.notification_id}
          contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 32 }}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          ListEmptyComponent={
            <EmptyState
              icon="notifications-outline"
              title="No notifications yet"
              subtitle="You'll see updates here when your reports change status or get comments."
            />
          }
          renderItem={({ item }) => (
            <Pressable
              testID={`notif-${item.notification_id}`}
              onPress={() => item.report_id && router.push(`/report/${item.report_id}`)}
              style={({ pressed }) => [styles.card, pressed && { opacity: 0.92 }, !item.read && { borderColor: colors.primary, borderWidth: 1.5 }]}
            >
              <View style={styles.iconWrap}>
                <Ionicons name={item.title.toLowerCase().includes("resolved") ? "checkmark-done" : "notifications"} size={16} color={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardBody} numberOfLines={2}>{item.body}</Text>
                <Text style={styles.cardTime}>{relTime(item.created_at)}</Text>
              </View>
              {item.report_id ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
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
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 8 },
  headerTitle: { fontSize: 18, fontWeight: "900", color: colors.text },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  loader: { flex: 1, alignItems: "center", justifyContent: "center" },
  card: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  iconWrap: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 13, fontWeight: "800", color: colors.text },
  cardBody: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  cardTime: { fontSize: 10, color: colors.textSubtle, marginTop: 2, fontWeight: "600" },
});
