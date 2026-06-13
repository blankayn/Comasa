import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, Comment, Report } from "@/src/api/client";
import { useAuth } from "@/src/auth/AuthContext";
import { CategoryBadge, StatusBadge } from "@/src/components/ui";
import { colors, radius, shadow, statusMeta } from "@/src/theme";

const STATUS_ORDER: ("pending" | "in_progress" | "resolved")[] = ["pending", "in_progress", "resolved"];

export default function ReportDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [report, setReport] = useState<Report | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [commentText, setCommentText] = useState("");
  const [sending, setSending] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [r, c] = await Promise.all([
        api.get<Report>(`/reports/${id}`),
        api.get<Comment[]>(`/reports/${id}/comments`),
      ]);
      setReport(r);
      setComments(c);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function toggleUpvote() {
    if (!report) return;
    try {
      const res = await api.post<{ has_upvoted: boolean; upvote_count: number }>(`/reports/${report.report_id}/upvote`);
      setReport({ ...report, has_upvoted: res.has_upvoted, upvote_count: res.upvote_count });
    } catch (e) { console.warn(e); }
  }

  async function postComment() {
    if (!report || !commentText.trim()) return;
    setSending(true);
    try {
      const c = await api.post<Comment>(`/reports/${report.report_id}/comments`, { text: commentText.trim() });
      setComments((prev) => [...prev, c]);
      setCommentText("");
      setReport({ ...report, comment_count: report.comment_count + 1 });
    } catch (e) { console.warn(e); }
    finally { setSending(false); }
  }

  async function updateStatus(s: "pending" | "in_progress" | "resolved") {
    if (!report) return;
    setUpdatingStatus(true);
    try {
      const fresh = await api.patch<Report>(`/reports/${report.report_id}/status`, { status: s });
      setReport(fresh);
    } catch (e) { console.warn(e); }
    finally { setUpdatingStatus(false); }
  }

  if (loading || !report) {
    return (
      <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
        <View style={styles.loader}><ActivityIndicator color={colors.primary} size="large" /></View>
      </SafeAreaView>
    );
  }

  const isOwner = user?.user_id === report.reporter_id;

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]} testID="report-detail-screen">
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 60 : 0}>
        <View style={styles.header}>
          <Pressable testID="report-back-button" onPress={() => router.back()} style={styles.iconBtn}>
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1}>Report</Text>
          <Pressable testID="report-upvote-button" onPress={toggleUpvote} style={[styles.iconBtn, report.has_upvoted && { backgroundColor: colors.secondary + "22", borderColor: colors.secondary }]}>
            <Ionicons name={report.has_upvoted ? "arrow-up-circle" : "arrow-up-circle-outline"} size={22} color={report.has_upvoted ? colors.secondary : colors.text} />
          </Pressable>
        </View>

        <FlatList
          data={comments}
          keyExtractor={(c) => c.comment_id}
          ListHeaderComponent={
            <View style={{ gap: 12 }}>
              {report.photo_base64 ? (
                <Image source={{ uri: dataUri(report.photo_base64) }} style={styles.hero} />
              ) : (
                <View style={[styles.hero, { alignItems: "center", justifyContent: "center" }]}>
                  <Ionicons name="image-outline" size={48} color={colors.textSubtle} />
                </View>
              )}

              <View style={styles.card}>
                <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <CategoryBadge category={report.category} />
                  <StatusBadge status={report.status} />
                  <Text style={styles.timeText}>{new Date(report.created_at).toLocaleDateString()}</Text>
                </View>
                <Text style={styles.title}>{report.title}</Text>
                <Text style={styles.desc}>{report.description}</Text>

                <View style={styles.deptBox}>
                  <View style={styles.deptIconBox}>
                    <Ionicons name="business" size={16} color={colors.surface} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.deptLabel}>Forwarded to</Text>
                    <Text style={styles.deptName}>{report.department_name}</Text>
                  </View>
                </View>

                <View style={styles.locRow}>
                  <Ionicons name="location" size={14} color={colors.textMuted} />
                  <Text style={styles.locText} numberOfLines={2}>{report.address ?? `${report.latitude.toFixed(4)}, ${report.longitude.toFixed(4)}`}</Text>
                </View>

                <View style={styles.reporterRow}>
                  <View style={styles.reporterAvatar}>
                    <Text style={styles.reporterAvatarText}>
                      {(report.reporter_name ?? "?").slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.reporterName}>{report.reporter_name ?? "Anonymous"}</Text>
                    <Text style={styles.reporterMeta}>Reported {relTime(report.created_at)}</Text>
                  </View>
                  <View style={styles.upvoteCount}>
                    <Ionicons name="arrow-up" size={14} color={colors.secondary} />
                    <Text style={styles.upvoteText}>{report.upvote_count}</Text>
                  </View>
                </View>
              </View>

              {/* Status timeline */}
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Status Timeline</Text>
                <View style={{ gap: 10, marginTop: 8 }}>
                  {STATUS_ORDER.map((s, idx) => {
                    const entry = report.status_history.find((h) => h.status === s);
                    const active = !!entry;
                    return (
                      <View key={s} style={styles.timelineRow}>
                        <View style={[styles.timelineDot, active && { backgroundColor: statusMeta[s].text, borderColor: statusMeta[s].text }]}>
                          {active ? <Ionicons name="checkmark" size={12} color={colors.surface} /> : null}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.timelineLabel, !active && { color: colors.textSubtle }]}>{statusMeta[s].label}</Text>
                          {entry ? (
                            <Text style={styles.timelineMeta}>{new Date(entry.at).toLocaleString()}{entry.note ? ` · ${entry.note}` : ""}</Text>
                          ) : (
                            <Text style={styles.timelineMeta}>Not yet</Text>
                          )}
                        </View>
                        {idx < STATUS_ORDER.length - 1 ? <View style={styles.timelineLine} /> : null}
                      </View>
                    );
                  })}
                </View>

                {isOwner ? (
                  <View style={{ marginTop: 12, gap: 6 }}>
                    <Text style={styles.label}>Simulate department response (demo)</Text>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {STATUS_ORDER.map((s) => (
                        <Pressable
                          key={s}
                          testID={`status-set-${s}`}
                          onPress={() => updateStatus(s)}
                          disabled={updatingStatus || report.status === s}
                          style={[styles.statusBtn, report.status === s && { backgroundColor: statusMeta[s].text, borderColor: statusMeta[s].text }]}
                        >
                          <Text style={[styles.statusBtnText, report.status === s && { color: colors.surface }]}>
                            {statusMeta[s].label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>

              <View style={[styles.card, { paddingBottom: 8 }]}>
                <Text style={styles.sectionTitle}>Comments ({report.comment_count})</Text>
              </View>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.commentRow}>
              <View style={styles.commentAvatar}>
                <Text style={styles.reporterAvatarText}>{(item.user_name ?? "?").slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1, backgroundColor: colors.surface, padding: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={styles.commentName}>{item.user_name}</Text>
                  <Text style={styles.commentTime}>{relTime(item.created_at)}</Text>
                </View>
                <Text style={styles.commentText}>{item.text}</Text>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <Text style={styles.noComments}>Be the first to comment.</Text>
          }
          contentContainerStyle={{ padding: 14, gap: 8, paddingBottom: 90 }}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        />

        <View style={styles.composer}>
          <TextInput
            testID="comment-input"
            value={commentText}
            onChangeText={setCommentText}
            placeholder="Write a comment..."
            placeholderTextColor={colors.textSubtle}
            style={styles.commentInput}
          />
          <Pressable testID="comment-send-button" onPress={postComment} disabled={sending || !commentText.trim()} style={[styles.sendBtn, (!commentText.trim() || sending) && { opacity: 0.5 }]}>
            {sending ? <ActivityIndicator color={colors.surface} /> : <Ionicons name="send" size={18} color={colors.surface} />}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function dataUri(b64: string): string {
  return b64.startsWith("data:") ? b64 : `data:image/jpeg;base64,${b64}`;
}

function relTime(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  loader: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 8 },
  headerTitle: { fontSize: 18, fontWeight: "900", color: colors.text },
  iconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  hero: { width: "100%", height: 220, borderRadius: radius.xl, backgroundColor: colors.slate100 },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 14, borderWidth: 1, borderColor: colors.border, gap: 10, ...shadow.card },
  timeText: { fontSize: 11, color: colors.textMuted, fontWeight: "600" },
  title: { fontSize: 20, fontWeight: "900", color: colors.text, letterSpacing: -0.3 },
  desc: { fontSize: 14, color: colors.textMuted, lineHeight: 21 },
  deptBox: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.primarySoft, padding: 10, borderRadius: radius.md },
  deptIconBox: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  deptLabel: { fontSize: 10, color: colors.primary, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.4 },
  deptName: { fontSize: 14, color: colors.primary, fontWeight: "800" },
  locRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  locText: { fontSize: 12, color: colors.textMuted, flex: 1 },
  reporterRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  reporterAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.secondary, alignItems: "center", justifyContent: "center" },
  reporterAvatarText: { color: colors.surface, fontWeight: "900" },
  reporterName: { fontSize: 13, fontWeight: "800", color: colors.text },
  reporterMeta: { fontSize: 11, color: colors.textMuted },
  upvoteCount: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.secondary + "15", paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  upvoteText: { fontSize: 13, fontWeight: "800", color: colors.secondary },
  sectionTitle: { fontSize: 15, fontWeight: "900", color: colors.text },
  timelineRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, position: "relative" },
  timelineDot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border, alignItems: "center", justifyContent: "center", zIndex: 1 },
  timelineLine: { position: "absolute", left: 10, top: 22, width: 2, height: 24, backgroundColor: colors.border },
  timelineLabel: { fontSize: 13, fontWeight: "800", color: colors.text },
  timelineMeta: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  label: { fontSize: 11, fontWeight: "800", color: colors.textMuted, letterSpacing: 0.4, textTransform: "uppercase" },
  statusBtn: { flex: 1, paddingVertical: 8, alignItems: "center", borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface },
  statusBtnText: { fontSize: 11, fontWeight: "800", color: colors.text },
  noComments: { textAlign: "center", color: colors.textMuted, paddingVertical: 20, fontSize: 13 },
  commentRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  commentAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  commentName: { fontSize: 12, fontWeight: "800", color: colors.text },
  commentTime: { fontSize: 10, color: colors.textMuted },
  commentText: { fontSize: 13, color: colors.text, marginTop: 4, lineHeight: 19 },
  composer: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 12, paddingBottom: 16, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, flexDirection: "row", alignItems: "center", gap: 8 },
  commentInput: { flex: 1, backgroundColor: colors.slate50, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: colors.text },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
});
