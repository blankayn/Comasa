/**
 * Shared UI primitives reused across screens.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";

import { categoryMeta, colors, radius, shadow, statusMeta } from "@/src/theme";

type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  fullWidth?: boolean;
};

export function Button({
  label, onPress, variant = "primary", loading, disabled,
  icon, style, testID, fullWidth = true,
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const base: ViewStyle =
    variant === "primary"
      ? { backgroundColor: colors.primary }
      : variant === "secondary"
        ? { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.primary }
        : variant === "danger"
          ? { backgroundColor: colors.secondary }
          : { backgroundColor: "transparent" };

  const textColor =
    variant === "secondary" ? colors.primary :
    variant === "ghost" ? colors.primary : colors.textInverse;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      testID={testID}
      style={({ pressed }) => [
        styles.btn,
        base,
        fullWidth && { alignSelf: "stretch" },
        isDisabled && { opacity: 0.5 },
        pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={textColor} /> : null}
          <Text style={[styles.btnText, { color: textColor }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

type CategoryBadgeProps = { category: keyof typeof categoryMeta; small?: boolean };
export function CategoryBadge({ category, small }: CategoryBadgeProps) {
  const meta = categoryMeta[category];
  return (
    <View style={[styles.badge, { backgroundColor: meta.color + "20" }, small && { paddingHorizontal: 8, paddingVertical: 3 }]}>
      <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={small ? 11 : 13} color={meta.color} />
      <Text style={[styles.badgeText, { color: meta.color }, small && { fontSize: 10 }]}>{meta.label}</Text>
    </View>
  );
}

type StatusBadgeProps = { status: keyof typeof statusMeta; small?: boolean };
export function StatusBadge({ status, small }: StatusBadgeProps) {
  const meta = statusMeta[status];
  return (
    <View style={[styles.badge, { backgroundColor: meta.bg }, small && { paddingHorizontal: 8, paddingVertical: 3 }]}>
      <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={small ? 11 : 13} color={meta.text} />
      <Text style={[styles.badgeText, { color: meta.text }, small && { fontSize: 10 }]}>{meta.label}</Text>
    </View>
  );
}

type CardProps = { children: React.ReactNode; style?: StyleProp<ViewStyle> };
export function Card({ children, style }: CardProps) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Section({ title, action, style }: { title: string; action?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, style]}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action}
    </View>
  );
}

export function EmptyState({ icon, title, subtitle }: { icon: keyof typeof Ionicons.glyphMap; title: string; subtitle?: string }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIconWrap}>
        <Ionicons name={icon} size={36} color={colors.textMuted} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export const cardStyles: TextStyle | ViewStyle | Record<string, unknown> = {};

const styles = StyleSheet.create({
  btn: {
    borderRadius: radius.lg,
    paddingVertical: 14,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnText: {
    fontSize: 15,
    fontWeight: "700",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    alignSelf: "flex-start",
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    ...shadow.card,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.3,
  },
  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.slate100,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 4,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },
});
