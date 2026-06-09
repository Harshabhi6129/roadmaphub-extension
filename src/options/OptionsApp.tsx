import React, { useState, useEffect } from "react";
import { MSG } from "@/lib/constants";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import type { ExtensionSettings } from "@/lib/types";
import "@/styles/tailwind.css";
import {
  Logo, GitHub, Brain, Notion, Obsidian, Globe, Layers, Alert, Settings,
  Sync, Download, Book, Plug, CheckCircle, ChevD, Back, Check,
} from "@/lib/icons";

const TOKEN_HELP = `Available variables:
  {action}  → "learn" or "update"
  {roadmap} → roadmap slug (e.g. "backend")
  {topic}   → topic name (e.g. "ACID Properties")
  {date}    → today's date (YYYY-MM-DD)`;

const NOTION_STEPS = [
  'Visit notion.so/my-integrations and click "New integration".',
  'Name it "RoadmapHub", pick your workspace, and submit.',
  'Copy the "Internal Integration Secret" — paste it in the token field above.',
  "Open your target database → ··· → Connections → add RoadmapHub.",
  "Copy the database ID from its URL (the 32-char string before the ?v=).",
];

const NAV = [
  { id: "github",   label: "GitHub",           Icon: GitHub  },
  { id: "sr",       label: "Spaced Repetition", Icon: Brain   },
  { id: "notion",   label: "Notion",            Icon: Notion  },
  { id: "obsidian", label: "Obsidian",          Icon: Obsidian},
  { id: "profile",  label: "Public Profile",    Icon: Globe   },
  { id: "roadmaps", label: "Custom Roadmaps",   Icon: Layers  },
  { id: "danger",   label: "Danger Zone",       Icon: Alert   },
] as const;

type NavId = (typeof NAV)[number]["id"];

// ---- Toggle ----
function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch" aria-checked={on}
      onClick={() => onChange(!on)}
      style={{
        position: "relative", width: 38, height: 22, borderRadius: 99, flexShrink: 0,
        background: on ? "var(--rh-accent)" : "var(--rh-s3)",
        border: `1px solid ${on ? "transparent" : "var(--rh-line-2)"}`,
        cursor: "pointer", transition: "background .18s, border-color .18s",
      }}>
      <span style={{
        position: "absolute", top: 2, left: 2, width: 16, height: 16, borderRadius: "50%",
        background: on ? "#fff" : "#cfd6e0",
        transition: "transform .18s cubic-bezier(.4,1.3,.5,1), background .18s",
        transform: on ? "translateX(16px)" : "none",
      }} />
    </button>
  );
}

// ---- Setting row (label + desc on left, control on right) ----
function Row({ title, desc, control, children, align = "center" }: {
  title: string; desc?: string; control?: React.ReactNode; children?: React.ReactNode;
  align?: "center"|"top";
}) {
  return (
    <div style={{ display: "flex", alignItems: align === "top" ? "flex-start" : "center", gap: 20, padding: "var(--rh-row, 12px) 0" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--rh-t1)" }}>{title}</div>
        {desc && <div style={{ fontSize: 12.5, color: "var(--rh-t2)", marginTop: 4, lineHeight: 1.5, maxWidth: 520, whiteSpace: "pre-line" }}>{desc}</div>}
        {children}
      </div>
      {control && <div style={{ flexShrink: 0 }}>{control}</div>}
    </div>
  );
}

function Divider() {
  return <div style={{ height: 1, background: "var(--rh-line)", margin: "2px 0" }} />;
}

// ---- Card section ----
function Card({ id, icon: Ic, title, desc, action, children }: {
  id?: string; icon: React.FC<{ size?: number; style?: React.CSSProperties }>;
  title: string; desc?: string; action?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <section id={id} style={{ background: "var(--rh-s1)", border: "1px solid var(--rh-line)", borderRadius: "var(--rh-r-lg)", boxShadow: "var(--rh-shadow-card)", scrollMarginTop: 20 }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 13, padding: "18px 22px", borderBottom: children ? "1px solid var(--rh-line)" : "none" }}>
        <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, display: "grid", placeItems: "center", background: "var(--rh-accent-soft)", color: "var(--rh-accent)" }}>
          <Ic size={18} />
        </div>
        <div style={{ flex: 1 }}>
          <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 600, color: "var(--rh-t1)", letterSpacing: "-0.01em" }}>{title}</h3>
          {desc && <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "var(--rh-t2)", lineHeight: 1.5 }}>{desc}</p>}
        </div>
        {action}
      </div>
      {children && <div style={{ padding: "6px 22px 18px" }}>{children}</div>}
    </section>
  );
}

