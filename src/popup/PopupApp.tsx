import React, { useState, useEffect } from "react";
import { MSG } from "@/lib/constants";
import type { AuthStatus, BulkCommitResult, CommitQueueStatus } from "@/lib/types";
import "@/styles/tailwind.css";
import type { ProgressStore } from "@/lib/progressStore";
import type { StreakData } from "@/lib/streakStore";
import {
  Logo, Flame, Ring, GitHub, Settings, Alert, Shield, Layers, Brain,
  Sync, Upload, Download, Notion, Obsidian, ChevR, Check, Retry, Git, Plug, X
} from "@/lib/icons";

// ---- Roadmap colour palette (deterministic by slug) ----
const PALETTE = ["#3b82f6","#a855f7","#34d27b","#f5b545","#ec4899","#06b6d4","#f97316","#8b5cf6"];
function roadmapColor(slug: string): string {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

// ---- Section wrapper ----
function Section({ icon: Ic, title, right, children, last = false }: {
  icon?: React.FC<{ size?: number; style?: React.CSSProperties }>;
  title: string; right?: React.ReactNode; children: React.ReactNode; last?: boolean;
}) {
  return (
    <div style={{ padding: "13px 16px", borderBottom: last ? "none" : "1px solid var(--rh-line)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 11 }}>
        {Ic && <Ic size={14} style={{ color: "var(--rh-t3)" }} />}
        <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.13em", textTransform: "uppercase", color: "var(--rh-t2)" }}>{title}</span>
        <div style={{ flex: 1 }} />
        {right}
      </div>
      {children}
    </div>
  );
}

// ---- Progress bar ----
function Bar({ value, max, color }: { value: number; max: number; color?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div style={{ height: 7, borderRadius: 99, background: "var(--rh-s3)", overflow: "hidden" }}>
      <div style={{ width: `${pct}%`, height: "100%", borderRadius: 99, background: color || "var(--rh-accent)", transition: "width .6s cubic-bezier(.22,1,.36,1)" }} />
    </div>
  );
}

// ---- Btn ----
function Btn({ variant = "ghost", size = "md", children, icon: Ic, block, onClick, disabled, style }: {
  variant?: "primary"|"ghost"|"danger"|"quiet"; size?: "sm"|"md"; children?: React.ReactNode;
  icon?: React.FC<{ size?: number }>; block?: boolean; onClick?: () => void; disabled?: boolean;
  style?: React.CSSProperties;
}) {
  const h = size === "sm" ? 30 : 38;
  const px = size === "sm" ? 11 : 16;
  const fs = size === "sm" ? 12.5 : 13.5;
  const bg: Record<string, string> = {
    primary: "var(--rh-accent)", ghost: "var(--rh-s3)", danger: "var(--rh-danger-soft)", quiet: "transparent",
  };
  const brd: Record<string, string> = {
    primary: "transparent", ghost: "var(--rh-line)", danger: "rgba(251,93,93,0.35)", quiet: "transparent",
  };
  const col: Record<string, string> = {
    primary: "#fff", ghost: "var(--rh-t1)", danger: "var(--rh-danger)", quiet: "var(--rh-t2)",
  };
  return (
    <button onClick={onClick} disabled={disabled} style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
      height: h, padding: `0 ${px}px`, borderRadius: "var(--rh-r-sm)",
      background: disabled ? "var(--rh-s3)" : bg[variant],
      border: `1px solid ${brd[variant]}`,
      color: disabled ? "var(--rh-t3)" : col[variant],
      fontSize: fs, fontWeight: 600, cursor: disabled ? "default" : "pointer",
      width: block ? "100%" : undefined, opacity: disabled ? 0.5 : 1,
      fontFamily: "var(--rh-font-ui)", whiteSpace: "nowrap",
      transition: "background .14s, border-color .14s",
      boxShadow: variant === "primary" ? `0 6px 18px -8px var(--rh-accent)` : "none",
      ...style,
    }}>
      {Ic && <Ic size={size === "sm" ? 14 : 15} />}
      {children}
    </button>
  );
}

// ---- Spinner ----
function Spinner() {
  return (
    <span style={{ display: "inline-block", width: 13, height: 13, borderRadius: "50%", border: "2px solid currentColor", borderTopColor: "transparent", animation: "rh-spin .8s linear infinite" }} />
  );
}

// ---- Token health banner ----
function TokenHealthBanner({ onReconnect }: { onReconnect: () => void }) {
  const [hasWarning, setHasWarning] = useState(false);
  useEffect(() => {
    chrome.storage.local.get(["token_health_warning"], (r) => setHasWarning(!!r.token_health_warning));
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if ("token_health_warning" in changes) setHasWarning(!!changes.token_health_warning.newValue);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  if (!hasWarning) return null;
  return (
    <div style={{ padding: "12px 16px", background: "var(--rh-danger-soft)", borderBottom: "1px solid rgba(251,93,93,0.28)", animation: "rh-rise .3s ease both" }}>
      <div style={{ display: "flex", gap: 10 }}>
        <Alert size={17} style={{ color: "var(--rh-danger)", flexShrink: 0, marginTop: 1 }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--rh-t1)" }}>GitHub token expired</div>
          <div style={{ fontSize: 12, color: "var(--rh-t2)", marginTop: 2, lineHeight: 1.5 }}>
            Commits are paused. Reconnect to resume syncing your learning log.
          </div>
          <Btn variant="danger" size="sm" icon={Plug} style={{ marginTop: 9 }} onClick={onReconnect}>
            Reconnect GitHub
          </Btn>
        </div>
      </div>
    </div>
  );
}

// ---- Historical import (Surface 5) ----
function HistoricalImportBanner() {
  const [topicCount, setTopicCount] = useState<number | null>(null);
  const [phase, setPhase] = useState<"intro"|"running"|"done">("intro");
  const [progress, setProgress] = useState<{ committed: number; total: number } | null>(null);
  const TOTAL_FALLBACK = topicCount || 0;

  useEffect(() => {
    chrome.storage.local.get(["fresh_install", "roadmaphub_settings"], (r) => {
      if (!r.fresh_install || r.roadmaphub_settings?.historicalImportDone) return;
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs[0]?.id || !tabs[0].url?.includes("roadmap.sh")) return;
        chrome.tabs.sendMessage(tabs[0].id!, { type: "GET_COMPLETED_TOPICS" }, (resp: { success: boolean; topics: any[] }) => {
          if (resp?.success && resp.topics?.length > 0) setTopicCount(resp.topics.length);
        });
      });
    });
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (changes.historical_import_progress?.newValue) {
        const p = changes.historical_import_progress.newValue;
        setProgress({ committed: p.committed, total: p.total });
        if (p.committed >= p.total) setTimeout(() => setPhase("done"), 500);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  if (topicCount === null || phase === "done" && (progress?.committed || 0) >= TOTAL_FALLBACK) {
    if (phase === "done") {
      return (
        <div style={{ padding: "14px 16px", background: "var(--rh-success-soft)", borderBottom: "1px solid rgba(52,210,123,0.25)", animation: "rh-rise .3s ease both" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
            <div style={{ width: 36, height: 36, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", background: "rgba(52,210,123,0.22)", color: "var(--rh-success)", animation: "rh-pop-in .4s cubic-bezier(.3,1.4,.5,1) both" }}>
              <Check size={20} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--rh-t1)" }}>Import complete</div>
              <div style={{ fontSize: 12, color: "var(--rh-t2)", marginTop: 1 }}>
                <strong style={{ fontFamily: "var(--rh-font-mono)", color: "var(--rh-success)" }}>{progress?.committed || topicCount}</strong> topics back-committed to GitHub.
              </div>
            </div>
          </div>
        </div>
      );
    }
    return null;
  }

  const handleImport = () => {
    setPhase("running");
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]?.id) return;
      chrome.tabs.sendMessage(tabs[0].id!, { type: "GET_COMPLETED_TOPICS" }, (resp: { success: boolean; topics: any[] }) => {
        if (!resp?.success) { setPhase("intro"); return; }
        chrome.runtime.sendMessage({ type: MSG.IMPORT_HISTORICAL_PROGRESS, topics: resp.topics }, () => {
          chrome.storage.local.remove("fresh_install");
        });
      });
    });
  };

  if (phase === "running") {
    const pct = progress ? Math.round((progress.committed / progress.total) * 100) : 0;
    return (
      <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--rh-line)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 9 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 600, color: "var(--rh-t1)" }}>
            <Spinner /> Importing history…
          </span>
          <span style={{ fontFamily: "var(--rh-font-mono)", fontSize: 12.5, fontWeight: 600, color: "var(--rh-accent)" }}>
            {progress?.committed ?? 0}<span style={{ color: "var(--rh-t3)" }}>/{progress?.total ?? topicCount}</span>
          </span>
        </div>
        <Bar value={progress?.committed ?? 0} max={progress?.total ?? topicCount ?? 1} />
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 9, fontSize: 11.5, color: "var(--rh-t3)" }}>
          <Git size={12} /> Committing topics… <div style={{ flex: 1 }} />
          <span style={{ fontFamily: "var(--rh-font-mono)" }}>{pct}%</span>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--rh-line)", background: "linear-gradient(120deg, var(--rh-accent-soft), transparent 70%)" }}>
      <div style={{ display: "flex", gap: 11 }}>
        <Upload size={18} style={{ color: "var(--rh-accent)", flexShrink: 0, marginTop: 1 }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--rh-t1)" }}>Import your history</div>
          <div style={{ fontSize: 12, color: "var(--rh-t2)", marginTop: 3, lineHeight: 1.5 }}>
            Scan every topic you've already completed on roadmap.sh and back-commit them retroactively — instant portfolio.
          </div>
          <Btn variant="primary" size="sm" icon={Upload} style={{ marginTop: 11 }} onClick={handleImport}>
            Start import · {topicCount} topics
          </Btn>
        </div>
      </div>
    </div>
  );
}

