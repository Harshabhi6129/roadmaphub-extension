import React, { useState, useEffect, useRef, useCallback } from "react";
import type {
  TopicMetadata,
  TopicResource,
  PracticeFile,
  AuthStatus,
  ExtensionSettings,
} from "@/lib/types";
import { MSG } from "@/lib/constants";
import { DEFAULT_SETTINGS, formatCommitMessage } from "@/lib/settings";
import type { StreakData } from "@/lib/streakStore";
import { Logo, Check, CheckCircle, X, Layers, Sparkle, Git, GitHub, Brain, Trophy, External, LinkedIn, Twitter, Copy, ArrowR, ChevD, Plug, Ring, Flame } from "@/lib/icons";

interface FloatingPanelProps {
  topic: TopicMetadata;
  onClose: () => void;
}

interface QuizQuestion {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

interface QuizData {
  questions: QuizQuestion[];
}

// ======= Tiny design-token helpers (inline, since we're in Shadow DOM) =======

const T = {
  // colours
  s0: "#0d1117", s1: "#11161f", s2: "#161c26", s3: "#1d2530", sHover: "#232c39",
  line: "rgba(255,255,255,0.085)", line2: "rgba(255,255,255,0.15)", line3: "rgba(255,255,255,0.26)",
  t1: "#e9eef6", t2: "#98a4b4", t3: "#646f7e",
  accent: "#3b82f6", accentSoft: "rgba(59,130,246,0.15)", accentLine: "rgba(59,130,246,0.38)", accentInk: "#93c5fd",
  success: "#34d27b", successSoft: "rgba(52,210,123,0.14)",
  warn: "#f5b545", warnSoft: "rgba(245,181,69,0.14)",
  danger: "#fb5d5d", dangerSoft: "rgba(251,93,93,0.14)",
  flame1: "#ffc24b", flame2: "#ff7a2f",
  // radii
  rXs: "5px", rSm: "7px", rMd: "10px", rLg: "14px",
  // base text
  fontUi: "'Space Grotesk', system-ui, sans-serif",
  fontMono: "'JetBrains Mono', ui-monospace, monospace",
};

function css<K extends keyof React.CSSProperties>(obj: Pick<React.CSSProperties, K>): Pick<React.CSSProperties, K> {
  return obj;
}

// ======= Confetti =======

function Confetti({ run }: { run: boolean }) {
  if (!run) return null;
  const cols = [T.accent, T.success, T.flame1, T.flame2, "#a855f7"];
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", borderRadius: "inherit" }}>
      {Array.from({ length: 24 }).map((_, k) => {
        const left = Math.random() * 100;
        const delay = Math.random() * 0.5;
        const dur = 1 + Math.random() * 0.9;
        const w = 5 + Math.random() * 5;
        return (
          <span key={k} style={{
            position: "absolute", top: -12, left: `${left}%`,
            width: w, height: w * 1.4,
            background: cols[k % cols.length],
            borderRadius: 1.5,
            animation: `rh-confetti-fall ${dur}s ${delay}s ease-in forwards`,
          }} />
        );
      })}
    </div>
  );
}

// ======= Streak strip (shown in input state) =======

function StreakStrip({ streak }: { streak: StreakData }) {
  const days = streak.commitDates.slice(-7).map((d) => {
    const date = new Date(d);
    const today = new Date();
    const diff = Math.floor((today.getTime() - date.getTime()) / 86400000);
    return diff <= 6 ? 1 : 0;
  });
  // pad to 7
  while (days.length < 7) days.unshift(0);

  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 12,
      padding: "11px 13px", borderRadius: T.rMd,
      background: `linear-gradient(100deg, color-mix(in srgb, ${T.flame2} 16%, ${T.s3}), ${T.s3} 65%)`,
      border: `1px solid color-mix(in srgb, ${T.flame2} 28%, transparent)`,
    }}>
      <div style={{ position: "relative", display: "grid", placeItems: "center", width: 38, height: 38, flexShrink: 0 }}>
        <span style={{ position: "absolute", inset: -3, borderRadius: "50%", background: `radial-gradient(circle, color-mix(in srgb, ${T.flame2} 45%, transparent), transparent 70%)` }} />
        <Flame size={26} animated />
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
        <span style={{ fontFamily: T.fontMono, fontSize: 26, fontWeight: 600, lineHeight: 1, color: T.t1 }}>
          {streak.currentStreak}
        </span>
        <span style={{ fontSize: 12.5, color: T.t2, fontWeight: 500 }}>day streak</span>
      </div>
      <div style={{ width: 1, height: 26, background: T.line2, margin: "0 2px" }} />
      <div>
        <div style={{ fontFamily: T.fontMono, fontSize: 15, fontWeight: 600, color: T.t1, lineHeight: 1 }}>
          {(streak as any).totalLearningDays ?? streak.commitDates.length}
        </div>
        <div style={{ fontSize: 10.5, color: T.t3, marginTop: 2, letterSpacing: "0.02em" }}>total days</div>
      </div>
      <div style={{ flex: 1 }} />
      <div style={{ display: "flex", gap: 3, alignItems: "flex-end" }}>
        {days.map((d, k) => (
          <span key={k} style={{
            width: 5, height: 16, borderRadius: 2,
            background: d ? T.flame2 : T.line2, opacity: d ? 1 : 0.6,
          }} />
        ))}
      </div>
    </div>
  );
}

// ======= Progress bar =======

function ProgressBar({ value, max, success }: { value: number; max: number; success?: boolean }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div style={{ height: 7, borderRadius: 99, background: T.s3, overflow: "hidden" }}>
      <div style={{
        width: `${pct}%`, height: "100%", borderRadius: 99,
        background: success ? T.success : T.accent,
        transition: "width .6s cubic-bezier(.22,1,.36,1)",
      }} />
    </div>
  );
}