// ---- Field wrapper ----
function Field({ label, hint, children }: { label?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      {label && <div style={{ fontSize: 12, fontWeight: 600, color: "var(--rh-t2)", marginBottom: 7 }}>{label}</div>}
      {children}
      {hint && <div style={{ fontSize: 11.5, color: "var(--rh-t3)", marginTop: 6, lineHeight: 1.5 }}>{hint}</div>}
    </div>
  );
}

// ---- Input ----
function Input({ value, onChange, type = "text", placeholder, mono, style: xStyle }: {
  value: string; onChange: (v: string) => void;
  type?: string; placeholder?: string; mono?: boolean; style?: React.CSSProperties;
}) {
  return (
    <input
      type={type} value={value} placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      style={{
        width: "100%", background: "var(--rh-s3)", border: "1px solid var(--rh-line)",
        borderRadius: "var(--rh-r-sm)", color: "var(--rh-t1)", fontSize: 13.5,
        padding: "10px 12px", outline: "none", boxSizing: "border-box",
        fontFamily: mono ? "var(--rh-font-mono)" : "var(--rh-font-ui)",
        transition: "border-color .14s, box-shadow .14s",
        ...xStyle,
      }}
      onFocus={(e) => { e.currentTarget.style.borderColor = "var(--rh-accent)"; e.currentTarget.style.boxShadow = "0 0 0 3px var(--rh-accent-soft)"; }}
      onBlur={(e) => { e.currentTarget.style.borderColor = "var(--rh-line)"; e.currentTarget.style.boxShadow = "none"; }}
    />
  );
}

// ---- Btn ----
function Btn({ variant = "ghost", icon: Ic, children, onClick, disabled, style: xStyle }: {
  variant?: "ghost"|"danger"|"primary"; icon?: React.FC<{ size?: number }>;
  children?: React.ReactNode; onClick?: () => void; disabled?: boolean; style?: React.CSSProperties;
}) {
  const bg: Record<string, string> = { ghost: "var(--rh-s3)", danger: "var(--rh-danger-soft)", primary: "var(--rh-accent)" };
  const bd: Record<string, string> = { ghost: "var(--rh-line)", danger: "rgba(251,93,93,0.35)", primary: "transparent" };
  const col: Record<string, string> = { ghost: "var(--rh-t1)", danger: "var(--rh-danger)", primary: "#fff" };
  return (
    <button onClick={onClick} disabled={disabled} style={{
      display: "inline-flex", alignItems: "center", gap: 8, height: 38, padding: "0 16px",
      borderRadius: "var(--rh-r-sm)", border: `1px solid ${bd[variant]}`,
      background: disabled ? "var(--rh-s3)" : bg[variant],
      color: disabled ? "var(--rh-t3)" : col[variant],
      fontSize: 13.5, fontWeight: 600, cursor: disabled ? "default" : "pointer",
      fontFamily: "var(--rh-font-ui)", whiteSpace: "nowrap",
      transition: "background .14s", ...xStyle,
    }}>
      {Ic && <Ic size={15} />}{children}
    </button>
  );
}

// ---- Chip ----
function Chip({ tone, children }: { tone?: "success"|"accent"; children: React.ReactNode }) {
  const bg = tone === "success" ? "var(--rh-success-soft)" : "var(--rh-accent-soft)";
  const col = tone === "success" ? "var(--rh-success)" : "var(--rh-accent-ink)";
  const bd = tone === "success" ? "rgba(52,210,123,0.3)" : "var(--rh-accent-line)";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, height: 24, padding: "0 10px", borderRadius: 99, fontSize: 12, fontWeight: 600, background: bg, color: col, border: `1px solid ${bd}` }}>
      {tone === "success" && <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--rh-success)" }} />}
      {children}
    </span>
  );
}

