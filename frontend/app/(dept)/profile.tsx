import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth/AuthContext";
import { Button } from "@/src/components/ui";
import { colors, radius, shadow } from "@/src/theme";

export default function DeptProfile() {
  const { user, signOut } = useAuth();
  const router = useRouter();

  async function handleSignOut() {
    await signOut();
    router.replace("/(auth)/login");
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="dept-profile-screen">
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.avatar}>
            {user?.picture ? (
              <Image source={{ uri: user.picture }} style={{ width: 64, height: 64, borderRadius: 32 }} />
            ) : (
              <Ionicons name="business" size={28} color={colors.surface} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroName}>{user?.name}</Text>
            <Text style={styles.heroEmail}>{user?.email}</Text>
            <View style={styles.deptChip}>
              <Ionicons name="shield-checkmark" size={11} color={colors.primary} />
              <Text style={styles.deptChipText}>{user?.dept_name}</Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowIcon}><Ionicons name="albums-outline" size={18} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Department staff account</Text>
              <Text style={styles.rowDesc}>You can update the status of reports assigned to your department.</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.rowIcon}><Ionicons name="flash-outline" size={18} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Realtime polling</Text>
              <Text style={styles.rowDesc}>Inbox and map refresh every 8–10 seconds. Status changes hit citizens instantly.</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.rowIcon}><Ionicons name="notifications-outline" size={18} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Auto-notify reporter</Text>
              <Text style={styles.rowDesc}>Every status change pings the reporter via in-app notification + SMS (if Twilio is configured).</Text>
            </View>
          </View>
        </View>

        <View style={{ height: 14 }} />
        <Button testID="dept-signout-button" label="Sign out" onPress={handleSignOut} variant="danger" icon="log-out-outline" />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  hero: { flexDirection: "row", gap: 14, alignItems: "center", backgroundColor: colors.surface, borderRadius: radius.xl, padding: 16, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  heroName: { fontSize: 18, fontWeight: "900", color: colors.text },
  heroEmail: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  deptChip: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginTop: 6, backgroundColor: colors.primarySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  deptChipText: { fontSize: 10, color: colors.primary, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.3 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.border, gap: 12 },
  row: { flexDirection: "row", gap: 10 },
  rowIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  rowDesc: { fontSize: 12, color: colors.textMuted, marginTop: 2, lineHeight: 17 },
});