// ======= Share sheet (inline, shown as overlay inside the panel) =======

interface ShareProps {
  topic: TopicMetadata;
  commitUrl: string;
  milestone: number | null;
  onClose: () => void;
}

function getMilestone(pct: number): { hit: boolean; label: string } {
  if (pct >= 100) return { hit: true, label: "100% complete" };
  if (pct >= 75)  return { hit: true, label: "75% complete" };
  if (pct >= 50)  return { hit: true, label: "halfway through" };
  if (pct >= 25)  return { hit: true, label: "25% complete" };
  return { hit: false, label: "" };
}

function buildLinkedIn(topic: TopicMetadata, commitUrl: string, roadmapName: string, streakDays: number): string {
  const m = getMilestone(topic.progressPercent);
  if (m.hit) {
    return (
      `🎯 Just hit ${m.label} on the ${roadmapName} roadmap!\n\n` +
      `Latest topic: "${topic.topicName}"\n\n` +
      `I'm auto-committing every topic I complete to GitHub using RoadmapHub — ` +
      `a Chrome extension that turns your learning into a public portfolio.\n\n` +
      (commitUrl ? `📝 My notes: ${commitUrl}\n\n` : "") +
      `${streakDays > 1 ? `🔥 ${streakDays}-day streak\n\n` : ""}` +
      `#buildinpublic #developer #${topic.roadmapSlug.replace(/-/g, "")} #learning`
    );
  }
  return (
    `Just completed "${topic.topicName}" on the ${roadmapName} roadmap (${topic.progressPercent}% through)! 🚀\n\n` +
    `Automatically committed my notes to GitHub with RoadmapHub.\n\n` +
    (commitUrl ? `📝 Notes: ${commitUrl}\n\n` : "") +
    `#buildinpublic #developer #${topic.roadmapSlug.replace(/-/g, "")} #learning`
  );
}

function buildTwitter(topic: TopicMetadata, commitUrl: string, roadmapName: string, streakDays: number): string {
  const m = getMilestone(topic.progressPercent);
  const tag = `#${topic.roadmapSlug.replace(/-/g, "")}`;
  const base = m.hit
    ? `🎯 ${m.label} on the ${roadmapName} roadmap! Just finished "${topic.topicName}". `
    : `Completed "${topic.topicName}" on the ${roadmapName} roadmap (${topic.progressPercent}%). `;
  const suffix = `${commitUrl ? commitUrl + " " : ""}${streakDays > 1 ? `🔥 ${streakDays}d streak ` : ""}#buildinpublic ${tag}`;
  const post = base + suffix;
  return post.length <= 280 ? post : post.slice(0, 277) + "…";
}

