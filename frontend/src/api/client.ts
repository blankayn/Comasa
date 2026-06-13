/**
 * Centralized API client for Cebu Civic Connect.
 * Reads backend URL from EXPO_PUBLIC_BACKEND_URL.
 * Attaches Bearer token from secure storage when present.
 */
import { storage } from "@/src/utils/storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL ?? "";
export const TOKEN_KEY = "ccc.session_token";

export type ApiError = { status: number; detail: string };

async function getToken(): Promise<string | null> {
  return await storage.secureGet<string>(TOKEN_KEY, "");
}

export async function setToken(token: string | null): Promise<void> {
  if (!token) await storage.secureRemove(TOKEN_KEY);
  else await storage.secureSet(TOKEN_KEY, token);
}

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}/api${path}`, { ...init, headers });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const detail =
      (data && typeof data === "object" && "detail" in data && typeof (data as { detail: unknown }).detail === "string"
        ? (data as { detail: string }).detail
        : `Request failed (${res.status})`);
    const err: ApiError = { status: res.status, detail };
    throw err;
  }
  return data as T;
}

export const api = {
  get: <T>(p: string) => request<T>(p, { method: "GET" }),
  post: <T>(p: string, body?: unknown) =>
    request<T>(p, { method: "POST", body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(p: string, body?: unknown) =>
    request<T>(p, { method: "PATCH", body: body ? JSON.stringify(body) : undefined }),
  del: <T>(p: string) => request<T>(p, { method: "DELETE" }),
};

// ------------- Types -------------
export type User = {
  user_id: string;
  email: string;
  name: string;
  picture?: string | null;
  phone?: string | null;
  auth_provider: string;
  role: "citizen" | "dept_staff";
  dept_id?: string | null;
  dept_name?: string | null;
  created_at: string;
};

export type ReportStatus = "pending" | "in_progress" | "resolved";
export type Category =
  | "road" | "flood" | "garbage" | "streetlight"
  | "water" | "crime" | "noise" | "other";

export type Report = {
  report_id: string;
  title: string;
  description: string;
  category: Category;
  status: ReportStatus;
  latitude: number;
  longitude: number;
  address?: string | null;
  photo_base64?: string | null;
  is_anonymous: boolean;
  reporter_id?: string | null;
  reporter_name?: string | null;
  reporter_picture?: string | null;
  department_id?: string | null;
  department_name?: string | null;
  upvote_count: number;
  has_upvoted: boolean;
  comment_count: number;
  status_history: { status: ReportStatus; note?: string; at: string; by?: string; by_name?: string; by_role?: string }[];
  created_at: string;
  updated_at: string;
};

export type Comment = {
  comment_id: string;
  report_id: string;
  user_id: string;
  user_name?: string;
  user_picture?: string | null;
  text: string;
  created_at: string;
};

export type Notification = {
  notification_id: string;
  user_id: string;
  title: string;
  body: string;
  report_id?: string | null;
  read: boolean;
  created_at: string;
};

export type Department = {
  dept_id: string;
  name: string;
  type: string;
  description: string;
  contact: string;
  center: { lat: number; lng: number };
};
