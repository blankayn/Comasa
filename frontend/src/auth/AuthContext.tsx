/**
 * AuthContext — supports JWT email/password AND Emergent Google session_token.
 * Token persisted in expo-secure-store via storage.secureSet/secureGet.
 */
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

import { api, setToken, User } from "@/src/api/client";

type AuthState = {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string, phone?: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  updateProfile: (data: { name?: string; phone?: string }) => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

type AuthResp = { access_token: string; user: User };

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = useCallback(async () => {
    try {
      const me = await api.get<User>("/auth/me");
      setUser(me);
    } catch {
      setUser(null);
      await setToken(null);
    }
  }, []);

  const processSessionId = useCallback(async (sessionId: string) => {
    const data = await api.post<AuthResp>("/auth/google/session", { session_id: sessionId });
    await setToken(data.access_token);
    setUser(data.user);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        // Web: handle session_id in hash/query first
        if (Platform.OS === "web" && typeof window !== "undefined") {
          const hash = window.location.hash || "";
          const search = window.location.search || "";
          const sidMatch =
            hash.match(/session_id=([^&]+)/) ?? search.match(/session_id=([^&]+)/);
          if (sidMatch && sidMatch[1]) {
            try {
              await processSessionId(decodeURIComponent(sidMatch[1]));
              window.history.replaceState(null, "", window.location.pathname);
            } catch (e) {
              console.warn("Google session exchange failed", e);
            }
          }
        } else {
          // Mobile cold-start deep link
          const initial = await Linking.getInitialURL();
          if (initial) {
            const sid = parseSessionId(initial);
            if (sid) {
              try { await processSessionId(sid); } catch (e) { console.warn(e); }
            }
          }
        }
        await fetchMe();
      } finally {
        setLoading(false);
      }
    })();
  }, [fetchMe, processSessionId]);

  const signIn = async (email: string, password: string) => {
    const data = await api.post<AuthResp>("/auth/login", { email, password });
    await setToken(data.access_token);
    setUser(data.user);
  };

  const signUp = async (email: string, password: string, name: string, phone?: string) => {
    const data = await api.post<AuthResp>("/auth/register", { email, password, name, phone });
    await setToken(data.access_token);
    setUser(data.user);
  };

  const signInWithGoogle = async () => {
    const redirectUrl =
      Platform.OS === "web" && typeof window !== "undefined"
        ? `${window.location.origin}/`
        : Linking.createURL("auth");
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;

    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.location.href = authUrl;
      return;
    }

    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
    if (result.type === "success" && result.url) {
      const sid = parseSessionId(result.url);
      if (sid) await processSessionId(sid);
    }
  };

  const signOut = async () => {
    try { await api.post("/auth/logout"); } catch { /* ignore */ }
    await setToken(null);
    setUser(null);
  };

  const refresh = async () => { await fetchMe(); };

  const updateProfile = async (data: { name?: string; phone?: string }) => {
    const me = await api.patch<User>("/auth/me", data);
    setUser(me);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signUp, signInWithGoogle, signOut, refresh, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

function parseSessionId(url: string): string | null {
  const hashMatch = url.match(/[#?]session_id=([^&]+)/);
  if (hashMatch) return decodeURIComponent(hashMatch[1]);
  return null;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be inside AuthProvider");
  return ctx;
}
