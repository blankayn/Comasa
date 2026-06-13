import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, useRouter } from "expo-router";
import React from "react";
import { ImageBackground, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth/AuthContext";
import { colors, radius, shadow } from "@/src/theme";

const SPLASH_IMG = "https://images.unsplash.com/photo-1615989387035-f78b2fc7c46d?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80";

export default function Index() {
  const router = useRouter();
  const { user } = useAuth();

  if (user) {
    return <Redirect href={user.role === "dept_staff" ? "/(dept)" : "/(tabs)"} />;
  }

  return (
    <View style={styles.root} testID="splash-screen">
      <ImageBackground source={{ uri: SPLASH_IMG }} style={styles.bg} resizeMode="cover">
        <LinearGradient colors={["transparent", "rgba(8,65,92,0.35)", "rgba(8,65,92,0.92)"]} style={styles.gradient} />
        <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
          <View style={styles.topRow}>
            <View style={styles.logoBox}>
              <Ionicons name="location" size={20} color={colors.surface} />
              <Text style={styles.logoText}>Cebu Civic Connect</Text>
            </View>
          </View>

          <View style={styles.bottomCard}>
            <View style={styles.pill}>
              <Ionicons name="sparkles" size={12} color={colors.secondary} />
              <Text style={styles.pillText}>For citizens of Cebu</Text>
            </View>
            <Text style={styles.title}>Sumbong na.{"\n"}Ayuhon dayon.</Text>
            <Text style={styles.subtitle}>
              Snap a photo, drop a pin, and your report goes straight to the right department — DPWH, MCWD, PNP,
              Barangay, or City Hall.
            </Text>

            <Pressable
              testID="get-started-button"
              onPress={() => router.push("/(auth)/login")}
              style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }]}
            >
              <Text style={styles.ctaText}>Get Started</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.surface} />
            </Pressable>

            <Pressable
              testID="splash-explore-button"
              onPress={() => router.push("/(auth)/login")}
              style={styles.linkBtn}
            >
              <Text style={styles.linkBtnText}>I already have an account</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.primary },
  bg: { flex: 1 },
  gradient: { ...StyleSheet.absoluteFillObject },
  safe: { flex: 1, justifyContent: "space-between" },
  topRow: { paddingHorizontal: 20, paddingTop: 16 },
  logoBox: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  logoText: { color: colors.surface, fontWeight: "700", fontSize: 13, letterSpacing: 0.2 },
  bottomCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 28,
    gap: 14,
    ...shadow.card,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    backgroundColor: colors.secondary + "15",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  pillText: { color: colors.secondary, fontSize: 11, fontWeight: "800", letterSpacing: 0.4, textTransform: "uppercase" },
  title: { fontSize: 32, fontWeight: "900", color: colors.text, lineHeight: 36, letterSpacing: -0.8 },
  subtitle: { fontSize: 15, color: colors.textMuted, lineHeight: 22 },
  cta: {
    marginTop: 6,
    backgroundColor: colors.primary,
    paddingVertical: 16,
    paddingHorizontal: 22,
    borderRadius: radius.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...shadow.floating,
  },
  ctaText: { color: colors.surface, fontWeight: "800", fontSize: 16, letterSpacing: 0.2 },
  linkBtn: { alignItems: "center", paddingVertical: 8 },
  linkBtnText: { color: colors.primary, fontWeight: "700", fontSize: 14 },
});
