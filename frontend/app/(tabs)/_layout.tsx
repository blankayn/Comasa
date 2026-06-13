import { Ionicons } from "@expo/vector-icons";
import { Redirect, Tabs, useRouter } from "expo-router";
import React from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth/AuthContext";
import { colors, radius, shadow } from "@/src/theme";

export default function TabsLayout() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  if (!user) return <Redirect href="/(auth)/login" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: true,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "700" },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          height: 64 + insets.bottom,
          paddingBottom: insets.bottom + 6,
          paddingTop: 8,
          ...(Platform.OS === "android" ? { elevation: 12 } : {}),
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Feed",
          tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color} />,
          tabBarTestID: "tab-feed",
        }}
      />
      <Tabs.Screen
        name="map"
        options={{
          title: "Map",
          tabBarIcon: ({ color, size }) => <Ionicons name="map" size={size} color={color} />,
          tabBarTestID: "tab-map",
        }}
      />
      <Tabs.Screen
        name="submit-placeholder"
        options={{
          title: "",
          tabBarButton: () => (
            <Pressable
              testID="tab-submit-fab"
              onPress={() => router.push("/submit")}
              style={({ pressed }) => [styles.fabWrap, pressed && { opacity: 0.9 }]}
            >
              <View style={styles.fab}>
                <Ionicons name="add" size={28} color={colors.surface} />
              </View>
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen
        name="my-reports"
        options={{
          title: "My Reports",
          tabBarIcon: ({ color, size }) => <Ionicons name="document-text" size={size} color={color} />,
          tabBarTestID: "tab-my-reports",
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => <Ionicons name="person-circle" size={size} color={color} />,
          tabBarTestID: "tab-profile",
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  fabWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  fab: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.secondary,
    alignItems: "center", justifyContent: "center", marginTop: -22,
    borderWidth: 4, borderColor: colors.surface,
    borderTopLeftRadius: radius.pill, ...shadow.floating,
  },
});