// ---- Notion guide ----
function NotionGuide() {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: 12, border: "1px solid var(--rh-line)", borderRadius: "var(--rh-r-md)", overflow: "hidden" }}>
      <button onClick={() => setOpen(!open)} style={{
        display: "flex", alignItems: "center", gap: 9, width: "100%",
        padding: "11px 13px", background: "var(--rh-s3)", color: "var(--rh-t1)",
        border: "none", fontSize: 13, fontWeight: 600, cursor: "pointer",
        fontFamily: "var(--rh-font-ui)",
      }}>
        <Book size={15} /> How to get a Notion API token
        <div style={{ flex: 1 }} />
        <ChevD size={16} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .2s", color: "var(--rh-t3)" }} />
      </button>
      {open && (
        <ol style={{ margin: 0, padding: "13px 13px", listStyle: "none", animation: "rh-rise .25s ease both" }}>
          {NOTION_STEPS.map((s, i) => (
            <li key={i} style={{ display: "flex", gap: 11, padding: "6px 0", fontSize: 12.5, color: "var(--rh-t2)", lineHeight: 1.55 }}>
              <span style={{
                flexShrink: 0, width: 20, height: 20, borderRadius: "50%", display: "grid", placeItems: "center",
                background: "var(--rh-accent-soft)", color: "var(--rh-accent-ink)", fontSize: 11, fontWeight: 700,
                fontFamily: "var(--rh-font-mono)",
              }}>{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// ======= Main OptionsApp =======

export function OptionsApp() {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [active, setActive] = useState<NavId>("github");
  const [notionTesting, setNotionTesting] = useState(false);
  const [notionResult, setNotionResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [clearing, setClearing] = useState(false);
  const [cleared, setCleared] = useState(false);

  useEffect(() => {
    chrome.runtime.sendMessage({ type: MSG.GET_SETTINGS }, (s: ExtensionSettings) => { if (s) setSettings(s); });
  }, []);

  const set = (patch: Partial<ExtensionSettings>) => setSettings((prev) => ({ ...prev, ...patch }));

  function handleSave() {
    chrome.runtime.sendMessage({ type: MSG.SAVE_SETTINGS, payload: settings }, () => {
      setSaved(true); setTimeout(() => setSaved(false), 2500);
    });
  }

  function handleClear() {
    if (!window.confirm("This will clear all local progress data. Your GitHub repo is not affected. Continue?")) return;
    setClearing(true);
    chrome.storage.local.remove(
      ["roadmap_progress","roadmaphub_streak","onboarding_dismissed","official_topic_counts","roadmaphub_sr_cards","roadmaphub_sr_leeches"],
      () => { setClearing(false); setCleared(true); setTimeout(() => setCleared(false), 3000); }
    );
  }

  function handleTestNotion() {
    setNotionTesting(true); setNotionResult(null);
    chrome.runtime.sendMessage(
      { type: "TEST_NOTION_CONNECTION", token: settings.notionToken, databaseId: settings.notionDatabaseId },
      (resp: { success: boolean; databaseName?: string; error?: string }) => {
        setNotionTesting(false);
        setNotionResult(resp?.success ? { ok: true, msg: `Connected to "${resp.databaseName}"` } : { ok: false, msg: resp?.error || "Connection failed." });
      }
    );
  }

  const vars = ["{action}", "{roadmap}", "{topic}", "{date}"];
  const msgPreview = settings.commitMessageFormat
    .replace("{action}", "learn").replace("{roadmap}", "backend")
    .replace("{topic}", "ACID Properties").replace("{date}", new Date().toISOString().split("T")[0]);

  return (
    <div className="rh-light" style={{ display: "flex", flexDirection: "column", height: "100%", background: "var(--rh-bg)", fontFamily: "var(--rh-font-ui)", WebkitFontSmoothing: "antialiased" }}>
      {/* top bar */}
      <header style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 26px", borderBottom: "1px solid var(--rh-line)", background: "var(--rh-s1)", flexShrink: 0 }}>
        <Logo size={28} />
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: "var(--rh-t1)", letterSpacing: "-0.01em" }}>RoadmapHub</div>
          <div style={{ fontSize: 11.5, color: "var(--rh-t3)" }}>Settings</div>
        </div>
        <div style={{ flex: 1 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {saved && <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--rh-success)", display: "flex", alignItems: "center", gap: 5, animation: "rh-rise .25s ease both" }}><Check size={14} /> Saved!</span>}
          <Btn variant="primary" icon={Check} onClick={handleSave}>Save settings</Btn>
        </div>
      </header>

      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* side nav */}
        <nav style={{ width: 220, flexShrink: 0, padding: "20px 14px", borderRight: "1px solid var(--rh-line)", overflowY: "auto", background: "var(--rh-s1)" }}>
          {NAV.map(({ id, label, Icon }) => (
            <button key={id} onClick={() => {
              setActive(id);
              document.getElementById(`opt-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }} style={{
              display: "flex", alignItems: "center", gap: 10, width: "100%",
              padding: "9px 11px", marginBottom: 2, borderRadius: "var(--rh-r-sm)",
              fontSize: 13, fontWeight: 600, textAlign: "left",
              background: active === id ? "var(--rh-accent-soft)" : "transparent",
              border: "none",
              color: active === id ? "var(--rh-accent)" : (id === "danger" ? "var(--rh-danger)" : "var(--rh-t2)"),
              cursor: "pointer", fontFamily: "var(--rh-font-ui)",
              transition: "background .14s, color .14s",
            }}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </nav>

        {/* content area */}
        <main
          onScroll={(e) => {
            const top = (e.currentTarget as HTMLElement).getBoundingClientRect().top;
            const nearest = NAV.map(({ id }) => {
              const el = document.getElementById(`opt-${id}`);
              return { id, dist: el ? Math.abs(el.getBoundingClientRect().top - top - 60) : 1e9 };
            }).sort((a, b) => a.dist - b.dist);
            setActive(nearest[0].id as NavId);
          }}
          style={{ flex: 1, overflowY: "auto", padding: "26px 30px", display: "flex", flexDirection: "column", gap: 18, maxWidth: 760, margin: "0 auto", width: "100%" }}>

          {/* GITHUB */}
          <div id="opt-github">
            <Card icon={GitHub} title="GitHub" desc="Where your learning log is committed."
              action={<Chip tone="success">Connected</Chip>}>
              <Row title="Repository name" desc="The GitHub repo every learning log is committed to."
                control={<Input value={settings.repoName} onChange={(v) => set({ repoName: v || DEFAULT_SETTINGS.repoName })} placeholder="dev-learning-log" style={{ width: 240 }} />} />
              <Divider />
              <div style={{ padding: "12px 0" }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--rh-t1)", marginBottom: 4 }}>Commit message format</div>
                <div style={{ fontSize: 12.5, color: "var(--rh-t2)", lineHeight: 1.5, marginBottom: 10 }}>Template for each auto-commit. Click a variable to insert it.</div>
                <Input value={settings.commitMessageFormat} onChange={(v) => set({ commitMessageFormat: v || DEFAULT_SETTINGS.commitMessageFormat })} mono />
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 9 }}>
                  {vars.map((v) => (
                    <button key={v} onClick={() => set({ commitMessageFormat: settings.commitMessageFormat + " " + v })}
                      style={{ display: "inline-flex", alignItems: "center", gap: 5, height: 22, padding: "0 9px", borderRadius: 99, fontSize: 11.5, fontWeight: 600, background: "var(--rh-s3)", color: "var(--rh-t2)", border: "1px solid var(--rh-line)", cursor: "pointer", fontFamily: "var(--rh-font-mono)" }}>
                      {v}
                    </button>
                  ))}
                </div>
                <div style={{ marginTop: 11, padding: "9px 12px", borderRadius: "var(--rh-r-sm)", background: "var(--rh-s3)", border: "1px solid var(--rh-line)" }}>
                  <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.13em", textTransform: "uppercase", color: "var(--rh-t3)", marginBottom: 5 }}>Preview</div>
                  <div style={{ fontFamily: "var(--rh-font-mono)", fontSize: 12.5, color: "var(--rh-t1)" }}>{msgPreview}</div>
                </div>
              </div>
              <Divider />
              <Row title="Force re-sync from GitHub" desc="Re-read the remote repo and reconcile any drift with local state."
                control={<Btn variant="ghost" icon={Sync} onClick={() => chrome.runtime.sendMessage({ type: MSG.SYNC_FROM_GITHUB })}>Re-sync</Btn>} />
            </Card>
          </div>

          {/* SPACED REPETITION */}
          <div id="opt-sr">
            <Card icon={Brain} title="Spaced Repetition" desc="Resurface completed topics on a forgetting curve to lock in recall.">
              <Row title="Enable spaced repetition" desc="Schedule review prompts for topics you've completed."
                control={<Toggle on={settings.spacedRepetitionEnabled} onChange={(v) => set({ spacedRepetitionEnabled: v })} />} />
              <Divider />
              <Row title="Daily review cap" desc="Maximum topics surfaced for review each day."
                control={
                  <div style={{ display: "flex", alignItems: "center", gap: 14, width: 240, opacity: settings.spacedRepetitionEnabled ? 1 : 0.45, pointerEvents: settings.spacedRepetitionEnabled ? "auto" : "none" }}>
                    <input type="range" min={1} max={20} value={settings.srsDailyReviewCap}
                      onChange={(e) => set({ srsDailyReviewCap: +e.target.value })}
                      style={{ flex: 1, accentColor: "var(--rh-accent)" }} />
                    <span style={{ fontFamily: "var(--rh-font-mono)", fontSize: 16, fontWeight: 600, color: "var(--rh-t1)", width: 26, textAlign: "right" }}>{settings.srsDailyReviewCap}</span>
                  </div>
                } />
              <Divider />
              <Row title="Weekend freeze" align="top"
                desc="Streaks won't break on Saturdays or Sundays — take the weekend off without losing your run. Missed weekdays still count."
                control={<Toggle on={settings.weekendFreezeEnabled} onChange={(v) => set({ weekendFreezeEnabled: v })} />} />
            </Card>
          </div>

          {/* NOTION */}
          <div id="opt-notion">
            <Card icon={Notion} title="Notion Integration" desc="Mirror every learning log into a Notion database."
              action={<Toggle on={settings.notionIntegrationEnabled} onChange={(v) => set({ notionIntegrationEnabled: v })} />}>
              <div style={{ opacity: settings.notionIntegrationEnabled ? 1 : 0.45, pointerEvents: settings.notionIntegrationEnabled ? "auto" : "none" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, padding: "12px 0" }}>
                  <Field label="Integration token" hint="Stored locally, never synced to our servers.">
                    <Input type="password" value={settings.notionToken} onChange={(v) => set({ notionToken: v })} placeholder="secret_..." mono />
                  </Field>
                  <Field label="Database ID">
                    <Input value={settings.notionDatabaseId} onChange={(v) => set({ notionDatabaseId: v })} placeholder="32-character ID" mono />
                  </Field>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                  <Btn variant="ghost" icon={notionTesting ? undefined : Plug}
                    onClick={handleTestNotion} disabled={notionTesting || !settings.notionToken || !settings.notionDatabaseId}>
                    {notionTesting ? "Testing…" : "Test connection"}
                  </Btn>
                  {notionResult && (
                    <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, fontWeight: 600, color: notionResult.ok ? "var(--rh-success)" : "var(--rh-danger)", animation: "rh-rise .25s ease both" }}>
                      {notionResult.ok ? <CheckCircle size={16} /> : null} {notionResult.msg}
                    </span>
                  )}
                </div>
                <NotionGuide />
              </div>
            </Card>
          </div>

          {/* OBSIDIAN */}
          <div id="opt-obsidian">
            <Card icon={Obsidian} title="Obsidian Export" desc="Keep an offline vault copy of your learning logs."
              action={<Toggle on={(settings as any).obsidianEnabled ?? false} onChange={(v) => set({ obsidianEnabled: v } as any)} />}>
              <p style={{ fontSize: 12.5, color: "var(--rh-t2)", lineHeight: 1.6, padding: "12px 0 4px" }}>
                Export either downloads a vault-compatible markdown bundle, or — if your browser supports the File System API — writes notes directly into a folder you choose, updating in place as you learn.
              </p>
              <div style={{ display: "flex", gap: 10 }}>
                <Btn variant="ghost" icon={Download}>Download bundle</Btn>
                <Btn variant="ghost" icon={Book}>Choose vault folder…</Btn>
              </div>
            </Card>
          </div>

          {/* PUBLIC PROFILE */}
          <div id="opt-profile">
            <Card icon={Globe} title="Public Profile" desc="Expose your learning progress as a shareable public page."
              action={<Toggle on={settings.publicProfileEnabled} onChange={(v) => set({ publicProfileEnabled: v })} />}>
              <div style={{ opacity: settings.publicProfileEnabled ? 1 : 0.45, pointerEvents: settings.publicProfileEnabled ? "auto" : "none" }}>
                <Row title="Profile username"
                  control={<Input value={settings.publicProfileUsername || ""} onChange={(v) => set({ publicProfileUsername: v } as any)} style={{ width: 200 }} />} />
                <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 13px", borderRadius: "var(--rh-r-sm)", background: "var(--rh-s3)", border: "1px solid var(--rh-line)" }}>
                  <span style={{ fontSize: 13, fontFamily: "var(--rh-font-mono)", color: "var(--rh-t1)" }}>
                    roadmaphub.dev/u/<strong style={{ color: "var(--rh-accent)" }}>{settings.publicProfileUsername || "username"}</strong>
                  </span>
                </div>
                <p style={{ fontSize: 11.5, color: "var(--rh-t3)", marginTop: 9, lineHeight: 1.5 }}>
                  This makes your roadmap progress, streak, and completed topics publicly readable at the URL above.
                </p>
              </div>
            </Card>
          </div>

          {/* CUSTOM ROADMAPS */}
          <div id="opt-roadmaps">
            <Card icon={Layers} title="Custom Roadmaps" desc="Track community-built roadmaps, not just the official ones."
              action={<Toggle on={settings.customRoadmapSupport} onChange={(v) => set({ customRoadmapSupport: v })} />}>
              <p style={{ fontSize: 12.5, color: "var(--rh-t2)", lineHeight: 1.6, padding: "12px 0 4px" }}>
                Enables tracking for community roadmaps under the{" "}
                <code style={{ background: "var(--rh-s3)", padding: "1px 6px", borderRadius: 4, color: "var(--rh-t1)", fontFamily: "var(--rh-font-mono)", fontSize: 12 }}>/r/</code>{" "}
                path on roadmap.sh. Completions on these roadmaps will commit and count toward your streak just like official ones.
              </p>
            </Card>
          </div>

          {/* DANGER ZONE */}
          <div id="opt-danger">
            <section style={{ background: "var(--rh-s1)", border: "1px solid color-mix(in srgb, var(--rh-danger) 30%, var(--rh-line))", borderRadius: "var(--rh-r-lg)", boxShadow: "var(--rh-shadow-card)", scrollMarginTop: 20 }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 13, padding: "18px 22px" }}>
                <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, display: "grid", placeItems: "center", background: "var(--rh-danger-soft)", color: "var(--rh-danger)" }}>
                  <Alert size={18} />
                </div>
                <div style={{ flex: 1 }}>
                  <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 600, color: "var(--rh-t1)" }}>Danger Zone</h3>
                  <p style={{ margin: "3px 0 10px", fontSize: 12.5, color: "var(--rh-t2)", lineHeight: 1.5 }}>
                    Signing out revokes the GitHub token and pauses all commits. Your existing repo history is untouched.
                  </p>
                  <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                    <Btn variant="danger" onClick={() => chrome.runtime.sendMessage({ type: MSG.LOGOUT_GITHUB })}>
                      Sign out of GitHub
                    </Btn>
                    <Btn variant="danger" onClick={handleClear} disabled={clearing}>
                      {cleared ? "✓ Cleared!" : clearing ? "Clearing…" : "Clear local data"}
                    </Btn>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div style={{ height: 40 }} />
        </main>
      </div>

      <style>{`
        @keyframes rh-rise { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:none} }
        @keyframes rh-pop-in { 0%{transform:scale(.86)} 60%{transform:scale(1.04)} 100%{transform:scale(1)} }
        @keyframes rh-spin { to{transform:rotate(360deg)} }
        body { background: var(--rh-bg); }
      `}</style>
    </div>
  );
}