// ---- Streak widget (hero) ----
function StreakHero({ streak }: { streak: StreakData }) {
  const days = streak.commitDates.slice(-14);
  return (
    <div style={{ padding: 16, borderBottom: "1px solid var(--rh-line)", background: "linear-gradient(125deg, color-mix(in srgb, var(--rh-flame-2) 13%, var(--rh-s1)), var(--rh-s1) 60%)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ position: "relative", display: "grid", placeItems: "center", width: 60, height: 60, flexShrink: 0 }}>
          <span style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "radial-gradient(circle, color-mix(in srgb, var(--rh-flame-2) 40%, transparent), transparent 68%)" }} />
          <Flame size={48} animated />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontFamily: "var(--rh-font-mono)", fontSize: 42, fontWeight: 600, lineHeight: 0.9, color: "var(--rh-t1)" }}>
              {streak.currentStreak}
            </span>
            <span style={{ fontSize: 14, color: "var(--rh-t2)", fontWeight: 500 }}>day streak</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 7 }}>
            <span style={{ fontSize: 12, color: "var(--rh-t3)" }}>
              <strong style={{ fontFamily: "var(--rh-font-mono)", color: "var(--rh-t2)" }}>
                {(streak as any).totalLearningDays ?? streak.commitDates.length}
              </strong> total days
            </span>
            {(streak as any).weekendFreezeEnabled && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4, height: 20, padding: "0 7px", borderRadius: 99, fontSize: 11, fontWeight: 600, background: "var(--rh-accent-soft)", color: "var(--rh-accent-ink)", border: "1px solid var(--rh-accent-line)" }}>
                <Shield size={11} /> Freeze on
              </span>
            )}
          </div>
        </div>
      </div>
      {/* 14-day trail */}
      <div style={{ display: "flex", gap: 3, marginTop: 13 }}>
        {Array.from({ length: 14 }, (_, i) => {
          const d = new Date();
          d.setDate(d.getDate() - (13 - i));
          const key = new Intl.DateTimeFormat("en-CA").format(d);
          const active = days.includes(key);
          return (
            <div key={i} title={key} style={{
              flex: 1, height: 22, borderRadius: 3,
              background: active ? "var(--rh-flame-2)" : "var(--rh-s3)",
              border: `1px solid ${active ? "transparent" : "var(--rh-line)"}`,
            }} />
          );
        })}
      </div>
    </div>
  );
}

