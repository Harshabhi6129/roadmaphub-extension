/**
 * Content Script — injected into roadmap.sh pages.
 */
import React from "react";
import { createRoot } from "react-dom/client";
import { extractTopicMetadata, extractAllCompletedTopics, parseRoadmapUrl } from "./extractors";
import { FloatingPanel } from "./components/FloatingPanel";
import type { TopicMetadata } from "@/lib/types";
import { MSG } from "@/lib/constants";

const PANEL_CONTAINER_ID = "roadmaphub-floating-panel";

let panelRoot: ReturnType<typeof createRoot> | null = null;
let pendingTopicMetadata: TopicMetadata | null = null;
let keepalivePort: chrome.runtime.Port | null = null;

function formatDomainName(slug: string): string {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

// ========== Progress sync ==========

function syncPageProgress() {
  const { roadmapSlug, roadmapDomain, isCustom } = parseRoadmapUrl();
  if (!roadmapSlug || roadmapSlug.length < 2) return;

  // Check customRoadmapSupport setting for /r/ paths
  if (isCustom) {
    chrome.runtime.sendMessage({ type: MSG.GET_SETTINGS }, (settings: any) => {
      if (!settings?.customRoadmapSupport) return;
      doSync(roadmapSlug, roadmapDomain);
    });
    return;
  }

  doSync(roadmapSlug, roadmapDomain);
}

function doSync(slug: string, displayName: string) {
  const bodyText = document.body.innerText || "";
  const match = bodyText.match(/(\d+)\s+of\s+(\d+)\s+Done/i);
  if (!match) return;

  const completed = parseInt(match[1], 10);
  const total = parseInt(match[2], 10);
  if (isNaN(completed) || isNaN(total) || total <= 0) return;

  chrome.runtime.sendMessage({
    type: MSG.SYNC_PROGRESS,
    payload: { slug, completed, total, displayName },
  });

  // Check if topic count changed (changelog detection)
  chrome.runtime.sendMessage({
    type: MSG.CHECK_ROADMAP_UPDATES,
    payload: { slug, currentCount: total },
  }, (result) => {
    if (result?.hasNewTopics && result.newTopicsCount > 0) {
      console.log(
        `[RoadmapHub] 🆕 ${result.newTopicsCount} new topic(s) added to the ${formatDomainName(slug)} roadmap!`
      );
      // Badge the extension icon
      chrome.runtime.sendMessage({
        type: "SET_BADGE",
        payload: { text: `+${result.newTopicsCount}`, slug },
      });
    }
  });
}

// ========== Message listener ==========

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "TRIGGER_SYNC") {
    syncPageProgress();
    sendResponse({ success: true });
    return true;
  }

  if (message.type === "GET_COMPLETED_TOPICS") {
    // Content script extracts all completed topics for bulk commit
    const topics = extractAllCompletedTopics();
    sendResponse({ success: true, topics });
    return true;
  }
});

// ========== Shadow DOM panel ==========

