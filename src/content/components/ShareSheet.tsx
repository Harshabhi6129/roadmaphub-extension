import React, { useState, useCallback } from "react";
import type { TopicMetadata } from "@/lib/types";

interface ShareSheetProps {
  topic: TopicMetadata;
  commitUrl: string;
  progressPercent: number;
  roadmapDisplayName: string;
}

interface MilestoneInfo {
  hit: boolean;
  label: string;
}

function getMilestone(pct: number): MilestoneInfo {
  if (pct >= 100) return { hit: true, label: "100% complete" };
  if (pct >= 75) return { hit: true, label: "75% complete" };
  if (pct >= 50) return { hit: true, label: "halfway through" };
  if (pct >= 25) return { hit: true, label: "25% complete" };
  return { hit: false, label: "" };
}

function generateLinkedIn(topic: TopicMetadata, commitUrl: string, progressPercent: number, displayName: string): string {
  const milestone = getMilestone(progressPercent);

  if (milestone.hit) {
    return (
      `🎯 Just hit ${milestone.label} on the ${displayName} roadmap!\n\n` +
      `Latest topic: "${topic.topicName}"\n\n` +
      `I'm auto-committing every topic I complete to GitHub using RoadmapHub — ` +
      `a Chrome extension that turns your learning into a public portfolio.\n\n` +
      (commitUrl ? `📝 My notes: ${commitUrl}\n\n` : "") +
      `#buildinpublic #developer #${topic.roadmapSlug.replace(/-/g, "")} #learning #100daysofcode`
    );
  }

  return (
    `Just completed "${topic.topicName}" on the ${displayName} roadmap (${progressPercent}% through)! 🚀\n\n` +
    `Automatically committed my notes to GitHub with RoadmapHub — the LeetHub for learning roadmaps.\n\n` +
    (commitUrl ? `📝 Notes: ${commitUrl}\n\n` : "") +
    `#buildinpublic #developer #${topic.roadmapSlug.replace(/-/g, "")} #learning`
  );
}

function generateTwitter(topic: TopicMetadata, commitUrl: string, progressPercent: number, displayName: string): string {
  const milestone = getMilestone(progressPercent);
  const tag = `#${topic.roadmapSlug.replace(/-/g, "")}`;
  const base = milestone.hit
    ? `${milestone.label} on the ${displayName} roadmap! Just finished "${topic.topicName}". `
    : `Completed "${topic.topicName}" on the ${displayName} roadmap (${progressPercent}%). `;

  const suffix = `${commitUrl ? commitUrl + " " : ""}#buildinpublic ${tag} @RoadmapHub`;
  const post = base + suffix;

  // Enforce 280 char limit
  if (post.length <= 280) return post;

  // Trim base to fit
  const trimmed = post.slice(0, 277) + "…";
  return trimmed;
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [text]);

  return (
    <button
      onClick={handleCopy}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "6px",
        background: copied ? "#16a34a" : "#334155",
        color: "#fff",
        border: "none",
        borderRadius: "6px",
        fontSize: "11px",
        fontWeight: 600,
        padding: "6px 12px",
        cursor: "pointer",
        transition: "background 0.15s",
      }}
    >
      {copied ? "✅ Copied!" : label}
    </button>
  );
}

export function ShareSheet({ topic, commitUrl, progressPercent, roadmapDisplayName }: ShareSheetProps) {
  const linkedInText = generateLinkedIn(topic, commitUrl, progressPercent, roadmapDisplayName);
  const twitterText = generateTwitter(topic, commitUrl, progressPercent, roadmapDisplayName);
  const milestone = getMilestone(progressPercent);

  return (
    <div style={{ marginTop: "16px", borderTop: "1px solid #334155", paddingTop: "16px" }}>
      <p style={{
        fontSize: "10px",
        fontWeight: 600,
        color: "#64748b",
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        marginBottom: "10px",
      }}>
        Share Your Progress {milestone.hit ? `🎯 ${milestone.label}!` : ""}
      </p>

      {/* LinkedIn */}
      <div style={{ marginBottom: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
          <span style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 600 }}>🔗 LinkedIn</span>
          <CopyButton text={linkedInText} label="Copy Post" />
        </div>
        <div style={{
          fontSize: "11px",
          color: "#64748b",
          background: "#0f172a",
          border: "1px solid #1e293b",
          borderRadius: "6px",
          padding: "8px",
          lineHeight: 1.5,
          maxHeight: "80px",
          overflowY: "auto" as const,
          whiteSpace: "pre-wrap" as const,
        }}>
          {linkedInText}
        </div>
      </div>

      {/* Twitter/X */}
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
          <span style={{ fontSize: "11px", color: "#94a3b8", fontWeight: 600 }}>
            𝕏 Twitter/X <span style={{ fontSize: "9px", color: "#475569" }}>({twitterText.length}/280)</span>
          </span>
          <CopyButton text={twitterText} label="Copy Post" />
        </div>
        <div style={{
          fontSize: "11px",
          color: "#64748b",
          background: "#0f172a",
          border: "1px solid #1e293b",
          borderRadius: "6px",
          padding: "8px",
          lineHeight: 1.5,
          whiteSpace: "pre-wrap" as const,
        }}>
          {twitterText}
        </div>
      </div>
    </div>
  );
}
