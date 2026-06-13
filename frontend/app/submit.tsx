import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api } from "@/src/api/client";
import { Button } from "@/src/components/ui";
import { categoryMeta, CategoryKey, colors, radius, shadow } from "@/src/theme";

type LocationState = { lat: number; lng: number; address?: string } | null;

export default function SubmitScreen() {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<CategoryKey>("road");
  const [photoB64, setPhotoB64] = useState<string | null>(null);
  const [loc, setLoc] = useState<LocationState>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function detectLocation() {
    setError(null);
    setLocLoading(true);
    try {
      const cur = await Location.getForegroundPermissionsAsync();
      let granted = cur.status === "granted";
      if (!granted) {
        if (cur.canAskAgain) {
          const req = await Location.requestForegroundPermissionsAsync();
          granted = req.status === "granted";
          if (!granted && !req.canAskAgain) {
            showSettingsHint();
            return;
          }
        } else {
          showSettingsHint();
          return;
        }
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      let address: string | undefined;
      try {
        const places = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        if (places[0]) {
          const p = places[0];
          address = [p.name, p.street, p.district, p.city ?? "Cebu City"].filter(Boolean).join(", ");
        }
      } catch { /* ignore */ }
      setLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude, address: address ?? "Cebu City" });
    } catch (e: unknown) {
      console.warn(e);
      setError("Could not detect location. Make sure location is enabled.");
    } finally {
      setLocLoading(false);
    }
  }

  function showSettingsHint() {
    setError("Location permission denied. Open Settings to enable it.");
  }

  async function pickPhoto(fromCamera: boolean) {
    setError(null);
    try {
      const perm = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== "granted") {
        if (!perm.canAskAgain) {
          setError(`${fromCamera ? "Camera" : "Photo library"} permission denied. Open Settings to enable.`);
        } else {
          setError(`${fromCamera ? "Camera" : "Photo library"} permission required.`);
        }
        return;
      }
      const opts: ImagePicker.ImagePickerOptions = {
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.55,
        base64: true,
        allowsEditing: true,
        aspect: [4, 3],
      };
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync(opts)
        : await ImagePicker.launchImageLibraryAsync(opts);
      if (!res.canceled && res.assets[0]) {
        const asset = res.assets[0];
        if (asset.base64) setPhotoB64(`data:image/jpeg;base64,${asset.base64}`);
      }
    } catch (e) {
      console.warn(e);
      setError("Could not load image.");
    }
  }

  async function submit() {
    setError(null);
    if (title.trim().length < 3) return setError("Title must be at least 3 characters.");
    if (description.trim().length < 10) return setError("Please describe the issue (10+ characters).");
    if (!loc) return setError("Please detect or set your location.");
    setSubmitting(true);
    try {
      const created = await api.post<{ report_id: string }>("/reports", {
        title: title.trim(),
        description: description.trim(),
        category,
        latitude: loc.lat,
        longitude: loc.lng,
        address: loc.address,
        photo_base64: photoB64,
        is_anonymous: anonymous,
      });
      router.replace(`/report/${created.report_id}`);
    } catch (e: unknown) {
      const detail = (e && typeof e === "object" && "detail" in e) ? String((e as { detail: string }).detail) : "Could not submit. Try again.";
      setError(detail);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]} testID="submit-screen">
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.header}>
          <Pressable testID="submit-close-button" onPress={() => router.back()} style={styles.iconBtn}>
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>New Report</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Photo */}
          <Pressable testID="submit-photo-area" onPress={() => pickPhoto(true)} style={styles.photoBox}>
            {photoB64 ? (
              <Image source={{ uri: photoB64 }} style={styles.photoPreview} />
            ) : (
              <View style={styles.photoEmpty}>
                <Ionicons name="camera-outline" size={32} color={colors.primary} />
                <Text style={styles.photoTitle}>Take a photo</Text>
                <Text style={styles.photoHint}>or pick one from your gallery</Text>
              </View>
            )}
          </Pressable>
          <View style={styles.photoBtnRow}>
            <Pressable testID="submit-camera-btn" onPress={() => pickPhoto(true)} style={[styles.photoBtn, { flex: 1 }]}>
              <Ionicons name="camera" size={16} color={colors.primary} />
              <Text style={styles.photoBtnText}>Camera</Text>
            </Pressable>
            <Pressable testID="submit-gallery-btn" onPress={() => pickPhoto(false)} style={[styles.photoBtn, { flex: 1 }]}>
              <Ionicons name="images" size={16} color={colors.primary} />
              <Text style={styles.photoBtnText}>Gallery</Text>
            </Pressable>
            {photoB64 ? (
              <Pressable testID="submit-clear-photo" onPress={() => setPhotoB64(null)} style={[styles.photoBtn, { width: 44 }]}>
                <Ionicons name="trash" size={16} color={colors.secondary} />
              </Pressable>
            ) : null}
          </View>

          {/* Title */}
          <Text style={styles.label}>Title</Text>
          <TextInput
            testID="submit-title-input"
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Huge pothole on Gorordo"
            placeholderTextColor={colors.textSubtle}
            style={styles.input}
            maxLength={120}
          />

          {/* Category */}
          <Text style={styles.label}>Category</Text>
          <View style={styles.categoryGrid}>
            {(Object.keys(categoryMeta) as CategoryKey[]).map((k) => {
              const m = categoryMeta[k];
              const active = category === k;
              return (
                <Pressable
                  key={k}
                  testID={`submit-cat-${k}`}
                  onPress={() => setCategory(k)}
                  style={[styles.catChip, active && { backgroundColor: m.color + "22", borderColor: m.color }]}
                >
                  <Ionicons name={m.icon as keyof typeof Ionicons.glyphMap} size={14} color={active ? m.color : colors.textMuted} />
                  <Text style={[styles.catChipText, active && { color: m.color, fontWeight: "800" }]}>{m.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {/* Description */}
          <Text style={styles.label}>Description</Text>
          <TextInput
            testID="submit-desc-input"
            value={description}
            onChangeText={setDescription}
            placeholder="Describe what you saw, when, and why it matters."
            placeholderTextColor={colors.textSubtle}
            style={[styles.input, { minHeight: 110, textAlignVertical: "top" }]}
            multiline
            maxLength={2000}
          />

          {/* Location */}
          <Text style={styles.label}>Location</Text>
          <View style={styles.locCard}>
            {loc ? (
              <View style={{ flex: 1 }}>
                <Text style={styles.locTitle} numberOfLines={2}>{loc.address ?? "Selected location"}</Text>
                <Text style={styles.locMeta}>{loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}</Text>
              </View>
            ) : (
              <View style={{ flex: 1 }}>
                <Text style={styles.locTitle}>Not set</Text>
                <Text style={styles.locMeta}>Auto-detect to pinpoint your report.</Text>
              </View>
            )}
            <Pressable testID="submit-detect-loc" onPress={detectLocation} disabled={locLoading} style={styles.locBtn}>
              {locLoading ? <ActivityIndicator color={colors.surface} /> : <Ionicons name="locate" size={18} color={colors.surface} />}
            </Pressable>
          </View>

          {/* Anonymous */}
          <View style={styles.anonRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.anonTitle}>Submit anonymously</Text>
              <Text style={styles.anonHint}>Your name won&apos;t show on the report.</Text>
            </View>
            <Switch
              testID="submit-anon-toggle"
              value={anonymous}
              onValueChange={setAnonymous}
              trackColor={{ false: colors.slate200, true: colors.primary }}
              thumbColor={colors.surface}
            />
          </View>

          {error ? (
            <View style={styles.errorBox} testID="submit-error">
              <Ionicons name="alert-circle" size={16} color={colors.crime} />
              <Text style={styles.errorText}>{error}</Text>
              {error.includes("Settings") ? (
                <Pressable onPress={() => Linking.openSettings()} testID="submit-open-settings">
                  <Text style={styles.errorAction}>Open</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <Button
            testID="submit-publish-button"
            label="Submit Report"
            onPress={submit}
            loading={submitting}
            icon="send"
          />
          <View style={{ height: 16 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 8 },
  headerTitle: { fontSize: 18, fontWeight: "900", color: colors.text },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  content: { padding: 16, gap: 10, paddingBottom: 24 },
  photoBox: { width: "100%", height: 200, backgroundColor: colors.slate100, borderRadius: radius.xl, borderWidth: 2, borderColor: colors.border, borderStyle: "dashed", overflow: "hidden" },
  photoPreview: { width: "100%", height: "100%" },
  photoEmpty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 4 },
  photoTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  photoHint: { fontSize: 12, color: colors.textMuted },
  photoBtnRow: { flexDirection: "row", gap: 8 },
  photoBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    paddingVertical: 10, backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
  },
  photoBtnText: { fontSize: 13, fontWeight: "700", color: colors.primary },
  label: { fontSize: 11, fontWeight: "800", color: colors.textMuted, letterSpacing: 0.4, textTransform: "uppercase", marginTop: 4 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: colors.text },
  categoryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  catChip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  catChipText: { fontSize: 12, fontWeight: "700", color: colors.textMuted },
  locCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, ...shadow.card },
  locTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  locMeta: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  locBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  anonRow: { flexDirection: "row", alignItems: "center", padding: 12, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, gap: 12 },
  anonTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  anonHint: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#FEE2E2", borderRadius: radius.md, padding: 10 },
  errorText: { color: "#B91C1C", fontSize: 13, flex: 1 },
  errorAction: { color: colors.primary, fontWeight: "800" },
});