function ShareOverlay({ topic, commitUrl, milestone: _milestone, onClose }: ShareProps) {
  const [tab, setTab] = useState<"linkedin" | "twitter">("linkedin");
  const [copied, setCopied] = useState(false);
  const roadmapName = topic.roadmapDomain || topic.roadmapSlug;

  const liText = buildLinkedIn(topic, commitUrl, roadmapName, 0);
  const twText = buildTwitter(topic, commitUrl, roadmapName, 0);

  const [text, setText] = useState(liText);

  function switchTab(t: "linkedin" | "twitter") {
    setTab(t);
    setText(t === "linkedin" ? liText : twText);
    setCopied(false);
  }

  function copy() {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const TW_MAX = 280;
  const remaining = TW_MAX - text.length;
  const danger = remaining < 0;
  const warn = remaining <= 20 && remaining >= 0;

  return (
    <div style={{
      position: "absolute", inset: 0, zIndex: 10,
      display: "grid", placeItems: "center",
      background: "rgba(4,6,10,0.7)", backdropFilter: "blur(4px)",
      borderRadius: T.rLg,
      animation: "rh-fade-in .18s ease both",
    }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{
        width: 360, background: T.s1, borderRadius: T.rLg,
        border: `1px solid ${T.line}`,
        boxShadow: "0 18px 50px -12px rgba(0,0,0,.8)",
        animation: "rh-panel-in .28s cubic-bezier(.22,1,.36,1) both",
        overflow: "hidden",
      }}>
        {/* header */}
        <div style={{ display: "flex", alignItems: "center", gap: 11, padding: "14px 16px", borderBottom: `1px solid ${T.line}` }}>
          <External size={18} style={{ color: T.accent }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14.5, fontWeight: 600, color: T.t1 }}>Share your progress</div>
            <div style={{ fontSize: 11.5, color: T.t3, marginTop: 1 }}>{topic.topicName} · {roadmapName}</div>
          </div>
          <button onClick={onClose} style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: T.rSm, background: "none", border: "none", color: T.t2, cursor: "pointer" }}>
            <X size={17} />
          </button>
        </div>

        <div style={{ padding: 16 }}>
          {/* tabs */}
          <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
            {([["linkedin", "LinkedIn", LinkedIn], ["twitter", "Twitter / X", Twitter]] as const).map(([id, label, Ic]) => (
              <button key={id} onClick={() => switchTab(id)} style={{
                flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                height: 36, borderRadius: T.rSm, fontSize: 13, fontWeight: 600,
                background: tab === id ? T.s3 : "transparent",
                border: `1px solid ${tab === id ? T.line2 : "transparent"}`,
                color: tab === id ? T.t1 : T.t2,
                cursor: "pointer", transition: "all .14s",
              }}>
                <Ic size={15} /> {label}
              </button>
            ))}
          </div>

          {/* preview */}
          <div style={{ padding: 12, background: T.s2, border: `1px solid ${T.line}`, borderRadius: T.rMd, marginBottom: 10 }}>
            <div style={{ fontSize: 12.5, color: T.t1, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{text}</div>
          </div>

          {/* editable */}
          <div style={{ position: "relative" }}>
            <textarea
              value={text}
              onChange={(e) => { setText(e.target.value); setCopied(false); }}
              rows={tab === "twitter" ? 4 : 6}
              style={{
                width: "100%", background: T.s3, border: `1px solid ${T.line}`,
                borderRadius: T.rSm, color: T.t1, fontSize: 13,
                padding: tab === "twitter" ? "10px 10px 30px" : "10px 10px",
                resize: "none", outline: "none", fontFamily: T.fontUi,
                boxSizing: "border-box",
              }}
            />
            {tab === "twitter" && (
              <div style={{ position: "absolute", right: 10, bottom: 9, display: "flex", alignItems: "center", gap: 8 }}>
                <Ring value={Math.min(text.length, TW_MAX)} max={TW_MAX} size={20} stroke={2.5}
                  color={danger ? T.danger : warn ? T.warn : T.accent} track={T.line2} />
                <span style={{
                  fontFamily: T.fontMono, fontSize: 12, fontWeight: 600,
                  color: danger ? T.danger : warn ? T.warn : T.t3,
                }}>{remaining}</span>
              </div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
            <span style={{ fontSize: 11.5, color: T.t3, flex: 1 }}>Edit before you post</span>
            <button onClick={copy} style={{
              display: "flex", alignItems: "center", gap: 6,
              height: 32, padding: "0 12px", borderRadius: T.rSm,
              background: copied ? T.successSoft : T.s3,
              border: `1px solid ${copied ? "rgba(52,210,123,0.4)" : T.line}`,
              color: copied ? T.success : T.t1,
              fontSize: 12.5, fontWeight: 600, cursor: "pointer",
            }}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? "Copied" : "Copy text"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ======= Quiz panel =======

function QuizPanel({ topic, onDone }: { topic: TopicMetadata; onDone: (score: number, total: number) => void }) {
  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentQ, setCurrentQ] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    chrome.runtime.sendMessage(
      { type: MSG.GENERATE_QUIZ, payload: { topicName: topic.topicName, roadmapDomain: topic.roadmapDomain } },
      (resp: { success: boolean; quiz?: QuizData; error?: string }) => {
        setLoading(false);
        if (resp?.success && resp.quiz) setQuiz(resp.quiz);
        else setError(resp?.error || "Could not generate quiz. Try again later.");
      }
    );
  }, []);

  if (loading) return (
    <div style={{ padding: "28px 16px", textAlign: "center" }}>
      <span style={{
        display: "inline-block", width: 24, height: 24, borderRadius: "50%",
        border: `2px solid ${T.accent}`, borderTopColor: "transparent",
        animation: "rh-spin .8s linear infinite",
      }} />
      <div style={{ fontSize: 13, color: T.t2, marginTop: 12 }}>Generating quiz…</div>
    </div>
  );

  if (error) return (
    <div style={{ padding: 16, background: T.dangerSoft, margin: 16, borderRadius: T.rMd, fontSize: 13, color: T.danger }}>
      {error}
    </div>
  );

  if (!quiz) return null;

  const q = quiz.questions[currentQ];
  const total = quiz.questions.length;
  const last = currentQ === total - 1;

  if (finished) {
    const pct = Math.round((score / total) * 100);
    const low = pct < 60;
    return (
      <div style={{ padding: 16, animation: "rh-rise .35s ease both" }}>
        <div style={{ display: "grid", placeItems: "center", padding: "10px 0 16px" }}>
          <Ring value={score} max={total} size={100} stroke={9}
            color={low ? T.warn : T.success}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontFamily: T.fontMono, fontSize: 28, fontWeight: 600, lineHeight: 1, color: T.t1 }}>
                {pct}<span style={{ fontSize: 14, color: T.t2 }}>%</span>
              </div>
              <div style={{ fontSize: 11, color: T.t3, marginTop: 3 }}>{score}/{total}</div>
            </div>
          </Ring>
        </div>
        <div style={{ textAlign: "center", fontSize: 17, fontWeight: 600, color: T.t1, letterSpacing: "-0.02em", marginBottom: 4 }}>
          {low ? "Worth another pass" : pct === 100 ? "Flawless." : "Solid recall"}
        </div>
        {low ? (
          <div style={{ marginTop: 12, padding: 13, borderRadius: T.rMd, background: T.warnSoft, border: `1px solid rgba(245,181,69,0.3)`, display: "flex", gap: 11 }}>
            <Brain size={18} style={{ color: T.warn, flexShrink: 0, marginTop: 1 }} />
            <div style={{ fontSize: 12.5, color: T.t1, lineHeight: 1.55 }}>
              No worries — <strong>{topic.topicName}</strong> has been added to your spaced-repetition queue. We'll resurface it in <strong>2 days</strong>, then again in a week.
            </div>
          </div>
        ) : (
          <p style={{ fontSize: 12.5, color: T.t2, textAlign: "center", lineHeight: 1.55, margin: "10px auto 0", maxWidth: 280 }}>
            Nicely done. This confidence score is logged alongside your commit.
          </p>
        )}
        <button onClick={() => onDone(score, total)} style={{
          display: "block", width: "100%", marginTop: 16,
          padding: "10px", borderRadius: T.rSm, border: `1px solid ${T.line}`,
          background: T.s3, color: T.t1, fontSize: 13.5, fontWeight: 600,
          cursor: "pointer", fontFamily: T.fontUi,
        }}>Close</button>
      </div>
    );
  }

  function pick(idx: number) {
    if (picked !== null) return;
    setPicked(idx);
    if (idx === q.correctIndex) setScore((s) => s + 1);
  }

  function next() {
    if (last) { setFinished(true); return; }
    setCurrentQ(currentQ + 1);
    setPicked(null);
  }

  return (
    <div style={{ padding: 16 }}>
      {/* progress dots */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 4, flex: 1 }}>
          {quiz.questions.map((_, k) => (
            <span key={k} style={{
              height: 4, flex: 1, borderRadius: 99,
              background: k <= currentQ ? T.accent : T.s3,
              transition: "background .2s",
            }} />
          ))}
        </div>
        <span style={{ fontFamily: T.fontMono, fontSize: 11.5, color: T.t3, flexShrink: 0 }}>
          {currentQ + 1}/{total}
        </span>
      </div>

      <div key={currentQ} style={{ animation: "rh-rise .3s ease both" }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: T.t1, lineHeight: 1.45, letterSpacing: "-0.01em", minHeight: 60 }}>
          {q.question}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
          {q.options.map((opt, idx) => {
            const isAns = idx === q.correctIndex;
            const isPicked = idx === picked;
            let bg = T.s3, bd = T.line, fg = T.t1;
            if (picked !== null) {
              if (isAns) { bg = T.successSoft; bd = "rgba(52,210,123,0.45)"; }
              else if (isPicked) { bg = T.dangerSoft; bd = "rgba(251,93,93,0.45)"; }
              else fg = T.t2;
            }
            return (
              <button key={idx} onClick={() => pick(idx)} disabled={picked !== null}
                style={{
                  display: "flex", alignItems: "center", gap: 11, textAlign: "left",
                  padding: "11px 12px", borderRadius: T.rSm,
                  background: bg, border: `1px solid ${bd}`, color: fg,
                  fontSize: 13.5, fontWeight: 500,
                  cursor: picked === null ? "pointer" : "default",
                  transition: "background .15s, border-color .15s, color .15s",
                  fontFamily: T.fontUi,
                }}>
                <span style={{
                  width: 20, height: 20, flexShrink: 0, display: "grid", placeItems: "center",
                  borderRadius: 5, fontFamily: T.fontMono, fontSize: 11, fontWeight: 600,
                  background: "rgba(255,255,255,0.06)", color: T.t2,
                }}>
                  {String.fromCharCode(65 + idx)}
                </span>
                <span style={{ flex: 1 }}>{opt}</span>
                {picked !== null && isAns && <Check size={16} style={{ color: T.success, flexShrink: 0 }} />}
                {picked !== null && isPicked && !isAns && <X size={15} style={{ color: T.danger, flexShrink: 0 }} />}
              </button>
            );
          })}
        </div>

        {picked !== null && (
          <div style={{ marginTop: 12, padding: 12, borderRadius: T.rMd, background: T.s3, border: `1px solid ${T.line}`, animation: "rh-rise .25s ease both" }}>
            <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.13em", textTransform: "uppercase", marginBottom: 5, color: picked === q.correctIndex ? T.success : T.accent }}>
              {picked === q.correctIndex ? "Correct" : "Explanation"}
            </div>
            <div style={{ fontSize: 12.5, color: T.t2, lineHeight: 1.55 }}>{q.explanation}</div>
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <button onClick={() => onDone(score, total)} style={{
          height: 38, padding: "0 16px", borderRadius: T.rSm, border: "none",
          background: "transparent", color: T.t2, fontSize: 13.5, fontWeight: 600,
          cursor: "pointer", fontFamily: T.fontUi,
        }}>Skip quiz</button>
        <div style={{ flex: 1 }} />
        <button onClick={next} disabled={picked === null} style={{
          display: "flex", alignItems: "center", gap: 8,
          height: 38, padding: "0 16px", borderRadius: T.rSm,
          background: picked !== null ? T.accent : T.s3,
          border: "none", color: "#fff",
          fontSize: 13.5, fontWeight: 600,
          cursor: picked !== null ? "pointer" : "default",
          opacity: picked === null ? 0.45 : 1,
          fontFamily: T.fontUi,
          boxShadow: picked !== null ? `0 6px 18px -8px ${T.accent}` : "none",
        }}>
          {last ? "See score" : "Next"}
          {last ? <Trophy size={15} /> : <ArrowR size={15} />}
        </button>
      </div>
    </div>
  );
}

