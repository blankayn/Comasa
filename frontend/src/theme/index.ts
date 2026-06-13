/**
 * Cebu Civic Connect theme tokens.
 * Centralized colors/spacing/typography for StyleSheet consumption.
 */
export const colors = {
  bg: "#FAFAF7",
  surface: "#FFFFFF",
  overlay: "rgba(0,0,0,0.45)",

  primary: "#08415C",
  primaryHover: "#0A567A",
  primarySoft: "rgba(8,65,92,0.10)",

  secondary: "#E05A47",
  secondaryHover: "#F06B58",

  text: "#1E293B",
  textMuted: "#64748B",
  textInverse: "#FFFFFF",
  textSubtle: "#94A3B8",

  border: "#E2E8F0",
  borderStrong: "#CBD5E1",

  slate50: "#F8FAFC",
  slate100: "#F1F5F9",
  slate200: "#E2E8F0",

  // Status
  pendingBg: "#FEF3C7",
  pendingText: "#B45309",
  progressBg: "#DBEAFE",
  progressText: "#1D4ED8",
  resolvedBg: "#DCFCE7",
  resolvedText: "#15803D",

  // Category accents
  road: "#F59E0B",
  flood: "#0EA5E9",
  garbage: "#84CC16",
  streetlight: "#A855F7",
  water: "#06B6D4",
  crime: "#EF4444",
  noise: "#EC4899",
  other: "#64748B",
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
};

export const font = {
  // Use platform default font (no Google Fonts per Expo rule).
  size: {
    xs: 11,
    sm: 13,
    md: 15,
    lg: 18,
    xl: 22,
    xxl: 28,
    hero: 34,
  },
};

export const shadow = {
  card: {
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  floating: {
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 8,
  },
};

export type CategoryKey =
  | "road" | "flood" | "garbage" | "streetlight"
  | "water" | "crime" | "noise" | "other";

export const categoryMeta: Record<CategoryKey, { label: string; icon: string; color: string }> = {
  road:        { label: "Road",        icon: "construct-outline",   color: colors.road },
  flood:       { label: "Flood",       icon: "water-outline",       color: colors.flood },
  garbage:     { label: "Garbage",     icon: "trash-outline",       color: colors.garbage },
  streetlight: { label: "Streetlight", icon: "bulb-outline",        color: colors.streetlight },
  water:       { label: "Water",       icon: "color-fill-outline",  color: colors.water },
  crime:       { label: "Crime",       icon: "shield-outline",      color: colors.crime },
  noise:       { label: "Noise",       icon: "volume-high-outline", color: colors.noise },
  other:       { label: "Other",       icon: "ellipsis-horizontal", color: colors.other },
};

export const statusMeta = {
  pending:     { label: "Pending",     bg: colors.pendingBg,   text: colors.pendingText,  icon: "time-outline" },
  in_progress: { label: "In Progress", bg: colors.progressBg,  text: colors.progressText, icon: "construct-outline" },
  resolved:    { label: "Resolved",    bg: colors.resolvedBg,  text: colors.resolvedText, icon: "checkmark-circle-outline" },
};
