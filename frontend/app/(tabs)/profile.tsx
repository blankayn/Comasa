import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, Department } from "@/src/api/client";
import { useAuth } from "@/src/auth/AuthContext";
import { Button } from "@/src/components/ui";
import { colors, radius, shadow } from "@/src/theme";

export default function ProfileScreen() {
  const { user, signOut, updateProfile } = useAuth();
  const router = useRouter();
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);

  useEffect(() => {
    api.get<Department[]>("/departments").then(setDepartments).catch(() => setDepartments([]));
  }, []);

  async function save() {
    setSaving(true);
    try {
      await updateProfile({ name, phone });
      setSavedAt(Date.now());
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    router.replace("/(auth)/login");
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="profile-screen">
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.heroCard}>
            <View style={styles.avatar}>
              {user?.picture ? (
                <Image source={{ uri: user.picture }} style={{ width: 64, height: 64, borderRadius: 32 }} />
              ) : (
                <Text style={styles.avatarText}>{(user?.name ?? "U").slice(0, 1).toUpperCase()}</Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>{user?.name}</Text>
              <Text style={styles.userEmail}>{user?.email}</Text>
              <View style={styles.providerChip}>
                <Ionicons name={user?.auth_provider === "google" ? "logo-google" : "key-outline"} size={11} color={colors.primary} />
                <Text style={styles.providerText}>{user?.auth_provider === "google" ? "Google" : "Email"}</Text>
              </View>
            </View>
          </View>

          <Text style={styles.section}>Profile Info</Text>
          <View style={styles.card}>
            <Field label="Display name" icon="person-outline">
              <TextInput testID="profile-name-input" value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.textSubtle} style={styles.input} />
            </Field>
            <View style={{ height: 10 }} />
            <Field label="Phone (for SMS updates)" icon="call-outline">
              <TextInput testID="profile-phone-input" value={phone ?? ""} onChangeText={setPhone} placeholder="+639XXXXXXXXX" placeholderTextColor={colors.textSubtle} keyboardType="phone-pad" style={styles.input} />
            </Field>
            <View style={{ height: 14 }} />
            <Button testID="profile-save-button" label={savedAt ? "Saved ✓" : "Save changes"} onPress={save} loading={saving} icon="save-outline" />
          </View>

          <Text style={styles.section}>Cebu Departments</Text>
          <View style={[styles.card, { gap: 8 }]}>
            {departments.map((d) => (
              <View key={d.dept_id} style={styles.deptRow}>
                <View style={styles.deptIcon}>
                  <Ionicons name={iconForDept(d.type)} size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.deptName}>{d.name}</Text>
                  <Text style={styles.deptDesc} numberOfLines={2}>{d.description}</Text>
                </View>
                <Text style={styles.deptContact}>{d.contact}</Text>
              </View>
            ))}
            {departments.length === 0 ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>No departments yet.</Text> : null}
          </View>

          <View style={{ height: 12 }} />
          <Button testID="profile-signout-button" label="Sign out" onPress={handleSignOut} variant="danger" icon="log-out-outline" />
          <View style={{ height: 16 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function iconForDept(type: string): keyof typeof Ionicons.glyphMap {
  switch (type) {
    case "police": return "shield-outline";
    case "utility": return "water-outline";
    case "national": return "business-outline";
    case "barangay": return "home-outline";
    default: return "flag-outline";
  }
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
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  heroCard: {
    flexDirection: "row", gap: 14, alignItems: "center",
    backgroundColor: colors.surface, borderRadius: radius.xl, padding: 16,
    borderWidth: 1, borderColor: colors.border, ...shadow.card,
  },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.surface, fontSize: 26, fontWeight: "900" },
  userName: { fontSize: 18, fontWeight: "900", color: colors.text },
  userEmail: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  providerChip: {
    flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginTop: 6,
    backgroundColor: colors.primarySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill,
  },
  providerText: { fontSize: 10, color: colors.primary, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.3 },
  section: { fontSize: 12, fontWeight: "800", color: colors.textMuted, letterSpacing: 0.4, textTransform: "uppercase", paddingHorizontal: 4, marginTop: 4 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  label: { fontSize: 11, fontWeight: "800", color: colors.textMuted, letterSpacing: 0.4, textTransform: "uppercase" },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.slate50, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.md },
  input: { flex: 1, fontSize: 14, color: colors.text, padding: 0 },
  deptRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  deptIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  deptName: { fontSize: 13, fontWeight: "800", color: colors.text },
  deptDesc: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  deptContact: { fontSize: 11, color: colors.primary, fontWeight: "700" },
});