function showPanel(topic: TopicMetadata) {
  if (document.getElementById(PANEL_CONTAINER_ID)) {
    destroyPanel();
  }

  // Keep the service worker alive while the panel is open.
  // An active port connection prevents the SW from being killed for up to 5 minutes,
  // ensuring commit messages sent after a long note-taking session are handled correctly.
  keepalivePort = chrome.runtime.connect({ name: "panel-keepalive" });
  keepalivePort.onDisconnect.addListener(() => {
    keepalivePort = null;
  });

  // Persist pending topic to session storage BEFORE rendering the panel.
  chrome.storage.session.set({ pending_topic: topic }).then(() => {
    const container = document.createElement("div");
    container.id = PANEL_CONTAINER_ID;
    document.body.appendChild(container);

    const shadow = container.attachShadow({ mode: "open" });

    // Inject Google Fonts so Space Grotesk + JetBrains Mono load inside the shadow root
    const fontLink = document.createElement("link");
    fontLink.rel = "stylesheet";
    fontLink.href = "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap";
    shadow.appendChild(fontLink);

    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      #mount { position: fixed; z-index: 2147483647; }
      :host {
        --rh-font-ui: 'Space Grotesk', system-ui, sans-serif;
        --rh-font-mono: 'JetBrains Mono', ui-monospace, monospace;
        --rh-accent: #3b82f6;
        --rh-accent-soft: rgba(59,130,246,0.15);
        --rh-accent-line: rgba(59,130,246,0.38);
        --rh-accent-ink: #93c5fd;
        --rh-bg: #07090e; --rh-s0: #0d1117; --rh-s1: #11161f;
        --rh-s2: #161c26; --rh-s3: #1d2530; --rh-s-h: #232c39;
        --rh-line: rgba(255,255,255,0.085);
        --rh-line-2: rgba(255,255,255,0.15);
        --rh-line-3: rgba(255,255,255,0.26);
        --rh-t1: #e9eef6; --rh-t2: #98a4b4; --rh-t3: #646f7e;
        --rh-success: #34d27b; --rh-success-soft: rgba(52,210,123,0.14);
        --rh-warn: #f5b545; --rh-warn-soft: rgba(245,181,69,0.14);
        --rh-danger: #fb5d5d; --rh-danger-soft: rgba(251,93,93,0.14);
        --rh-flame-1: #ffc24b; --rh-flame-2: #ff7a2f; --rh-flame-3: #ff4d4d;
        --rh-r-xs: 5px; --rh-r-sm: 7px; --rh-r-md: 10px; --rh-r-lg: 14px;
        --rh-shadow-pop: 0 1px 0 rgba(255,255,255,.04) inset, 0 18px 50px -12px rgba(0,0,0,.7), 0 0 0 1px rgba(0,0,0,.4);
      }
      @keyframes rh-rise { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:none} }
      @keyframes rh-pop-in { 0%{transform:scale(.86)} 60%{transform:scale(1.04)} 100%{transform:scale(1)} }
      @keyframes rh-panel-in { 0%{transform:translateY(14px) scale(.985)} 100%{transform:translateY(0) scale(1)} }
      @keyframes rh-flicker { 0%,100%{transform:scale(1) rotate(-1deg);opacity:1} 50%{transform:scale(1.06,.97) rotate(1.5deg);opacity:.92} }
      @keyframes rh-spin { to{transform:rotate(360deg)} }
      @keyframes rh-confetti-fall { 0%{transform:translateY(-10px) rotate(0);opacity:1} 100%{transform:translateY(140px) rotate(320deg);opacity:0} }
    `;
    shadow.appendChild(style);

    const mountPoint = document.createElement("div");
    mountPoint.id = "mount";
    shadow.appendChild(mountPoint);

    panelRoot = createRoot(mountPoint);
    panelRoot.render(
      React.createElement(FloatingPanel, {
        topic,
        onClose: () => {
          destroyPanel();
          chrome.storage.session.remove(["pending_topic"]);
        },
      })
    );
  });
}

function destroyPanel() {
  // Close the keepalive port when the panel closes
  if (keepalivePort) {
    keepalivePort.disconnect();
    keepalivePort = null;
  }
  if (panelRoot) {
    panelRoot.unmount();
    panelRoot = null;
  }
  document.getElementById(PANEL_CONTAINER_ID)?.remove();
}

// ========== Detection logic ==========

let lastTriggerTime = 0;
function triggerPanel() {
  const now = Date.now();
  if (now - lastTriggerTime < 1000) return; // debounce 1s
  lastTriggerTime = now;

  const finalMetadata = pendingTopicMetadata || extractTopicMetadata();
  pendingTopicMetadata = null;

  if (finalMetadata) {
    showPanel(finalMetadata);
  } else {
    console.warn("[RoadmapHub] Could not extract topic metadata. Is a topic modal open?");
  }
}

function setupClickDetection() {
  document.addEventListener(
    "click",
    (e) => {
      const target = e.target as HTMLElement;
      const menuItem = target.closest('[role="menuitem"]');
      const button = target.closest("button");
      const clickable = menuItem || button || target;
      const text = clickable.textContent?.trim().toLowerCase() || "";

      const isDoneAction =
        text.startsWith("done") ||
        text === "mark done" ||
        text === "mark as done" ||
        text.includes("i completed") ||
        text.includes("mark completed") ||
        text.includes("finish") ||
        text.includes("done!");

      if (isDoneAction) {
        pendingTopicMetadata = extractTopicMetadata();
        triggerPanel();
      }
    },
    true
  );
}

function setupKeyboardDetection() {
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "D") {
      e.preventDefault();
      triggerPanel();
      return;
    }

    if (e.key === "d" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      const activeEl = document.activeElement;
      const isTyping =
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        activeEl?.getAttribute("contenteditable") === "true";

      if (!isTyping) {
        const modal = document.querySelector(
          '[data-testid="topic-detail"], [data-testid="resource-modal"], div.fixed.top-0.right-0'
        );
        if (modal) {
          pendingTopicMetadata = extractTopicMetadata();
          triggerPanel();
        }
      }
    }
  });
}

// ========== Navigation management ==========

function setupNavigationSync() {
  const originalPushState = history.pushState;
  const originalReplaceState = history.replaceState;

  history.pushState = function (...args) {
    originalPushState.apply(this, args);
    window.dispatchEvent(new Event("roadmaphub:navigate"));
  };
  history.replaceState = function (...args) {
    originalReplaceState.apply(this, args);
    window.dispatchEvent(new Event("roadmaphub:navigate"));
  };
  window.addEventListener("popstate", () => {
    window.dispatchEvent(new Event("roadmaphub:navigate"));
  });

  window.addEventListener("roadmaphub:navigate", () => {
    lastTriggerTime = 0;
    pendingTopicMetadata = null;
    destroyPanel();
    setTimeout(syncPageProgress, 1000);

    // Restore panel if navigating back to the same roadmap with a pending topic
    chrome.storage.session.get(["pending_topic"]).then((res) => {
      if (res.pending_topic) {
        const topic = res.pending_topic as TopicMetadata;
        if (window.location.pathname.includes(topic.roadmapSlug)) {
          showPanel(topic);
        }
      }
    });
  });
}

// ========== Init ==========

function init() {
  if (!window.location.hostname.includes("roadmap.sh")) return;
  console.log("[RoadmapHub] Content script initialized 🚀");
  setupNavigationSync();
  setupClickDetection();
  setupKeyboardDetection();
  setTimeout(syncPageProgress, 2000);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