// ---- Roadmap progress list ----
function RoadmapList({ store }: { store: ProgressStore }) {
  const slugs = Object.keys(store)
    .filter((k) => store[k].total > 0)
    .sort((a, b) => store[b].progressPercent - store[a].progressPercent);

  if (slugs.length === 0) return (
    <p style={{ fontSize: 12, color: "var(--rh-t3)", textAlign: "center", padding: "8px 0", fontStyle: "italic" }}>
      Visit any roadmap.sh page and your progress will sync automatically.
    </p>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {slugs.map((slug) => {
        const r = store[slug];
        const pct = r.progressPercent;
        const color = roadmapColor(slug);
        return (
          <div key={slug}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 600, color: "var(--rh-t1)", whiteSpace: "nowrap", minWidth: 0 }}>
                <span style={{ width: 7, height: 7, borderRadius: 2, background: color, flexShrink: 0 }} />
                {r.displayName}
              </span>
              <span style={{ fontFamily: "var(--rh-font-mono)", fontSize: 11.5, color: "var(--rh-t3)", whiteSpace: "nowrap", flexShrink: 0, paddingLeft: 8 }}>
                <strong style={{ color: "var(--rh-t2)" }}>{r.completed}</strong>/{r.total} · {pct}%
              </span>
            </div>
            <Bar value={r.completed} max={r.total} color={color} />
          </div>
        );
      })}
    </div>
  );
}

