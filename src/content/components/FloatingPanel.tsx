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

interface FloatingPanelProps {
  topic: TopicMetadata;
  onClose: () => void;
}

// ========== Quiz types (matches worker response) ==========

interface QuizQuestion {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

interface QuizData {
  questions: QuizQuestion[];
}

// ========== Inline Quiz Panel ==========

function QuizPanel({ topic, onDone }: { topic: TopicMetadata; onDone: (score: number, total: number) => void }) {
  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentQ, setCurrentQ] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    chrome.runtime.sendMessage(
      { type: MSG.GENERATE_QUIZ, payload: { topicName: topic.topicName, roadmapDomain: topic.roadmapDomain } },
      (resp: { success: boolean; quiz?: QuizData; error?: string }) => {
        setLoading(false);
        if (resp?.success && resp.quiz) {
          setQuiz(resp.quiz);
        } else {
          setError(resp?.error || "Could not generate quiz. Try again later.");
        }
      }
    );
  }, []);

  if (loading) return (
    <div style={{ padding: "24px", textAlign: "center", color: "#94a3b8" }}>
      ⏳ Generating quiz…
    </div>
  );

  if (error) return (
    <div style={{ padding: "24px", color: "#fca5a5", fontSize: "13px" }}>{error}</div>
  );

  if (!quiz) return null;

  const q = quiz.questions[currentQ];
  const total = quiz.questions.length;

  if (finished) {
    const pct = Math.round((score / total) * 100);
    return (
      <div style={{ padding: "24px", textAlign: "center" }}>
        <div style={{ fontSize: "36px", marginBottom: "12px" }}>
          {pct >= 60 ? "🎉" : "📚"}
        </div>
        <p style={{ fontSize: "18px", fontWeight: 700, color: "#fff" }}>
          {score}/{total} correct ({pct}%)
        </p>
        {pct < 60 && (
          <p style={{ fontSize: "12px", color: "#94a3b8", marginTop: "8px" }}>
            This topic is scheduled for an earlier review to help reinforce it.
          </p>
        )}
        <button
          onClick={() => onDone(score, total)}
          style={{ marginTop: "16px", background: "#334155", color: "#e2e8f0", border: "none", borderRadius: "8px", padding: "8px 20px", cursor: "pointer" }}
        >
          Done
        </button>
      </div>
    );
  }

  const handleSelect = (idx: number) => {
    if (selected !== null) return;
    setSelected(idx);
    if (idx === q.correctIndex) setScore((s) => s + 1);
  };

  const handleNext = () => {
    if (currentQ < total - 1) {
      setCurrentQ((c) => c + 1);
      setSelected(null);
    } else {
      setFinished(true);
    }
  };

  const optionColor = (idx: number): React.CSSProperties => {
    if (selected === null) return { background: "#1e293b", border: "1px solid #475569" };
    if (idx === q.correctIndex) return { background: "rgba(22,101,52,0.4)", border: "1px solid #16a34a" };
    if (idx === selected) return { background: "rgba(127,29,29,0.4)", border: "1px solid #dc2626" };
    return { background: "#1e293b", border: "1px solid #475569" };
  };

  return (
    <div style={{ padding: "16px 20px" }}>
      <p style={{ fontSize: "10px", color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "8px" }}>
        Question {currentQ + 1} of {total}
      </p>
      <p style={{ fontSize: "14px", color: "#e2e8f0", fontWeight: 600, marginBottom: "16px", lineHeight: 1.5 }}>
        {q.question}
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {q.options.map((opt, idx) => (
          <button
            key={idx}
            onClick={() => handleSelect(idx)}
            style={{
              ...optionColor(idx),
              color: "#e2e8f0",
              borderRadius: "8px",
              padding: "10px 12px",
              fontSize: "13px",
              textAlign: "left",
              cursor: selected !== null ? "default" : "pointer",
              transition: "all 0.15s",
            }}
          >
            {opt}
          </button>
        ))}
      </div>
      {selected !== null && (
        <div style={{ marginTop: "12px" }}>
          <p style={{ fontSize: "12px", color: "#94a3b8", lineHeight: 1.5 }}>
            💡 {q.explanation}
          </p>
          <button
            onClick={handleNext}
            style={{ marginTop: "12px", background: "#2563eb", color: "#fff", border: "none", borderRadius: "8px", padding: "8px 16px", fontSize: "13px", fontWeight: 600, cursor: "pointer" }}
          >
            {currentQ < total - 1 ? "Next →" : "See Results"}
          </button>
        </div>
      )}
    </div>
  );
}

