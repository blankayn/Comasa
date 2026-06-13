/** Placeholder so expo-router registers the tab; FAB navigates to /submit modal. */
import { useRouter } from "expo-router";
import React, { useEffect } from "react";
import { View } from "react-native";

export default function SubmitPlaceholder() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/(tabs)");
    router.push("/submit");
  }, [router]);
  return <View />;
}