// ---- Sync / queue status ----
function SyncStatus() {
  const [status, setStatus] = useState<CommitQueueStatus | null>(null);
  const [syncing, setSyncing] = useState(false);

  const refresh = () => {
    chrome.runtime.sendMessage({ type: MSG.GET_COMMIT_QUEUE_STATUS }, (s: CommitQueueStatus) => { if (s) setStatus(s); });
  };
  useEffect(() => { refresh(); const id = setInterval(refresh, 10000); return () => clearInterval(id); }, []);

  if (!status) return null;
  const lastSyncRecent = status.lastSuccessTimestamp > 0 && Date.now() - status.lastSuccessTimestamp < 86400000;
  if (!status.pendingCount && !status.permanentFailures.length && lastSyncRecent) return null;

  const lastSyncLabel = status.lastSuccessTimestamp > 0
    ? new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(
        -Math.round((Date.now() - status.lastSuccessTimestamp) / 60000), "minute")
    : "never";

  function forceSync() {
    setSyncing(true);
    chrome.runtime.sendMessage({ type: MSG.FORCE_SYNC_REPO }, () => { setSyncing(false); refresh(); });
  }

  return (
    <Section icon={Git} title="Sync status" right={
      <Btn variant="ghost" size="sm" icon={syncing ? undefined : Sync} onClick={forceSync} disabled={syncing}>
        {syncing ? <><Spinner /> Syncing</> : "Force sync"}
      </Btn>
    }>
      <div style={{ display: "flex", gap: 8 }}>
        {[
          { label: "Pending", val: status.pendingCount, tone: status.pendingCount ? "var(--rh-warn)" : "var(--rh-t2)" },
          { label: "Failed", val: status.permanentFailures.length, tone: status.permanentFailures.length ? "var(--rh-danger)" : "var(--rh-t2)" },
        ].map((s) => (
          <div key={s.label} style={{ flex: 1, padding: "9px 11px", background: "var(--rh-s2)", border: "1px solid var(--rh-line)", borderRadius: "var(--rh-r-md)" }}>
            <div style={{ fontFamily: "var(--rh-font-mono)", fontSize: 20, fontWeight: 600, color: s.tone, lineHeight: 1 }}>{s.val}</div>
            <div style={{ fontSize: 11, color: "var(--rh-t3)", marginTop: 3 }}>{s.label}</div>
          </div>
        ))}
        <div style={{ flex: 1.4, padding: "9px 11px", background: "var(--rh-s2)", border: "1px solid var(--rh-line)", borderRadius: "var(--rh-r-md)" }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--rh-t1)", lineHeight: 1.2 }}>{lastSyncLabel}</div>
          <div style={{ fontSize: 11, color: "var(--rh-t3)", marginTop: 3 }}>Last sync</div>
        </div>
      </div>
      {status.permanentFailures.map((f) => (
        <div key={f.id} style={{ display: "flex", alignItems: "flex-start", gap: 9, marginTop: 9, padding: "9px 11px", borderRadius: "var(--rh-r-sm)", background: "var(--rh-danger-soft)", border: "1px solid rgba(251,93,93,0.25)" }}>
          <Alert size={14} style={{ color: "var(--rh-danger)" }} />
          <span style={{ fontSize: 12, color: "var(--rh-t1)", flex: 1 }}>
            <strong style={{ fontFamily: "var(--rh-font-mono)" }}>{f.topicName}</strong>: {f.error}
          </span>
          <Btn variant="ghost" size="sm" icon={Retry} onClick={() => chrome.runtime.sendMessage({ type: "DISMISS_COMMIT_FAILURE", id: f.id }, refresh)}>Retry</Btn>
        </div>
      ))}
    </Section>
  );
}