const resourceBadgeColors: Record<string, { bg: string; color: string }> = {
  article: { bg: "#1e3a5f", color: "#93c5fd" },
  video: { bg: "#4c1d2e", color: "#f9a8d4" },
  course: { bg: "#1e3b2e", color: "#86efac" },
  official: { bg: "#3b2e1e", color: "#fcd34d" },
  book: { bg: "#2e1e3b", color: "#c4b5fd" },
  custom: { bg: "#1e293b", color: "#e2e8f0" },
};

const S = {
  shell: (position: "left" | "right"): React.CSSProperties => ({
    position: "fixed",
    top: 0,
    [position]: 0,
    width: "390px",
    height: "100vh",
    zIndex: 2147483647,
    fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
    background: "#0f172a",
    color: "#e2e8f0",
    borderLeft: position === "right" ? "1px solid #334155" : "none",
    borderRight: position === "left" ? "1px solid #334155" : "none",
    display: "flex",
    flexDirection: "column" as const,
    boxShadow:
      position === "right" ? "-4px 0 24px rgba(0,0,0,0.5)" : "4px 0 24px rgba(0,0,0,0.5)",
  }),
  topBar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "12px 20px",
    borderBottom: "1px solid #1e293b",
    background: "rgba(15,23,42,0.9)",
  },
  brandText: {
    fontSize: "16px",
    fontWeight: 700,
    background: "linear-gradient(to right, #4ade80, #3b82f6)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
  },
  closeBtn: {
    background: "none",
    border: "none",
    color: "#94a3b8",
    cursor: "pointer",
    padding: "4px",
    borderRadius: "6px",
    fontSize: "18px",
    lineHeight: 1,
  },
  header: { padding: "16px 20px", borderBottom: "1px solid #334155" },
  headerLabel: {
    fontSize: "11px",
    fontWeight: 500,
    color: "#60a5fa",
    textTransform: "uppercase" as const,
    letterSpacing: "0.05em",
    marginBottom: "4px",
  },
  headerTitle: { fontSize: "18px", fontWeight: 700, color: "#fff", margin: 0 },
  topicLink: {
    fontSize: "11px",
    color: "#94a3b8",
    textDecoration: "none",
    marginTop: "4px",
    display: "block",
  },
  scrollBody: { flex: 1, overflowY: "auto" as const, padding: "16px 20px" },
  section: { marginBottom: "20px" },
  label: {
    display: "block",
    fontSize: "11px",
    fontWeight: 500,
    color: "#94a3b8",
    textTransform: "uppercase" as const,
    letterSpacing: "0.05em",
    marginBottom: "6px",
  },
  textarea: {
    width: "100%",
    borderRadius: "8px",
    border: "1px solid #475569",
    background: "#1e293b",
    color: "#e2e8f0",
    fontSize: "13px",
    padding: "8px 12px",
    outline: "none",
    resize: "vertical" as const,
    fontFamily: "inherit",
    boxSizing: "border-box" as const,
  },
  codearea: {
    width: "100%",
    borderRadius: "8px",
    border: "1px solid #475569",
    background: "#0d1117",
    color: "#a5f3fc",
    fontSize: "12px",
    padding: "8px 12px",
    outline: "none",
    resize: "vertical" as const,
    fontFamily: "'Fira Code', 'Cascadia Code', 'Consolas', monospace",
    boxSizing: "border-box" as const,
  },
  input: {
    width: "100%",
    borderRadius: "8px",
    border: "1px solid #475569",
    background: "#1e293b",
    color: "#e2e8f0",
    fontSize: "13px",
    padding: "8px 12px",
    outline: "none",
    fontFamily: "inherit",
    boxSizing: "border-box" as const,
  },
  smallInput: {
    flex: 1,
    borderRadius: "6px",
    border: "1px solid #475569",
    background: "#1e293b",
    color: "#e2e8f0",
    fontSize: "12px",
    padding: "6px 10px",
    outline: "none",
    fontFamily: "inherit",
  },
  aiBtn: {
    marginTop: "8px",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "12px",
    color: "#c084fc",
    background: "none",
    border: "none",
    cursor: "pointer",
    padding: 0,
  },
  resourceRow: {
    display: "flex",
    alignItems: "flex-start",
    gap: "6px",
    marginBottom: "6px",
    padding: "4px 0",
  },
  resourceBadge: {
    fontSize: "9px",
    fontWeight: 600,
    textTransform: "uppercase" as const,
    borderRadius: "4px",
    padding: "2px 5px",
    marginTop: "2px",
    flexShrink: 0,
    whiteSpace: "nowrap" as const,
  },
  resourceLink: {
    fontSize: "12px",
    color: "#60a5fa",
    textDecoration: "none",
    wordBreak: "break-all" as const,
    lineHeight: 1.5,
    flex: 1,
  },
  removeBtn: {
    background: "none",
    border: "none",
    color: "#64748b",
    cursor: "pointer",
    fontSize: "14px",
    padding: "0 2px",
    lineHeight: 1,
    flexShrink: 0,
    marginTop: "1px",
  },
  addRow: { display: "flex", gap: "6px", marginTop: "8px" },
  addBtn: {
    background: "#16a34a",
    color: "#fff",
    border: "none",
    borderRadius: "6px",
    fontSize: "12px",
    fontWeight: 600,
    padding: "6px 12px",
    cursor: "pointer",
    flexShrink: 0,
  },
  fileUploadLabel: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    cursor: "pointer",
    fontSize: "13px",
    color: "#94a3b8",
    border: "1px dashed #475569",
    borderRadius: "8px",
    padding: "8px 12px",
  },
  fileChip: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    fontSize: "12px",
    color: "#cbd5e1",
    background: "#1e293b",
    borderRadius: "6px",
    padding: "4px 8px",
    marginTop: "4px",
  },
  footer: { padding: "16px 20px", borderTop: "1px solid #334155" },
  commitBtn: (isUpdate: boolean): React.CSSProperties => ({
    width: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    borderRadius: "8px",
    background: isUpdate ? "#2563eb" : "#16a34a",
    color: "#fff",
    fontWeight: 600,
    fontSize: "14px",
    padding: "10px",
    border: "none",
    cursor: "pointer",
  }),
  errorBanner: {
    borderRadius: "8px",
    background: "rgba(127,29,29,0.4)",
    border: "1px solid #991b1b",
    padding: "10px 12px",
    fontSize: "13px",
    color: "#fca5a5",
    marginBottom: "16px",
  },
  infoBanner: {
    borderRadius: "8px",
    background: "rgba(30,58,95,0.4)",
    border: "1px solid #1e3a5f",
    padding: "10px 12px",
    fontSize: "13px",
    color: "#93c5fd",
    marginBottom: "16px",
    display: "flex",
    gap: "8px",
    alignItems: "center",
  },
  warningBanner: {
    borderRadius: "8px",
    background: "rgba(124,45,18,0.4)",
    border: "1px solid #9a3412",
    padding: "8px 12px",
    fontSize: "12px",
    color: "#fdba74",
    marginBottom: "12px",
  },
  successContainer: {
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    justifyContent: "center",
    height: "100%",
    gap: "16px",
    padding: "24px",
  },
  shareBtn: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    background: "#0a66c2",
    color: "#fff",
    border: "none",
    borderRadius: "6px",
    fontSize: "12px",
    fontWeight: 600,
    padding: "8px 14px",
    cursor: "pointer",
  },
};

