import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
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

export default function SignupScreen() {
  const { signUp } = useAuth();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignup() {
    setError(null);
    if (name.trim().length < 2) return setError("Please enter your full name.");
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    setLoading(true);
    try {
      await signUp(email.trim(), password, name.trim(), phone.trim() || undefined);
      router.replace("/(tabs)");
    } catch (e: unknown) {
      const detail = (e && typeof e === "object" && "detail" in e) ? String((e as { detail: string }).detail) : "Sign-up failed";
      setError(detail);
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]} testID="signup-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="signup-back-button">
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>

          <View style={styles.logoCircle}>
            <Ionicons name="person-add" size={26} color={colors.surface} />
          </View>

          <Text style={styles.title}>Create account</Text>
          <Text style={styles.subtitle}>Join Cebuanos making the city better, one report at a time.</Text>

          <Field label="Full name" icon="person-outline">
            <TextInput
              testID="signup-name-input"
              value={name} onChangeText={setName}
              placeholder="Juan dela Cruz" placeholderTextColor={colors.textSubtle}
              style={styles.input}
            />
          </Field>

          <Field label="Email" icon="mail-outline">
            <TextInput
              testID="signup-email-input"
              value={email} onChangeText={setEmail}
              placeholder="you@example.com" placeholderTextColor={colors.textSubtle}
              autoCapitalize="none" autoCorrect={false} keyboardType="email-address"
              style={styles.input}
            />
          </Field>

          <Field label="Phone (optional, for SMS updates)" icon="call-outline">
            <TextInput
              testID="signup-phone-input"
              value={phone} onChangeText={setPhone}
              placeholder="+639XXXXXXXXX" placeholderTextColor={colors.textSubtle}
              keyboardType="phone-pad"
              style={styles.input}
            />
          </Field>

          <Field label="Password (min. 6 chars)" icon="lock-closed-outline">
            <TextInput
              testID="signup-password-input"
              value={password} onChangeText={setPassword}
              placeholder="••••••••" placeholderTextColor={colors.textSubtle}
              secureTextEntry
              style={styles.input}
            />
          </Field>

          {error ? (
            <View style={styles.errorBox} testID="signup-error">
              <Ionicons name="alert-circle" size={16} color={colors.crime} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Button testID="signup-submit-button" label="Create account" onPress={handleSignup} loading={loading} icon="checkmark-circle-outline" />

          <Pressable onPress={() => router.replace("/(auth)/login")} style={styles.bottomRow} testID="signup-go-to-login">
            <Text style={styles.muted}>Already have an account?</Text>
            <Text style={styles.link}>Sign in</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ label, icon, children }: { label: string; icon: keyof typeof Ionicons.glyphMap; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputRow}>
        <Ionicons name={icon} size={18} color={colors.textMuted} />
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  container: { padding: 24, gap: 14 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  logoCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.secondary, alignItems: "center", justifyContent: "center", ...shadow.floating },
  title: { fontSize: 28, fontWeight: "900", color: colors.text, letterSpacing: -0.6 },
  subtitle: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  label: { fontSize: 12, fontWeight: "800", color: colors.textMuted, letterSpacing: 0.4, textTransform: "uppercase" },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.lg },
  input: { flex: 1, fontSize: 15, color: colors.text, padding: 0 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#FEE2E2", borderRadius: radius.md, padding: 10 },
  errorText: { color: "#B91C1C", fontSize: 13, flex: 1 },
  bottomRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 8 },
  muted: { color: colors.textMuted, fontSize: 14 },
  link: { color: colors.primary, fontWeight: "800", fontSize: 14 },
});