// ======= Resource badge (for the advanced section) =======

const BADGE_COLORS: Record<string, { bg: string; color: string }> = {
  article: { bg: "rgba(30,58,95,0.8)", color: "#93c5fd" },
  video:   { bg: "rgba(76,29,46,0.8)", color: "#f9a8d4" },
  course:  { bg: "rgba(30,59,46,0.8)", color: "#86efac" },
  official:{ bg: "rgba(59,46,30,0.8)", color: "#fcd34d" },
  book:    { bg: "rgba(46,30,59,0.8)", color: "#c4b5fd" },
  custom:  { bg: T.s3,                  color: T.t2      },
};

function isValidUrl(raw: string): boolean {
  try { const u = new URL(raw); return u.protocol === "http:" || u.protocol === "https:"; }
  catch { return false; }
}

// ======= Main FloatingPanel =======

type View = "input" | "success" | "quiz" | "share" | "success-share";

export function FloatingPanel({ topic, onClose }: FloatingPanelProps) {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const settingsRef = useRef<ExtensionSettings>(DEFAULT_SETTINGS);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({ isLoggedIn: false });
  const [streak, setStreak] = useState<StreakData | null>(null);
  const [isAlreadyCommitted, setIsAlreadyCommitted] = useState(false);
  const [notes, setNotes] = useState("");
  const [enhanced, setEnhanced] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  // Advanced fields
  const [description, setDescription] = useState(topic.description);
  const [resources, setResources] = useState<TopicResource[]>([...topic.resources]);
  const [newResourceUrl, setNewResourceUrl] = useState("");
  const [urlError, setUrlError] = useState("");
  const [code, setCode] = useState("");
  const [tags, setTags] = useState("");
  const [practiceFiles, setPracticeFiles] = useState<PracticeFile[]>([]);
  const [commitMessage, setCommitMessage] = useState(`learn(${topic.roadmapSlug}): ${topic.topicName}`);
  const [showAdvanced, setShowAdvanced] = useState(false);
  // Commit state
  const [view, setView] = useState<View>("input");
  const [committing, setCommitting] = useState(false);
  const [commitUrl, setCommitUrl] = useState("");
  const [isQueued, setIsQueued] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let cancelled = false;

    chrome.runtime.sendMessage({ type: MSG.GET_SETTINGS }, (s: ExtensionSettings) => {
      if (cancelled || !s) return;
      settingsRef.current = s;
      setSettings(s);
      const action = isAlreadyCommitted ? "update" : "learn";
      setCommitMessage(formatCommitMessage(s.commitMessageFormat, action, topic.roadmapSlug, topic.topicName));
    });

    chrome.runtime.sendMessage({ type: MSG.GET_AUTH_STATUS }, (resp: AuthStatus) => {
      if (cancelled) return;
      if (chrome.runtime.lastError) { setErrorMsg("Extension context lost. Refresh the page."); return; }
      setAuthStatus(resp);
    });

    chrome.runtime.sendMessage(
      { type: MSG.CHECK_TOPIC_EXISTS, payload: { slug: topic.roadmapSlug, topicSlug: topic.topicSlug } },
      (resp: { exists: boolean }) => {
        if (cancelled || !resp) return;
        if (resp.exists) {
          setIsAlreadyCommitted(true);
          setCommitMessage(formatCommitMessage(settingsRef.current.commitMessageFormat, "update", topic.roadmapSlug, topic.topicName));
        }
      }
    );

    chrome.runtime.sendMessage({ type: MSG.GET_STREAK }, (data: StreakData) => {
      if (!cancelled && data) setStreak(data);
    });

    return () => { cancelled = true; };
  }, [topic.roadmapSlug, topic.topicSlug]);

  const handleAIEnhance = useCallback(() => {
    if (!settings.aiEnabled) return;
    setEnhancing(true);
    chrome.runtime.sendMessage(
      { type: MSG.AI_ENHANCE, payload: { topicName: topic.topicName, roadmapDomain: topic.roadmapDomain, description, notes } },
      (resp: { success: boolean; data?: { summary: string; keyConcepts: string[]; tags: string[] }; error?: string }) => {
        if (chrome.runtime.lastError) { setErrorMsg("Extension context lost. Refresh the page."); setEnhancing(false); return; }
        if (resp?.success && resp.data) {
          const concepts = "### Key Concepts\n" + resp.data.keyConcepts.map((c) => `- ${c}`).join("\n");
          setNotes((prev) => prev + (prev ? "\n\n" : "") + concepts);
          setDescription(resp.data.summary);
          if (resp.data.tags?.length) {
            const existing = tags.split(",").map((t) => t.trim()).filter(Boolean);
            setTags(Array.from(new Set([...existing, ...resp.data.tags])).join(", "));
          }
          setEnhanced(true);
        } else {
          setErrorMsg(resp?.error || "AI enhancement failed.");
        }
        setEnhancing(false);
      }
    );
  }, [topic, description, notes, tags, settings.aiEnabled]);

  const addResource = useCallback(() => {
    const url = newResourceUrl.trim();
    if (!url) return;
    if (!isValidUrl(url)) { setUrlError("Please enter a valid http/https URL."); return; }
    setUrlError("");
    let type = "custom";
    if (url.includes("youtube.com") || url.includes("youtu.be")) type = "video";
    else if (url.includes("udemy.com") || url.includes("coursera.org")) type = "course";
    else if (url.includes("docs.") || url.includes("documentation")) type = "official";
    const title = url.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/").slice(0, 2).join("/");
    setResources((prev) => [...prev, { type, title, url }]);
    setNewResourceUrl("");
  }, [newResourceUrl]);

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach((file) => {
      if (file.size > 10 * 1024 * 1024) { setErrorMsg(`"${file.name}" is too large (max 10 MB).`); return; }
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = (reader.result as string).split(",")[1];
        setPracticeFiles((prev) => [...prev, { name: file.name, content: base64 }]);
      };
      reader.readAsDataURL(file);
    });
  }, []);

  const handleCommit = useCallback(() => {
    setCommitting(true);
    setErrorMsg("");
    const tagsArray = tags.split(",").map((t) => t.trim()).filter(Boolean);
    chrome.runtime.sendMessage(
      {
        type: MSG.COMMIT_LEARNING,
        payload: { topic: { ...topic, resources, description }, notes, code, tags: tagsArray, commitMessage, practiceFiles },
      },
      (resp: { success: boolean; url?: string; queued?: boolean; error?: string }) => {
        if (chrome.runtime.lastError) { setErrorMsg("Extension connection lost. Please refresh."); setCommitting(false); return; }
        if (resp?.success) {
          setCommitUrl(resp.url || "");
          setIsQueued(!!resp.queued);
          setView("success");
        } else {
          setErrorMsg(resp?.error || "Commit failed. Please try again.");
        }
        setCommitting(false);
      }
    );
  }, [topic, resources, description, notes, code, tags, commitMessage, practiceFiles]);

  // ---- shared styles ----
  const panel: React.CSSProperties = {
    width: 392, background: T.s1, borderRadius: T.rLg,
    boxShadow: "0 1px 0 rgba(255,255,255,.04) inset, 0 18px 50px -12px rgba(0,0,0,.7), 0 0 0 1px rgba(0,0,0,.4)",
    overflow: "hidden", position: "relative",
    fontFamily: T.fontUi, color: T.t1,
    animation: "rh-panel-in .4s cubic-bezier(.22,1,.36,1) both",
    WebkitFontSmoothing: "antialiased",
  };

  const header = (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: `1px solid ${T.line}` }}>
      <Logo size={22} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 11, color: T.t3, fontWeight: 600, letterSpacing: "0.02em" }}>
          {view === "quiz" ? "Knowledge check" : "RoadmapHub"}
        </div>
      </div>
      {view !== "quiz" && (
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 5, height: 22, padding: "0 9px",
          borderRadius: 99, fontSize: 11.5, fontWeight: 600,
          background: T.accentSoft, color: T.accentInk, border: `1px solid ${T.accentLine}`,
        }}>
          <Layers size={12} /> {topic.roadmapDomain || topic.roadmapSlug}
        </div>
      )}
      <button onClick={onClose} style={{
        display: "grid", placeItems: "center", width: 32, height: 32,
        borderRadius: T.rSm, background: "none", border: "none",
        color: T.t2, cursor: "pointer", transition: "background .14s",
      }}>
        <X size={17} />
      </button>
    </div>
  );

  // ---- not logged in ----
  if (!authStatus.isLoggedIn) {
    return (
      <div style={panel}>
        {header}
        <div style={{ padding: 24, textAlign: "center" }}>
          <GitHub size={32} style={{ color: T.t3, margin: "0 auto 12px" }} />
          <p style={{ fontSize: 13, color: T.t2, lineHeight: 1.55 }}>
            Connect your GitHub via the RoadmapHub popup first.
          </p>
        </div>
      </div>
    );
  }

  // ---- QUIZ view ----
  if (view === "quiz") {
    return (
      <div style={panel}>
        {header}
        <QuizPanel
          topic={topic}
          onDone={(score, total) => {
            if (score / total < 0.6) {
              chrome.runtime.sendMessage({ type: "TIGHTEN_SR", payload: { cardId: `${topic.roadmapSlug}:${topic.topicSlug}` } });
            }
            onClose();
          }}
        />
      </div>
    );
  }

  // ---- SUCCESS view (includes share overlay sub-state) ----
  if (view === "success" || view === "success-share") {
    const done = topic.completedTopics + 1;
    const totalTopics = topic.totalTopics || 200;
    const pct = Math.round((done / totalTopics) * 100);
    const milestone = getMilestone(topic.progressPercent);

    return (
      <div style={panel}>
        {header}
        <div style={{ position: "relative" }}>
          <Confetti run={milestone.hit} />
          <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, animation: "rh-rise .35s ease both" }}>
            {/* success indicator */}
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{
                width: 42, height: 42, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center",
                background: T.successSoft, border: "1px solid rgba(52,210,123,0.35)",
                animation: "rh-pop-in .4s cubic-bezier(.3,1.4,.5,1) both",
              }}>
                <Check size={22} style={{ color: T.success }} />
              </div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 600, color: T.t1, letterSpacing: "-0.01em" }}>
                  {isQueued ? "Queued for commit" : "Committed to GitHub"}
                </div>
                <div style={{ fontFamily: T.fontMono, fontSize: 11.5, color: T.t3, marginTop: 2, display: "flex", alignItems: "center", gap: 5 }}>
                  <Git size={12} />
                  {commitUrl ? (
                    <a href={commitUrl} target="_blank" rel="noreferrer noopener" style={{ color: T.accentInk, textDecoration: "none" }}>
                      View on GitHub →
                    </a>
                  ) : "just now"}
                </div>
              </div>
            </div>

            {/* milestone banner */}
            {milestone.hit && (
              <div style={{
                display: "flex", alignItems: "center", gap: 11, padding: "11px 13px", borderRadius: T.rMd,
                background: `linear-gradient(100deg, rgba(255,122,47,0.18), ${T.s2} 70%)`,
                border: "1px solid rgba(255,122,47,0.35)",
              }}>
                <Trophy size={22} style={{ color: T.flame1, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: T.t1 }}>
                    {topic.progressPercent}% milestone reached! 🎉
                  </div>
                  <div style={{ fontSize: 12, color: T.t2, marginTop: 1 }}>
                    You're {milestone.label} of {topic.roadmapDomain}. Worth sharing.
                  </div>
                </div>
              </div>
            )}

            {/* progress card */}
            <div style={{ padding: 13, background: T.s2, border: `1px solid ${T.line}`, borderRadius: T.rMd }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 9 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: T.t2, fontWeight: 600 }}>
                  <Layers size={14} /> {topic.roadmapDomain} roadmap
                </span>
                <span style={{ fontSize: 12.5, color: T.t2 }}>
                  <strong style={{ fontFamily: T.fontMono, color: T.t1, fontSize: 14 }}>{done}</strong> of {totalTopics} done
                </span>
              </div>
              <ProgressBar value={done} max={totalTopics} success={milestone.hit} />
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 7 }}>
                <span style={{ fontFamily: T.fontMono, fontSize: 11, color: T.t3 }}>{pct}% complete</span>
                <span style={{ fontFamily: T.fontMono, fontSize: 11, color: T.t3 }}>{Math.max(0, totalTopics - done)} to go</span>
              </div>
            </div>

            {/* actions */}
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => setView("success-share")} style={{
                flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                height: 40, borderRadius: T.rSm, border: `1px solid ${T.line}`,
                background: T.s3, color: T.t1, fontSize: 13.5, fontWeight: 600,
                cursor: "pointer", fontFamily: T.fontUi,
              }}>
                <External size={15} /> Share milestone
              </button>
              {settings.aiEnabled && !isQueued && (
                <button onClick={() => setView("quiz")} style={{
                  flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  height: 40, borderRadius: T.rSm, border: "none",
                  background: T.accent, color: "#fff", fontSize: 13.5, fontWeight: 600,
                  cursor: "pointer", fontFamily: T.fontUi,
                  boxShadow: `0 6px 18px -8px ${T.accent}`,
                }}>
                  <Brain size={15} /> Take quiz
                </button>
              )}
            </div>
            <button onClick={onClose} style={{
              alignSelf: "center", background: "transparent", border: "none",
              color: T.t3, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: T.fontUi,
            }}>Done for now</button>
          </div>
        </div>

        {/* share overlay rendered on top */}
        {view === "success-share" && (
          <div style={{ position: "absolute", inset: 0 }}>
            <ShareOverlay
              topic={topic} commitUrl={commitUrl}
              milestone={milestone.hit ? topic.progressPercent : null}
              onClose={() => setView("success")}
            />
          </div>
        )}
      </div>
    );
  }

  // ---- INPUT view ----
  return (
    <div style={panel}>
      {header}

      <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, maxHeight: "calc(90vh - 60px)", overflowY: "auto" }}>
        {/* error */}
        {errorMsg && (
          <div style={{ padding: "10px 12px", borderRadius: T.rSm, background: T.dangerSoft, border: `1px solid rgba(251,93,93,0.35)`, fontSize: 13, color: T.danger }}>
            {errorMsg}
          </div>
        )}

        {/* already committed */}
        {isAlreadyCommitted && (
          <div style={{ display: "flex", gap: 10, padding: "10px 13px", borderRadius: T.rSm, background: T.accentSoft, border: `1px solid ${T.accentLine}` }}>
            <CheckCircle size={16} style={{ color: T.accentInk, flexShrink: 0, marginTop: 1 }} />
            <div style={{ fontSize: 12.5, color: T.t1 }}>
              <strong>Already committed.</strong> Committing again will update the existing file.
            </div>
          </div>
        )}

        {/* topic heading */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.13em", textTransform: "uppercase", color: T.success, marginBottom: 6, display: "flex", alignItems: "center", gap: 5 }}>
            <CheckCircle size={13} /> Marking complete
          </div>
          <div style={{ fontSize: 20, fontWeight: 600, color: T.t1, letterSpacing: "-0.02em", lineHeight: 1.2 }}>
            {topic.topicName}
          </div>
        </div>

        {/* streak strip */}
        {streak && streak.currentStreak > 0 && <StreakStrip streak={streak} />}

        {/* learning notes */}
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 7 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: T.t2 }}>Learning notes</span>
            {settings.aiEnabled && (
              <button onClick={handleAIEnhance} disabled={enhancing}
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  height: 28, padding: "0 10px", borderRadius: T.rXs,
                  background: enhanced ? T.successSoft : T.accentSoft,
                  border: `1px solid ${enhanced ? "rgba(52,210,123,0.35)" : T.accentLine}`,
                  color: enhanced ? T.success : T.accentInk,
                  fontSize: 12.5, fontWeight: 600, cursor: enhancing ? "default" : "pointer",
                  opacity: enhancing ? 0.7 : 1, fontFamily: T.fontUi,
                }}>
                {enhancing
                  ? <><span style={{ width: 12, height: 12, border: `2px solid currentColor`, borderTopColor: "transparent", borderRadius: "50%", display: "inline-block", animation: "rh-spin .8s linear infinite" }} /> Enhancing…</>
                  : enhanced
                  ? <><Check size={12} /> Enhanced</>
                  : <><Sparkle size={12} /> AI Enhance</>}
              </button>
            )}
          </div>
          <textarea
            value={notes}
            onChange={(e) => { setNotes(e.target.value); setEnhanced(false); }}
            rows={enhanced ? 8 : 4}
            placeholder="Jot what you learned — bullet points are fine. AI Enhance will structure it."
            style={{
              width: "100%", background: T.s3, border: `1px solid ${T.line}`,
              borderRadius: T.rSm, color: T.t1, fontSize: 13.5,
              padding: "10px 12px", resize: "none", outline: "none",
              fontFamily: T.fontMono, lineHeight: 1.55, boxSizing: "border-box",
              transition: "border-color .14s",
            }}
            onFocus={(e) => { e.currentTarget.style.borderColor = T.accent; e.currentTarget.style.boxShadow = `0 0 0 3px ${T.accentSoft}`; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = T.line; e.currentTarget.style.boxShadow = "none"; }}
          />
          <div style={{ fontSize: 11.5, color: T.t3, marginTop: 6, display: "flex", alignItems: "center", gap: 6 }}>
            <Git size={12} /> Commits to <span style={{ fontFamily: T.fontMono, color: T.t2 }}>learning-log</span>
          </div>
        </div>

        {/* advanced toggle */}
        <button onClick={() => setShowAdvanced((v) => !v)} style={{
          display: "flex", alignItems: "center", gap: 8, width: "100%",
          padding: "9px 12px", borderRadius: T.rSm,
          background: T.s3, border: `1px solid ${T.line}`,
          color: T.t2, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: T.fontUi,
        }}>
          Advanced options
          <div style={{ flex: 1 }} />
          <ChevD size={15} style={{ transform: showAdvanced ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
        </button>

        {/* advanced fields */}
        {showAdvanced && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, animation: "rh-rise .25s ease both" }}>
            {/* description */}
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: T.t2, marginBottom: 7 }}>Description</label>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3}
                style={{ width: "100%", background: T.s3, border: `1px solid ${T.line}`, borderRadius: T.rSm, color: T.t1, fontSize: 13, padding: "10px 12px", resize: "vertical", outline: "none", fontFamily: T.fontUi, boxSizing: "border-box" }} />
            </div>

            {/* resources */}
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: T.t2, marginBottom: 7 }}>Resources ({resources.length})</label>
              {resources.map((r, i) => (
                <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 6, marginBottom: 6 }}>
                  <span style={{ fontSize: 9, fontWeight: 600, textTransform: "uppercase", borderRadius: 4, padding: "2px 5px", marginTop: 2, flexShrink: 0, background: BADGE_COLORS[r.type]?.bg || T.s3, color: BADGE_COLORS[r.type]?.color || T.t2 }}>{r.type}</span>
                  <a href={r.url} target="_blank" rel="noreferrer noopener" style={{ fontSize: 12, color: T.accentInk, textDecoration: "none", wordBreak: "break-all", lineHeight: 1.5, flex: 1 }}>{r.title}</a>
                  <button onClick={() => setResources((prev) => prev.filter((_, idx) => idx !== i))} style={{ background: "none", border: "none", color: T.t3, cursor: "pointer", padding: "0 2px", flexShrink: 0 }}>
                    <X size={14} />
                  </button>
                </div>
              ))}
              <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                <input value={newResourceUrl} onChange={(e) => { setNewResourceUrl(e.target.value); setUrlError(""); }}
                  placeholder="Paste a URL…" onKeyDown={(e) => { if (e.key === "Enter") addResource(); }}
                  style={{ flex: 1, background: T.s3, border: `1px solid ${T.line}`, borderRadius: T.rXs, color: T.t1, fontSize: 12, padding: "6px 10px", outline: "none", fontFamily: T.fontUi }} />
                <button onClick={addResource} style={{ background: T.success, color: "#fff", border: "none", borderRadius: T.rXs, fontSize: 12, fontWeight: 600, padding: "6px 12px", cursor: "pointer", flexShrink: 0, fontFamily: T.fontUi }}>+ Add</button>
              </div>
              {urlError && <div style={{ marginTop: 6, fontSize: 11.5, color: T.warn }}>{urlError}</div>}
            </div>

            {/* code */}
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: T.t2, marginBottom: 7 }}>Code snippet</label>
              <textarea value={code} onChange={(e) => setCode(e.target.value)} rows={4} placeholder="// Paste a relevant code example…"
                style={{ width: "100%", background: T.s0, border: `1px solid ${T.line}`, borderRadius: T.rSm, color: "#a5f3fc", fontSize: 12, padding: "10px 12px", resize: "vertical", outline: "none", fontFamily: T.fontMono, boxSizing: "border-box" }} />
            </div>

            {/* practice files */}
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: T.t2, marginBottom: 7 }}>Practice files</label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13, color: T.t3, border: `1px dashed ${T.line3}`, borderRadius: T.rSm, padding: "8px 12px" }}>
                📁 Choose files (max 10 MB each)
                <input type="file" multiple onChange={handleFileUpload} style={{ display: "none" }} />
              </label>
              {practiceFiles.map((f, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 12, color: T.t2, background: T.s3, borderRadius: T.rXs, padding: "4px 8px", marginTop: 4 }}>
                  <span>{f.name}</span>
                  <button onClick={() => setPracticeFiles((prev) => prev.filter((_, idx) => idx !== i))} style={{ background: "none", border: "none", color: T.t3, cursor: "pointer" }}><X size={13} /></button>
                </div>
              ))}
            </div>

            {/* tags */}
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: T.t2, marginBottom: 7 }}>Tags</label>
              <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="http, backend, databases"
                style={{ width: "100%", background: T.s3, border: `1px solid ${T.line}`, borderRadius: T.rSm, color: T.t1, fontSize: 13, padding: "10px 12px", outline: "none", fontFamily: T.fontUi, boxSizing: "border-box" }} />
            </div>

            {/* commit message */}
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: T.t2, marginBottom: 7 }}>Commit message</label>
              <input value={commitMessage} onChange={(e) => setCommitMessage(e.target.value)}
                style={{ width: "100%", background: T.s3, border: `1px solid ${T.line}`, borderRadius: T.rSm, color: T.t1, fontSize: 13, padding: "10px 12px", outline: "none", fontFamily: T.fontMono, boxSizing: "border-box" }} />
            </div>
          </div>
        )}

        {/* action row */}
        <div style={{ display: "flex", gap: 8, paddingTop: 4 }}>
          <button onClick={onClose} style={{
            height: 40, padding: "0 16px", borderRadius: T.rSm, border: "none",
            background: "transparent", color: T.t2, fontSize: 13.5, fontWeight: 600,
            cursor: "pointer", fontFamily: T.fontUi,
          }}>Cancel</button>
          <button onClick={handleCommit} disabled={committing} style={{
            flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            height: 40, borderRadius: T.rSm, border: "none",
            background: committing ? T.s3 : T.accent,
            color: "#fff", fontSize: 13.5, fontWeight: 600,
            cursor: committing ? "default" : "pointer", fontFamily: T.fontUi,
            boxShadow: committing ? "none" : `0 6px 18px -8px ${T.accent}`,
            transition: "background .14s",
          }}>
            {committing
              ? <><span style={{ width: 14, height: 14, border: "2px solid rgba(255,255,255,.6)", borderTopColor: "#fff", borderRadius: "50%", display: "inline-block", animation: "rh-spin .8s linear infinite" }} /> Committing…</>
              : <><GitHub size={15} /> {isAlreadyCommitted ? "Update on GitHub" : "Commit to GitHub"}</>}
          </button>
        </div>
      </div>

      {/* share overlay — triggered from success view, not available from input view */}
    </div>
  );
}