// ---- Export buttons ----
function ExportButtons() {
  const [exporting, setExporting] = useState<"notes"|"obsidian"|null>(null);

  const today = () => new Intl.DateTimeFormat("en-CA").format(new Date());
  const download = (markdown: string, filename: string) => {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([markdown], { type: "text/markdown" })), download: filename });
    a.click(); URL.revokeObjectURL(a.href);
  };

  function exportNotes() {
    setExporting("notes");
    chrome.runtime.sendMessage({ type: MSG.EXPORT_NOTES }, (resp: { success: boolean; markdown?: string }) => {
      setExporting(null);
      if (resp?.success && resp.markdown) download(resp.markdown, `roadmaphub-export-${today()}.md`);
    });
  }
  function exportObsidian() {
    setExporting("obsidian");
    chrome.runtime.sendMessage({ type: MSG.EXPORT_OBSIDIAN }, (resp: { success: boolean; markdown?: string }) => {
      setExporting(null);
      if (resp?.success && resp.markdown) download(resp.markdown, `roadmaphub-obsidian-${today()}.md`);
    });
  }

  return (
    <div style={{ display: "flex", gap: 8 }}>
      <Btn variant="ghost" block icon={Notion} onClick={exportNotes} disabled={!!exporting}>
        {exporting === "notes" ? <><Spinner /> Exporting…</> : "Notion"}
      </Btn>
      <Btn variant="ghost" block icon={Obsidian} onClick={exportObsidian} disabled={!!exporting}>
        {exporting === "obsidian" ? <><Spinner /> Exporting…</> : "Obsidian"}
      </Btn>
    </div>
  );
}

// ---- SRS review reminder ----
function ReviewReminder() {
  const [due, setDue] = useState<number | null>(null);
  useEffect(() => {
    chrome.runtime.sendMessage({ type: MSG.GET_DUE_REVIEWS }, (resp: { cards: any[] }) => {
      if (resp?.cards) setDue(resp.cards.length);
    });
  }, []);
  if (!due) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 13px", borderRadius: "var(--rh-r-md)", background: "var(--rh-s2)", border: "1px solid var(--rh-line)" }}>
      <Ring value={due} max={10} size={44} stroke={5} color="var(--rh-accent)">
        <span style={{ fontFamily: "var(--rh-font-mono)", fontSize: 15, fontWeight: 600, color: "var(--rh-t1)" }}>{due}</span>
      </Ring>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--rh-t1)" }}>{due} topic{due !== 1 ? "s" : ""} due today</div>
        <div style={{ fontSize: 12, color: "var(--rh-t2)", marginTop: 1 }}>Spaced repetition keeps recall sharp.</div>
      </div>
      <Btn variant="primary" size="sm" onClick={() => {}}>Review <ChevR size={13} /></Btn>
    </div>
  );
}