/** Validate that a string is a well-formed http/https URL */
function isValidUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function FloatingPanel({ topic, onClose }: FloatingPanelProps) {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const settingsRef = useRef<ExtensionSettings>(DEFAULT_SETTINGS);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({ isLoggedIn: false });
  const [isAlreadyCommitted, setIsAlreadyCommitted] = useState(false);
  const [description, setDescription] = useState(topic.description);
  const [notes, setNotes] = useState("");
  const [code, setCode] = useState("");
  const [tags, setTags] = useState("");
  const [resources, setResources] = useState<TopicResource[]>([...topic.resources]);
  const [newResourceUrl, setNewResourceUrl] = useState("");
  const [urlError, setUrlError] = useState("");
  const [commitMessage, setCommitMessage] = useState(
    `learn(${topic.roadmapSlug}): ${topic.topicName}`
  );
  const [practiceFiles, setPracticeFiles] = useState<PracticeFile[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "enhancing" | "success" | "error">("idle");
  const [commitUrl, setCommitUrl] = useState("");
  const [isQueued, setIsQueued] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [linkedInCopied, setLinkedInCopied] = useState(false);
  const [showQuiz, setShowQuiz] = useState(false);

  useEffect(() => {
    let cancelled = false;

    // Load settings (for panel position, AI toggle, commit format)
    chrome.runtime.sendMessage({ type: MSG.GET_SETTINGS }, (s: ExtensionSettings) => {
      if (cancelled || !s) return;
      settingsRef.current = s;
      setSettings(s);
      // Re-apply commit message format from settings
      const action = isAlreadyCommitted ? "update" : "learn";
      setCommitMessage(
        formatCommitMessage(s.commitMessageFormat, action, topic.roadmapSlug, topic.topicName)
      );
    });

    chrome.runtime.sendMessage({ type: MSG.GET_AUTH_STATUS }, (resp: AuthStatus) => {
      if (cancelled) return;
      if (chrome.runtime.lastError) {
        setErrorMsg("Extension context lost. Refresh the page.");
        return;
      }
      setAuthStatus(resp);
    });

    chrome.runtime.sendMessage(
      {
        type: MSG.CHECK_TOPIC_EXISTS,
        payload: { slug: topic.roadmapSlug, topicSlug: topic.topicSlug },
      },
      (resp: { exists: boolean }) => {
        if (cancelled || !resp) return;
        if (resp.exists) {
          setIsAlreadyCommitted(true);
          // Use settingsRef to get the loaded format (avoids DEFAULT_SETTINGS bug)
          setCommitMessage(
            formatCommitMessage(
              settingsRef.current.commitMessageFormat,
              "update",
              topic.roadmapSlug,
              topic.topicName
            )
          );
        }
      }
    );

    return () => { cancelled = true; };
  }, [topic.roadmapSlug, topic.topicSlug]);

  const removeResource = useCallback((index: number) => {
    setResources(prev => prev.filter((_, i) => i !== index));
  }, []);

  const addResource = useCallback(() => {
    const url = newResourceUrl.trim();
    if (!url) return;

    if (!isValidUrl(url)) {
      setUrlError("Please enter a valid http/https URL.");
      return;
    }
    setUrlError("");

    let type = "custom";
    if (url.includes("youtube.com") || url.includes("youtu.be")) type = "video";
    else if (url.includes("udemy.com") || url.includes("coursera.org")) type = "course";
    else if (url.includes("docs.") || url.includes("documentation")) type = "official";

    const title = url
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split("/")
      .slice(0, 2)
      .join("/")
      .replace(/\/$/, "");

    setResources(prev => [...prev, { type, title, url }]);
    setNewResourceUrl("");
  }, [newResourceUrl]);

  const handleAIEnhance = useCallback(async () => {
    if (!settings.aiEnabled) return;
    setStatus("enhancing");
    chrome.runtime.sendMessage(
      {
        type: MSG.AI_ENHANCE,
        payload: {
          topicName: topic.topicName,
          roadmapDomain: topic.roadmapDomain,
          description,
          notes,
        },
      },
      (resp: { success: boolean; data?: { summary: string; keyConcepts: string[]; tags: string[] }; error?: string }) => {
        if (chrome.runtime.lastError) {
          setErrorMsg("Extension context lost. Refresh the page.");
          setStatus("idle");
          return;
        }
        if (resp?.success && resp.data) {
          setDescription(resp.data.summary);
          if (resp.data.tags?.length) {
            const existing = tags.split(",").map(t => t.trim()).filter(Boolean);
            setTags(Array.from(new Set([...existing, ...resp.data.tags])).join(", "));
          }
          setNotes(prev =>
            prev + (prev ? "\n\n" : "") +
            "### Key Concepts\n" +
            resp.data!.keyConcepts.map(c => `- ${c}`).join("\n")
          );
        } else {
          setErrorMsg(resp?.error || "AI enhancement failed. You can still commit without it.");
        }
        setStatus("idle");
      }
    );
  }, [topic, description, notes, tags, settings.aiEnabled]);

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach(file => {
      if (file.size > 10 * 1024 * 1024) {
        setErrorMsg(`"${file.name}" is too large (max 10 MB per file).`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = (reader.result as string).split(",")[1];
        setPracticeFiles(prev => [...prev, { name: file.name, content: base64 }]);
      };
      reader.readAsDataURL(file);
    });
  }, []);

  const handleCommit = useCallback(async () => {
    setStatus("loading");
    setErrorMsg("");
    const tagsArray = tags.split(",").map(t => t.trim()).filter(Boolean);

    chrome.runtime.sendMessage(
      {
        type: MSG.COMMIT_LEARNING,
        payload: {
          topic: { ...topic, resources, description },
          notes,
          code,
          tags: tagsArray,
          commitMessage,
          practiceFiles,
        },
      },
      (resp: { success: boolean; url?: string; queued?: boolean; error?: string }) => {
        if (chrome.runtime.lastError) {
          setErrorMsg("Extension connection lost. Please refresh the page.");
          setStatus("error");
          return;
        }
        if (resp?.success) {
          setStatus("success");
          setCommitUrl(resp.url || "");
          setIsQueued(!!resp.queued);
        } else {
          setStatus("error");
          setErrorMsg(resp?.error || "Commit failed. Please try again.");
        }
      }
    );
  }, [topic, resources, notes, code, tags, commitMessage, practiceFiles]);

  const handleCopyLinkedIn = useCallback(() => {
    const post =
      `Just completed "${topic.topicName}" on the ${topic.roadmapDomain} roadmap! 🚀\n\n` +
      `Automatically committed my notes to GitHub with RoadmapHub — the LeetHub for roadmap.sh.\n\n` +
      `${commitUrl ? `📝 Notes: ${commitUrl}\n\n` : ""}` +
      `#learning #developer #roadmapsh #${topic.roadmapSlug.replace(/-/g, "")}`;

    navigator.clipboard.writeText(post).then(() => {
      setLinkedInCopied(true);
      setTimeout(() => setLinkedInCopied(false), 2500);
    });
  }, [topic, commitUrl]);

  const position = settings.panelPosition || "right";

  // ===== RENDER =====

  if (!authStatus.isLoggedIn) {
    return (
      <div style={S.shell(position)}>
        <TopBar onClose={onClose} />
        <div style={S.successContainer}>
          <span style={{ fontSize: "36px" }}>🔗</span>
          <p style={{ textAlign: "center", fontSize: "13px", color: "#94a3b8" }}>
            Connect your GitHub via the RoadmapHub extension popup first.
          </p>
        </div>
      </div>
    );
  }

  if (status === "success") {
    if (showQuiz) {
      return (
        <div style={S.shell(position)}>
          <TopBar onClose={onClose} />
          <div style={{ overflowY: "auto" as const, flex: 1 }}>
            <QuizPanel
              topic={topic}
              onDone={(score, total) => {
                setShowQuiz(false);
                // If score < 60%, tighten SR interval
                if (score / total < 0.6) {
                  const cardId = `${topic.roadmapSlug}:${topic.topicSlug}`;
                  chrome.runtime.sendMessage({
                    type: "TIGHTEN_SR",
                    payload: { cardId },
                  });
                }
              }}
            />
          </div>
        </div>
      );
    }

    return (
      <div style={S.shell(position)}>
        <TopBar onClose={onClose} />
        <div style={S.successContainer}>
          <span style={{ fontSize: "48px" }}>{isQueued ? "⏳" : "✅"}</span>
          <p style={{ fontSize: "18px", fontWeight: 600, color: "#fff" }}>
            {isQueued ? "Queued for commit" : "Committed!"}
          </p>
          {isQueued && (
            <p style={{ fontSize: "12px", color: "#94a3b8", textAlign: "center" }}>
              You're offline. Your note will be pushed automatically when you reconnect.
            </p>
          )}
          {commitUrl && (
            <a
              href={commitUrl}
              target="_blank"
              rel="noreferrer noopener"
              style={{ fontSize: "13px", color: "#60a5fa", textDecoration: "underline" }}
            >
              View on GitHub →
            </a>
          )}
          {!isQueued && settings.aiEnabled && (
            <button
              onClick={() => setShowQuiz(true)}
              style={{
                display: "flex", alignItems: "center", gap: "6px",
                background: "#7c3aed", color: "#fff", border: "none",
                borderRadius: "6px", fontSize: "13px", fontWeight: 600,
                padding: "8px 16px", cursor: "pointer",
              }}
            >
              🧠 Test Your Knowledge
            </button>
          )}
          {!isQueued && (
            <button onClick={handleCopyLinkedIn} style={S.shareBtn}>
              {linkedInCopied ? "✅ Copied!" : "🔗 Copy LinkedIn Post"}
            </button>
          )}
          <button
            onClick={onClose}
            style={{
              ...S.input,
              width: "auto",
              cursor: "pointer",
              textAlign: "center" as const,
              padding: "8px 24px",
            }}
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={S.shell(position)}>
      <TopBar onClose={onClose} />

      <div style={S.header}>
        <p style={S.headerLabel}>{topic.roadmapDomain}</p>
        <h2 style={S.headerTitle}>{topic.topicName}</h2>
        <a
          href={`https://roadmap.sh/${topic.roadmapSlug}`}
          target="_blank"
          rel="noreferrer noopener"
          style={S.topicLink}
        >
          🔗 roadmap.sh/{topic.roadmapSlug}
        </a>
      </div>

      <div style={S.scrollBody}>
        {errorMsg && <div style={S.errorBanner}>{errorMsg}</div>}

        {isAlreadyCommitted && (
          <div style={S.infoBanner}>
            <span style={{ fontSize: "16px" }}>🔄</span>
            <div>
              <strong>Already committed</strong>
              <div style={{ fontSize: "11px", opacity: 0.8 }}>
                This topic exists in your repo. Committing will update the existing file.
              </div>
            </div>
          </div>
        )}

        {/* Description */}
        <div style={S.section}>
          <label style={S.label}>Description</label>
          <textarea
            value={description}
            onChange={e => setDescription(e.target.value)}
            rows={3}
            style={S.textarea}
          />
          {settings.aiEnabled && (
            <button
              onClick={handleAIEnhance}
              disabled={status === "enhancing"}
              style={{ ...S.aiBtn, opacity: status === "enhancing" ? 0.5 : 1 }}
            >
              {status === "enhancing" ? "⏳ Enhancing..." : "✨ Enhance with AI"}
            </button>
          )}
        </div>

        {/* Resources */}
        <div style={S.section}>
          <label style={S.label}>Resources ({resources.length})</label>
          {resources.map((r, i) => (
            <div key={i} style={S.resourceRow}>
              <span
                style={{
                  ...S.resourceBadge,
                  background: resourceBadgeColors[r.type]?.bg || "#1e3a5f",
                  color: resourceBadgeColors[r.type]?.color || "#93c5fd",
                }}
              >
                {r.type}
              </span>
              <a href={r.url} target="_blank" rel="noreferrer noopener" style={S.resourceLink}>
                {r.title}
              </a>
              <button onClick={() => removeResource(i)} style={S.removeBtn} title="Remove">
                ✕
              </button>
            </div>
          ))}
          <div style={S.addRow}>
            <input
              value={newResourceUrl}
              onChange={e => { setNewResourceUrl(e.target.value); setUrlError(""); }}
              placeholder="Paste a URL (YouTube, docs, blog...)"
              style={S.smallInput}
              onKeyDown={e => { if (e.key === "Enter") addResource(); }}
            />
            <button onClick={addResource} style={S.addBtn}>+ Add</button>
          </div>
          {urlError && (
            <div style={{ ...S.warningBanner, marginTop: "6px" }}>{urlError}</div>
          )}
        </div>

        {/* Personal Notes */}
        <div style={S.section}>
          <label style={S.label}>Personal Notes (optional)</label>
          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            rows={3}
            placeholder={settings.noteTemplate || "Add your own notes or insights..."}
            style={S.textarea}
          />
        </div>

        {/* Code snippet */}
        <div style={S.section}>
          <label style={S.label}>Code Snippet (optional)</label>
          <textarea
            value={code}
            onChange={e => setCode(e.target.value)}
            rows={4}
            placeholder={"// Paste a relevant code example here..."}
            style={S.codearea}
          />
        </div>

        {/* Practice Files */}
        <div style={S.section}>
          <label style={S.label}>Practice Files (optional)</label>
          <label style={S.fileUploadLabel}>
            📁 Choose files... (max 10 MB each)
            <input type="file" multiple onChange={handleFileUpload} style={{ display: "none" }} />
          </label>
          {practiceFiles.map((f, i) => (
            <div key={i} style={S.fileChip}>
              <span>{f.name}</span>
              <button
                onClick={() => setPracticeFiles(prev => prev.filter((_, idx) => idx !== i))}
                style={{ ...S.removeBtn, color: "#94a3b8" }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        {/* Tags */}
        <div style={S.section}>
          <label style={S.label}>Tags (comma separated)</label>
          <input
            value={tags}
            onChange={e => setTags(e.target.value)}
            placeholder="http, networking, backend"
            style={S.input}
          />
        </div>

        {/* Commit Message */}
        <div style={S.section}>
          <label style={S.label}>Commit Message</label>
          <input
            value={commitMessage}
            onChange={e => setCommitMessage(e.target.value)}
            style={S.input}
          />
        </div>
      </div>

      <div style={S.footer}>
        <button
          onClick={handleCommit}
          disabled={status === "loading"}
          style={{
            ...S.commitBtn(isAlreadyCommitted),
            opacity: status === "loading" ? 0.6 : 1,
          }}
        >
          {status === "loading"
            ? "⏳ Committing..."
            : isAlreadyCommitted
            ? "🔄 Update on GitHub"
            : "🚀 Commit to GitHub"}
        </button>
      </div>
    </div>
  );
}

function TopBar({ onClose }: { onClose: () => void }) {
  return (
    <div style={S.topBar}>
      <span style={S.brandText}>RoadmapHub</span>
      <button onClick={onClose} style={S.closeBtn} title="Close">
        ✕
      </button>
    </div>
  );
}
