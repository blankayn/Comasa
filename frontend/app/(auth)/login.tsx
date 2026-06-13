import { Ionicons } from "@expo/vector-icons";
import { Link, useRouter } from "expo-router";
import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/src/components/ui";
import { useAuth } from "@/src/auth/AuthContext";
import { colors, radius, shadow } from "@/src/theme";

export default function LoginScreen() {
  const { signIn, signInWithGoogle } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("demo@cebu.ph");
  const [password, setPassword] = useState("demo1234");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin() {
    setError(null);
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      // routing handled by index.tsx based on role
      router.replace("/");
    } catch (e: unknown) {
      const detail = (e && typeof e === "object" && "detail" in e) ? String((e as { detail: string }).detail) : "Login failed";
      setError(detail);
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      router.replace("/");
    } catch (e: unknown) {
      const detail = (e && typeof e === "object" && "detail" in e) ? String((e as { detail: string }).detail) : "Google sign-in failed";
      setError(detail);
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]} testID="login-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="login-back-button">
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>

          <View style={styles.logoCircle}>
            <Ionicons name="megaphone" size={28} color={colors.surface} />
          </View>

          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.subtitle}>Sign in to track your reports and Cebu civic updates.</Text>

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <View style={styles.inputRow}>
              <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
              <TextInput
                testID="login-email-input"
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={colors.textSubtle}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                style={styles.input}
              />
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <View style={styles.inputRow}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />
              <TextInput
                testID="login-password-input"
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                placeholderTextColor={colors.textSubtle}
                secureTextEntry
                style={styles.input}
              />
            </View>
          </View>

          {error ? (
            <View style={styles.errorBox} testID="login-error">
              <Ionicons name="alert-circle" size={16} color={colors.crime} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Button
            testID="login-submit-button"
            label="Sign in"
            onPress={handleLogin}
            loading={loading}
            icon="log-in-outline"
          />

          <View style={styles.dividerRow}>
            <View style={styles.divider} />
            <Text style={styles.dividerText}>or continue with</Text>
            <View style={styles.divider} />
          </View>

          <Button
            testID="login-google-button"
            label="Continue with Google"
            onPress={handleGoogle}
            loading={googleLoading}
            variant="secondary"
            icon="logo-google"
          />

          <View style={styles.bottomRow}>
            <Text style={styles.muted}>New here?</Text>
            <Link href="/(auth)/signup" asChild>
              <Pressable testID="login-signup-link"><Text style={styles.link}>Create an account</Text></Pressable>
            </Link>
          </View>

          <View style={styles.demoHint}>
            <Ionicons name="information-circle" size={14} color={colors.primary} />
            <Text style={styles.demoHintText}>Demo account pre-filled: demo@cebu.ph / demo1234</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  container: { padding: 24, gap: 14, flexGrow: 1 },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.surface, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: colors.border, marginBottom: 8,
  },
  logoCircle: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center", marginBottom: 8, ...shadow.floating,
  },
  title: { fontSize: 28, fontWeight: "900", color: colors.text, letterSpacing: -0.6 },
  subtitle: { fontSize: 14, color: colors.textMuted, marginBottom: 8, lineHeight: 20 },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: "800", color: colors.textMuted, letterSpacing: 0.4, textTransform: "uppercase" },
  inputRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.lg,
  },
  input: { flex: 1, fontSize: 15, color: colors.text, padding: 0 },
  errorBox: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "#FEE2E2", borderRadius: radius.md, padding: 10,
  },
  errorText: { color: "#B91C1C", fontSize: 13, flex: 1 },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 4 },
  divider: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: 12, color: colors.textMuted, fontWeight: "600" },
  bottomRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 8 },
  muted: { color: colors.textMuted, fontSize: 14 },
  link: { color: colors.primary, fontWeight: "800", fontSize: 14 },
  demoHint: {
    marginTop: 12, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "center",
    backgroundColor: colors.primarySoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill,
  },
  demoHintText: { color: colors.primary, fontSize: 11, fontWeight: "700" },
});