// ---- Bulk commit ----
function BulkCommitBtn() {
  const [bulking, setBulking] = useState(false);
  const [msg, setMsg] = useState("");

  async function handleBulkCommit() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs[0]?.id || !tabs[0].url?.includes("roadmap.sh")) {
      setMsg("Open a roadmap.sh page first."); setTimeout(() => setMsg(""), 3000); return;
    }
    setBulking(true); setMsg("Scanning…");
    chrome.tabs.sendMessage(tabs[0].id!, { type: "GET_COMPLETED_TOPICS" }, (resp: { success: boolean; topics: any[] }) => {
      if (!resp?.success || !resp.topics?.length) { setMsg("No completed topics found."); setBulking(false); setTimeout(() => setMsg(""), 3000); return; }
      chrome.runtime.sendMessage({ type: MSG.BULK_COMMIT, payload: { topics: resp.topics } }, (res: { success: boolean; result?: BulkCommitResult; error?: string }) => {
        setBulking(false);
        if (res?.success && res.result) {
          const r = res.result;
          setMsg(r.committed > 0 ? `✓ Committed ${r.committed}${r.skipped ? `, skipped ${r.skipped}` : ""} topics` : "All topics already committed.");
        } else { setMsg(res?.error || "Bulk commit failed."); }
        setTimeout(() => setMsg(""), 5000);
      });
    });
  }

  return (
    <div>
      <Btn variant="ghost" block icon={Sync} onClick={handleBulkCommit} disabled={bulking}>
        {bulking ? <><Spinner /> Committing…</> : "Bulk commit this roadmap"}
      </Btn>
      {msg && <p style={{ fontSize: 11.5, textAlign: "center", marginTop: 6, color: "var(--rh-t2)" }}>{msg}</p>}
    </div>
  );
}

// ======= Main PopupApp =======

export function PopupApp() {
  const [authStatus, setAuthStatus] = useState<AuthStatus>({ isLoggedIn: false });
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [streak, setStreak] = useState<StreakData | null>(null);
  const [store, setStore] = useState<ProgressStore>({});

  useEffect(() => {
    chrome.runtime.sendMessage({ type: MSG.GET_AUTH_STATUS }, (resp: AuthStatus) => setAuthStatus(resp));
    chrome.runtime.sendMessage({ type: MSG.GET_STREAK }, (data: StreakData) => { if (data) setStreak(data); });
    chrome.storage.local.get(["roadmap_progress"], (r) => setStore(r.roadmap_progress || {}));
    const listener = (ch: Record<string, chrome.storage.StorageChange>) => {
      if (ch.roadmap_progress) setStore(ch.roadmap_progress.newValue || {});
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  function handleConnect() {
    setLoginLoading(true); setLoginError("");
    chrome.runtime.sendMessage({ type: MSG.LOGIN_GITHUB }, (resp: { success: boolean; error?: string }) => {
      setLoginLoading(false);
      if (resp?.success) chrome.runtime.sendMessage({ type: MSG.GET_AUTH_STATUS }, (s: AuthStatus) => setAuthStatus(s));
      else setLoginError(resp?.error || "Connection failed. Please try again.");
    });
  }

  function handleLogout() {
    chrome.runtime.sendMessage({ type: MSG.LOGOUT_GITHUB }, () => setAuthStatus({ isLoggedIn: false }));
  }

  return (
    <div style={{
      width: 380, background: "var(--rh-s1)", color: "var(--rh-t1)",
      fontFamily: "var(--rh-font-ui)", display: "flex", flexDirection: "column",
      maxHeight: 640, boxShadow: "var(--rh-shadow-pop)",
      WebkitFontSmoothing: "antialiased",
    }}>
      {/* ---- header ---- */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: "1px solid var(--rh-line)", background: "var(--rh-s1)", flexShrink: 0 }}>
        <Logo size={26} />
        <div style={{ flex: 1, lineHeight: 1.2 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--rh-t1)", letterSpacing: "-0.01em" }}>RoadmapHub</div>
        </div>

        {authStatus.isLoggedIn && (
          <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "3px 4px 3px 10px", borderRadius: 99, background: "var(--rh-s3)", border: "1px solid var(--rh-line)" }}>
            <GitHub size={13} style={{ color: "var(--rh-t2)" }} />
            <span style={{ fontFamily: "var(--rh-font-mono)", fontSize: 11.5, color: "var(--rh-t2)", fontWeight: 600 }}>{authStatus.username}</span>
            {authStatus.avatarUrl && (
              <img src={authStatus.avatarUrl} alt="" style={{ width: 22, height: 22, borderRadius: "50%" }} />
            )}
          </div>
        )}

        <button onClick={() => chrome.runtime.openOptionsPage()} style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: "var(--rh-r-sm)", background: "none", border: "none", color: "var(--rh-t2)", cursor: "pointer" }}>
          <Settings size={17} />
        </button>
      </div>

      {/* ---- scrollable body ---- */}
      <div style={{ overflowY: "auto", flex: 1 }}>

        {/* token health warning */}
        {authStatus.isLoggedIn && <TokenHealthBanner onReconnect={handleConnect} />}

        {/* historical import */}
        {authStatus.isLoggedIn && <HistoricalImportBanner />}

        {/* not connected */}
        {!authStatus.isLoggedIn && (
          <div style={{ padding: 24 }}>
            {loginError && (
              <div style={{ padding: "10px 12px", borderRadius: "var(--rh-r-sm)", background: "var(--rh-danger-soft)", border: "1px solid rgba(251,93,93,0.35)", fontSize: 12, color: "var(--rh-danger)", marginBottom: 16 }}>
                {loginError}
              </div>
            )}
            <p style={{ fontSize: 13, color: "var(--rh-t2)", lineHeight: 1.55, marginBottom: 20 }}>
              Connect GitHub to start auto-committing your roadmap.sh learning progress.
            </p>
            <Btn variant="primary" block icon={loginLoading ? undefined : GitHub} onClick={handleConnect} disabled={loginLoading}>
              {loginLoading ? <><Spinner /> Signing in…</> : "Connect GitHub"}
            </Btn>
            <div style={{ marginTop: 20, padding: 14, background: "var(--rh-s3)", borderRadius: "var(--rh-r-md)", border: "1px solid var(--rh-line)" }}>
              <p style={{ fontSize: 11.5, fontWeight: 600, color: "var(--rh-t2)", marginBottom: 10 }}>Quick start</p>
              <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                {["Connect GitHub above to create your learning repo.", "Mark any topic done on roadmap.sh — a panel slides in.", "Press D or Ctrl+Shift+D to trigger the panel manually."].map((step, i) => (
                  <li key={i} style={{ display: "flex", gap: 9, fontSize: 12, color: "var(--rh-t3)", lineHeight: 1.5 }}>
                    <span style={{ fontFamily: "var(--rh-font-mono)", width: 18, height: 18, borderRadius: "50%", background: "var(--rh-accent-soft)", color: "var(--rh-accent-ink)", display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}

        {/* streak hero */}
        {authStatus.isLoggedIn && streak && streak.currentStreak > 0 && (
          <StreakHero streak={streak} />
        )}

        {/* roadmap progress */}
        {authStatus.isLoggedIn && (
          <Section icon={Layers} title="Roadmaps">
            <RoadmapList store={store} />
            <div style={{ marginTop: 12 }}>
              <BulkCommitBtn />
            </div>
          </Section>
        )}

        {/* sync status (only when there's something to report) */}
        {authStatus.isLoggedIn && <SyncStatus />}

        {/* review */}
        {authStatus.isLoggedIn && (
          <Section icon={Brain} title="Review">
            <ReviewReminder />
          </Section>
        )}

        {/* exports */}
        {authStatus.isLoggedIn && (
          <Section icon={Download} title="Export" last>
            <ExportButtons />
          </Section>
        )}
      </div>

      {/* ---- footer ---- */}
      <button onClick={() => chrome.runtime.openOptionsPage()} style={{ display: "flex", alignItems: "center", gap: 8, padding: "11px 16px", borderTop: "1px solid var(--rh-line)", borderLeft: "none", borderRight: "none", borderBottom: "none", background: "var(--rh-s1)", color: "var(--rh-t2)", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "var(--rh-font-ui)", flexShrink: 0 }}>
        <Settings size={15} /> All settings <div style={{ flex: 1 }} /> <ChevR size={15} />
      </button>

      {/* inject keyframes for this shadow context */}
      <style>{`
        @keyframes rh-rise { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:none} }
        @keyframes rh-pop-in { 0%{transform:scale(.86)} 60%{transform:scale(1.04)} 100%{transform:scale(1)} }
        @keyframes rh-flicker { 0%,100%{transform:scale(1) rotate(-1deg);opacity:1} 50%{transform:scale(1.06,.97) rotate(1.5deg);opacity:.92} }
        @keyframes rh-spin { to{transform:rotate(360deg)} }
        body, #popup-root { background: var(--rh-s1); font-family: var(--rh-font-ui); }
      `}</style>
    </div>
  );
}
