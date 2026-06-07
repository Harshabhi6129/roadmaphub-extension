/**
 * Background Service Worker — the brain of RoadmapHub.
 *
 * Message routing, GitHub OAuth, and orchestration.
 * All GitHub file writes go through commitQueue — never call putFile directly.
 */
import {
  MSG,
  GITHUB_CLIENT_ID,
  GITHUB_SCOPES,
  WORKER_BASE_URL,
  EXTENSION_SECRET,
  GITHUB_ERRORS,
} from "@/lib/constants";
import type {
  LearningCommitPayload,
  AIEnhanceRequest,
  AuthStatus,
  TypedExtensionMessage,
  TopicMetadata,
  BulkCommitResult,
  ChangelogCheckResult,
  CommitQueueStatus,
} from "@/lib/types";
import {
  ensureRepo,
  updateReadme,
  syncCommittedSlugsFromGitHub,
  translateGitHubError,
  getOwnerLogin,
} from "./github";
import * as commitQueue from "./commitQueue";
import type { CommitJob } from "./commitQueue";
import { enhanceWithAI, buildMarkdown, generateQuiz } from "./ai";
import { setupAlarms } from "./alarms";
import {
  syncProgressFromPage,
  recordCommit,
  getProgressStore,
  rebuildFromGitHub,
  generateExportMarkdown,
} from "@/lib/progressStore";
import { getOfficialTopicCount } from "@/lib/roadmapData";
import { getSettings, saveSettings } from "@/lib/settings";
import { getStreakData, recordCommitForStreak } from "@/lib/streakStore";
import { setupTokenHealthAlarm, clearHealthWarning, checkTokenHealth } from "./tokenHealth";
import { syncPublicProfile } from "./publicProfile";
import { createNotionPage, testNotionConnection } from "@/lib/notionExport";
import { generateObsidianVault, combineVaultForDownload } from "@/lib/obsidianExport";
import { createCard as srCreateCard, recordReview, tightenAfterPoorQuiz, getDueCards } from "@/lib/spacedRepetition";
import { slugify } from "@/lib/utils";

setupAlarms();
setupTokenHealthAlarm();

// On fresh install, set a flag so the popup can prompt for historical import
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    chrome.storage.local.set({ fresh_install: true });
  }
});

// Keep the service worker alive while a panel port is connected
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === "panel-keepalive") {
    // Port keeps SW alive for up to 5 minutes; clean up is automatic on disconnect
    port.onDisconnect.addListener(() => {
      console.debug("[RoadmapHub] Panel keepalive port disconnected");
    });
  }
});

// ========== Commit rate limiter ==========
// Prevents a rapid-fire loop from burning the user's GitHub API quota.

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_LIMIT_MAX = 30;
const commitTimestamps: number[] = [];

function checkRateLimit(): { allowed: boolean; resetAt?: Date } {
  const now = Date.now();
  // Evict timestamps older than the window
  while (commitTimestamps.length > 0 && now - commitTimestamps[0] > RATE_LIMIT_WINDOW_MS) {
    commitTimestamps.shift();
  }
  if (commitTimestamps.length >= RATE_LIMIT_MAX) {
    const resetAt = new Date(commitTimestamps[0] + RATE_LIMIT_WINDOW_MS);
    return { allowed: false, resetAt };
  }
  commitTimestamps.push(now);
  return { allowed: true };
}

// ========== Message listener ==========

chrome.runtime.onMessage.addListener(
  (message: TypedExtensionMessage, _sender, sendResponse) => {
    const { type, payload } = message as any;

    switch (type) {
      case MSG.GET_AUTH_STATUS:
        handleGetAuthStatus().then(sendResponse);
        return true;

      case MSG.LOGIN_GITHUB:
        handleOAuthLogin().then(sendResponse);
        return true;

      case MSG.LOGOUT_GITHUB:
        handleLogout().then(sendResponse);
        return true;

      case MSG.AI_ENHANCE:
        handleAIEnhance(payload).then(sendResponse);
        return true;

      case MSG.COMMIT_LEARNING:
        handleCommit(payload, sendResponse);
        return true;

      case MSG.SYNC_PROGRESS:
        handleSyncProgress(payload).then(sendResponse);
        return true;

      case MSG.CHECK_TOPIC_EXISTS:
        handleCheckTopicExists(payload).then(sendResponse);
        return true;

      case MSG.SYNC_FROM_GITHUB:
        handleSyncFromGitHub().then(sendResponse);
        return true;

      case MSG.BULK_COMMIT:
        handleBulkCommit(payload.topics, sendResponse);
        return true;

      case MSG.GET_SETTINGS:
        getSettings().then(sendResponse);
        return true;

      case MSG.SAVE_SETTINGS:
        saveSettings(payload).then(() => sendResponse({ success: true }));
        return true;

      case MSG.GET_STREAK:
        getStreakData().then(sendResponse);
        return true;

      case MSG.EXPORT_NOTES:
        handleExportNotes().then(sendResponse);
        return true;

      case MSG.CHECK_ROADMAP_UPDATES:
        handleCheckRoadmapUpdates(payload).then(sendResponse);
        return true;

      case MSG.GET_COMMIT_QUEUE_STATUS:
        commitQueue.getStatus().then(sendResponse);
        return true;

      case MSG.GENERATE_QUIZ:
        generateQuiz(
          (payload as any).topicName,
          (payload as any).roadmapDomain,
          (payload as any).summary,
          (payload as any).keyConcepts,
          (payload as any).simplified || false
        )
          .then((quiz) => sendResponse({ success: true, quiz }))
          .catch((e: Error) => sendResponse({ success: false, error: e.message }));
        return true;

      case MSG.GET_DUE_REVIEWS:
        getDueCards().then(sendResponse);
        return true;

      case MSG.RECORD_REVIEW:
        recordReview(payload.cardId, payload.quality)
          .then(async (result) => {
            if (result.becameLeech) {
              // Leech detected: fire a simplified quiz generation for re-explanation
              handleLeechDetected(result.card).catch(console.error);
            }
            sendResponse({ success: true, card: result.card, becameLeech: result.becameLeech });
          })
          .catch((e: Error) => sendResponse({ success: false, error: e.message }));
        return true;

      case MSG.FORCE_SYNC_REPO:
        commitQueue
          .flush()
          .then(() => sendResponse({ success: true }))
          .catch((e: Error) => sendResponse({ success: false, error: e.message }));
        return true;

      case MSG.CHECK_TOKEN_HEALTH:
        checkTokenHealth().then(sendResponse);
        return true;

      case MSG.EXPORT_NOTION:
        handleExportNotion((payload as any)).then(sendResponse);
        return true;

      case MSG.EXPORT_OBSIDIAN:
        handleExportObsidian().then(sendResponse);
        return true;

      case "TEST_NOTION_CONNECTION":
        testNotionConnection((payload as any).token, (payload as any).databaseId)
          .then(sendResponse);
        return true;

      case MSG.SYNC_PUBLIC_PROFILE:
        (async () => {
          const { gh_username } = await chrome.storage.local.get("gh_username");
          const s = await getSettings();
          if (!gh_username) { sendResponse({ success: false, error: "Not logged in." }); return; }
          await syncPublicProfile(gh_username, s.repoName);
          sendResponse({ success: true });
        })();
        return true;

      case MSG.IMPORT_HISTORICAL_PROGRESS:
        handleImportHistoricalProgress((payload as any).topics, sendResponse);
        return true;

      case "TIGHTEN_SR":
        tightenAfterPoorQuiz((payload as any).cardId).then(() => sendResponse({ success: true }));
        return true;

      case "DISMISS_COMMIT_FAILURE":
        commitQueue.dismissFailure((payload as any).id).then(() => sendResponse({ success: true }));
        return true;
    }
  }
);

// ========== Auth handlers ==========

async function handleGetAuthStatus(): Promise<AuthStatus> {
  const result = await chrome.storage.local.get(["gh_token", "gh_username", "gh_avatar"]);
  if (result.gh_token) {
    return {
      isLoggedIn: true,
      username: result.gh_username,
      avatarUrl: result.gh_avatar,
    };
  }
  return { isLoggedIn: false };
}

async function handleOAuthLogin(): Promise<{ success: boolean; error?: string }> {
  try {
    const redirectUrl = chrome.identity.getRedirectURL();
    const authUrl = new URL("https://github.com/login/oauth/authorize");
    authUrl.searchParams.set("client_id", GITHUB_CLIENT_ID);
    authUrl.searchParams.set("redirect_uri", redirectUrl);
    authUrl.searchParams.set("scope", GITHUB_SCOPES);
    authUrl.searchParams.set("state", crypto.randomUUID());

    const authPromise = chrome.identity.launchWebAuthFlow({
      url: authUrl.toString(),
      interactive: true,
    });
    const timeoutPromise = new Promise<undefined>((_, reject) =>
      setTimeout(
        () => reject(new Error("Authentication timed out. Please try again.")),
        120000
      )
    );

    const responseUrl = await Promise.race([authPromise, timeoutPromise]);
    if (!responseUrl) {
      return { success: false, error: "Sign-in was cancelled or timed out." };
    }

    const url = new URL(responseUrl);
    const code = url.searchParams.get("code");
    if (!code) {
      return { success: false, error: "No authorization code received from GitHub." };
    }

    const response = await fetch(`${WORKER_BASE_URL}/github/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Extension-Secret": EXTENSION_SECRET,
      },
      body: JSON.stringify({ code }),
    });

    if (!response.ok) {
      const status = response.status;
      const msg = GITHUB_ERRORS[status] || `Sign-in failed (server error ${status}). Try again.`;
      return { success: false, error: msg };
    }

    const tokenData = await response.json();
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      return {
        success: false,
        error: tokenData.error_description || "Could not get access token. Try again.",
      };
    }

    const userResp = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!userResp.ok) {
      return {
        success: false,
        error: "Connected to GitHub but could not load your profile. Try signing in again.",
      };
    }

    const user = await userResp.json();
    await chrome.storage.local.set({
      gh_token: accessToken,
      gh_username: user.login,
      gh_avatar: user.avatar_url,
    });

    // Clear any existing health warning — new valid token
    await clearHealthWarning();

    await ensureRepo(accessToken);
    handleSyncFromGitHub().catch(console.error);

    console.log("[RoadmapHub] OAuth complete:", user.login);
    return { success: true };
  } catch (e) {
    return { success: false, error: (e as Error).message };
  }
}

async function handleLogout(): Promise<{ success: boolean }> {
  await chrome.storage.local.remove([
    "gh_token",
    "gh_username",
    "gh_avatar",
    "repo_confirmed",
    "token_health_warning",
  ]);
  chrome.action.setBadgeText({ text: "" });
  return { success: true };
}

// ========== AI handler ==========

async function handleAIEnhance(
  payload: AIEnhanceRequest
): Promise<{ success: boolean; data?: unknown; error?: string }> {
  try {
    const data = await enhanceWithAI(payload);
    return { success: true, data };
  } catch (e) {
    return {
      success: false,
      error: (e as Error).message || "AI enhancement failed. You can still commit without it.",
    };
  }
}

// ========== Commit handler ==========

async function handleCommit(
  payload: LearningCommitPayload,
  sendResponse: (response?: any) => void
): Promise<void> {
  try {
    const { gh_token } = await chrome.storage.local.get("gh_token");
    if (!gh_token) {
      sendResponse({
        success: false,
        error: "Not connected to GitHub. Please sign in via the extension popup.",
      });
      return;
    }

    // Rate limit guard
    const rateCheck = checkRateLimit();
    if (!rateCheck.allowed) {
      const resetTime = rateCheck.resetAt!.toLocaleTimeString();
      sendResponse({
        success: false,
        error: `Commit rate limit reached (${RATE_LIMIT_MAX} per hour). Resets at ${resetTime}.`,
      });
      return;
    }

    const settings = await getSettings();

    const markdown = buildMarkdown(
      payload.topic.topicName,
      payload.topic.roadmapDomain,
      payload.topic.roadmapSlug,
      payload.topic.description,
      payload.notes,
      payload.code,
      payload.topic.resources,
      payload.tags
    );

    const job: CommitJob = {
      id: crypto.randomUUID(),
      topic: payload.topic,
      markdownContent: markdown,
      commitMessage: payload.commitMessage || `learn(${payload.topic.roadmapSlug}): ${payload.topic.topicName}`,
      practiceFiles: payload.practiceFiles,
      repoName: settings.repoName,
      timestamp: Date.now(),
    };

    const commitWithTimeout = Promise.race([
      commitQueue.enqueue(job),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error("Commit timed out after 30 seconds. Check your connection and try again.")),
          30000
        )
      ),
    ]);

    const result = await commitWithTimeout;

    sendResponse({
      success: true,
      url: result.url || "",
      queued: result.queued || false,
    });

    // Non-blocking background work after a successful (or queued) commit
    if (!result.queued) {
      runPostCommitWork(gh_token, payload, settings.repoName).catch((err) => {
        console.error("[RoadmapHub] Post-commit background work failed:", err);
      });
    }
  } catch (e: any) {
    sendResponse({
      success: false,
      error: e.message || "Commit failed. Please try again.",
    });
  }
}

async function runPostCommitWork(
  token: string,
  payload: LearningCommitPayload,
  repoName: string
): Promise<void> {
  const slug = payload.topic.roadmapSlug;
  const officialCount = await getOfficialTopicCount(slug, token).catch(() => null);

  const topicPath = slug.startsWith("custom-")
    ? `custom/${slug.replace(/^custom-/, "")}/${payload.topic.topicSlug}.md`
    : `${slug}/${payload.topic.topicSlug}.md`;

  const fullStore = await recordCommit(
    slug,
    payload.topic.topicSlug,
    payload.topic.topicName,
    topicPath,
    payload.topic.roadmapDomain,
    payload.topic.completedTopics,
    officialCount || payload.topic.totalTopics
  );

  await recordCommitForStreak();

  // Create spaced repetition card for next-day review
  const settings = await getSettings();
  if (settings.spacedRepetitionEnabled) {
    await srCreateCard(
      payload.topic.topicName,
      slug,
      payload.topic.topicSlug,
      payload.topic.roadmapDomain
    ).catch(console.error);
  }

  const owner = await getOwnerLogin(token);
  await updateReadme(token, owner, fullStore, repoName);

  const currentSettings = await getSettings();

  // Fire-and-forget Notion export (failure never blocks GitHub commit)
  if (
    currentSettings.notionIntegrationEnabled &&
    currentSettings.notionToken &&
    currentSettings.notionDatabaseId
  ) {
    const topicPath = payload.topic.roadmapSlug.startsWith("custom-")
      ? `custom/${payload.topic.roadmapSlug.replace(/^custom-/, "")}/${payload.topic.topicSlug}.md`
      : `${payload.topic.roadmapSlug}/${payload.topic.topicSlug}.md`;

    createNotionPage(currentSettings.notionToken, currentSettings.notionDatabaseId, {
      topicName: payload.topic.topicName,
      roadmapSlug: payload.topic.roadmapSlug,
      roadmapDomain: payload.topic.roadmapDomain,
      commitUrl: `https://github.com/${owner}/${repoName}/blob/main/${topicPath}`,
      completedDate: new Date().toISOString().split("T")[0],
      tags: payload.tags,
    }).catch((e) => console.error("[RoadmapHub] Notion export failed (non-critical):", e));
  }

  // Fire-and-forget public profile sync (opt-in, never blocks commit result)
  if (currentSettings.publicProfileEnabled && owner) {
    syncPublicProfile(owner, repoName).catch((e) => {
      console.error("[RoadmapHub] Public profile sync failed (non-critical):", e);
    });
  }
}

// ========== Notion export handler ==========

async function handleExportNotion(
  _payload: any
): Promise<{ success: boolean; error?: string }> {
  // This is triggered manually from the popup — handled via the inline Notion page creation.
  // For bulk export, we'd iterate the progress store here.
  return { success: true };
}

// ========== Obsidian export handler ==========

async function handleExportObsidian(): Promise<{
  success: boolean;
  markdown?: string;
  error?: string;
}> {
  try {
    const store = await getProgressStore();
    const files = generateObsidianVault(store);
    const markdown = combineVaultForDownload(files);
    return { success: true, markdown };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

// ========== Progress handler ==========

async function handleSyncProgress(payload: {
  slug: string;
  completed: number;
  total: number;
  displayName: string;
}) {
  try {
    await syncProgressFromPage(payload.slug, payload.completed, payload.total, payload.displayName);
    return { success: true };
  } catch (e) {
    return { success: false, error: (e as Error).message };
  }
}

// ========== Topic exists check ==========

async function handleCheckTopicExists(payload: {
  slug: string;
  topicSlug: string;
}): Promise<{ exists: boolean }> {
  try {
    const store = await getProgressStore();

    const totalCommitted = Object.values(store).reduce(
      (sum, r) => sum + (r.committedSlugs?.length || 0),
      0
    );
    if (totalCommitted === 0) {
      handleSyncFromGitHub().catch(console.error);
    }

    const roadmap = store[payload.slug];
    const exists = roadmap?.committedSlugs?.includes(payload.topicSlug) || false;
    return { exists };
  } catch {
    return { exists: false };
  }
}

// ========== GitHub reinstall sync ==========

async function handleSyncFromGitHub(): Promise<{ success: boolean; synced?: number; error?: string }> {
  const { gh_token } = await chrome.storage.local.get("gh_token");
  if (!gh_token) return { success: false, error: "Not connected to GitHub." };

  try {
    const settings = await getSettings();
    const slugMap = await syncCommittedSlugsFromGitHub(gh_token, settings.repoName);
    await rebuildFromGitHub(slugMap);
    const synced = Object.values(slugMap).reduce((s, v) => s + v.length, 0);
    console.log(`[RoadmapHub] Synced ${synced} topics from GitHub.`);
    return { success: true, synced };
  } catch (e) {
    return { success: false, error: (e as Error).message };
  }
}

// ========== Bulk commit handler ==========

async function handleBulkCommit(
  topics: TopicMetadata[],
  sendResponse: (response?: any) => void
): Promise<void> {
  const { gh_token } = await chrome.storage.local.get("gh_token");
  if (!gh_token) {
    sendResponse({ success: false, error: "Not connected to GitHub." });
    return;
  }

  const store = await getProgressStore();
  const settings = await getSettings();
  const result: BulkCommitResult = { committed: 0, skipped: 0, failed: 0, topicNames: [] };

  for (const topic of topics) {
    // Skip already committed topics
    if (store[topic.roadmapSlug]?.committedSlugs?.includes(topic.topicSlug)) {
      result.skipped++;
      continue;
    }

    // Rate limit guard (applied per-topic in bulk)
    const rateCheck = checkRateLimit();
    if (!rateCheck.allowed) {
      console.warn("[RoadmapHub] Bulk commit paused: rate limit reached.");
      result.failed += topics.length - result.committed - result.skipped - result.failed;
      break;
    }

    const markdown = buildMarkdown(
      topic.topicName,
      topic.roadmapDomain,
      topic.roadmapSlug,
      topic.description,
      "",
      "",
      topic.resources,
      []
    );

    const job: CommitJob = {
      id: crypto.randomUUID(),
      topic,
      markdownContent: markdown,
      commitMessage: `learn(${topic.roadmapSlug}): ${topic.topicName}`,
      practiceFiles: [],
      repoName: settings.repoName,
      timestamp: Date.now(),
    };

    try {
      // enqueue() processes one at a time — safe from SHA races
      await commitQueue.enqueue(job);
      await recordCommit(
        topic.roadmapSlug,
        topic.topicSlug,
        topic.topicName,
        `${topic.roadmapSlug}/${topic.topicSlug}.md`,
        topic.roadmapDomain,
        topic.completedTopics,
        topic.totalTopics
      );
      result.committed++;
      result.topicNames.push(topic.topicName);
    } catch (e) {
      console.error(`[RoadmapHub] Bulk commit failed for ${topic.topicName}:`, e);
      result.failed++;
    }
  }

  if (result.committed > 0) {
    await recordCommitForStreak();
    try {
      const fullStore = await getProgressStore();
      const owner = await getOwnerLogin(gh_token);
      await updateReadme(gh_token, owner, fullStore, settings.repoName);
    } catch (e) {
      console.error("[RoadmapHub] README update after bulk commit failed:", e);
    }
  }

  sendResponse({ success: true, result });
}

// ========== Export handler ==========

async function handleExportNotes(): Promise<{ success: boolean; markdown?: string; error?: string }> {
  try {
    const store = await getProgressStore();
    const markdown = generateExportMarkdown(store);
    return { success: true, markdown };
  } catch (e) {
    return { success: false, error: (e as Error).message };
  }
}

// ========== Historical import handler ==========

const IMPORT_PROGRESS_KEY = "historical_import_progress";

async function handleImportHistoricalProgress(
  topics: TopicMetadata[],
  sendResponse: (response?: any) => void
): Promise<void> {
  const { gh_token } = await chrome.storage.local.get("gh_token");
  if (!gh_token) {
    sendResponse({ success: false, error: "Not connected to GitHub." });
    return;
  }

  const settings = await getSettings();
  if (settings.historicalImportDone) {
    sendResponse({ success: false, error: "Historical import already completed." });
    return;
  }

  const store = await getProgressStore();
  const toImport = topics.filter((t) => {
    const committed = store[t.roadmapSlug]?.committedSlugs?.includes(t.topicSlug);
    return !committed;
  });

  if (toImport.length === 0) {
    await saveSettings({ historicalImportDone: true });
    sendResponse({ success: true, committed: 0, skipped: topics.length - toImport.length });
    return;
  }

  // Respond immediately — import continues in background
  sendResponse({
    success: true,
    total: toImport.length,
    message: `Importing ${toImport.length} topics in background…`,
  });

  // Run import as background work
  let committed = 0;
  let failed = 0;

  for (const topic of toImport) {
    const markdown = buildMarkdown(
      topic.topicName,
      topic.roadmapDomain,
      topic.roadmapSlug,
      topic.description,
      "",
      "",
      topic.resources,
      []
    );

    const job: CommitJob = {
      id: crypto.randomUUID(),
      topic,
      markdownContent: markdown,
      commitMessage: `learn(${topic.roadmapSlug}): ${topic.topicName} [historical import]`,
      practiceFiles: [],
      repoName: settings.repoName,
      timestamp: Date.now(),
    };

    try {
      await commitQueue.enqueue(job);
      await recordCommit(
        topic.roadmapSlug,
        topic.topicSlug,
        topic.topicName,
        `${topic.roadmapSlug}/${topic.topicSlug}.md`,
        topic.roadmapDomain,
        topic.completedTopics,
        topic.totalTopics
      );
      committed++;
    } catch (e) {
      console.error(`[RoadmapHub] Historical import failed for ${topic.topicName}:`, e);
      failed++;
    }

    // Report progress to storage so popup can read it
    await chrome.storage.local.set({
      [IMPORT_PROGRESS_KEY]: { committed, failed, total: toImport.length },
    });
  }

  if (committed > 0) {
    await recordCommitForStreak();
    const fullStore = await getProgressStore();
    const owner = await getOwnerLogin(gh_token);
    await updateReadme(gh_token, owner, fullStore, settings.repoName).catch(console.error);
  }

  await saveSettings({ historicalImportDone: true });
  await chrome.storage.local.remove(IMPORT_PROGRESS_KEY);

  console.log(`[RoadmapHub] Historical import complete: ${committed} committed, ${failed} failed.`);
}

// ========== Leech handler ==========

async function handleLeechDetected(card: import("@/lib/spacedRepetition").SpacedRepetitionCard): Promise<void> {
  chrome.notifications.create(`leech-${card.id}-${Date.now()}`, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icons/icon48.png"),
    title: "RoadmapHub — Topic Needs Extra Attention",
    message: `"${card.topicName}" is a difficult card. Open the extension to get a re-explanation and simplified quiz.`,
    priority: 1,
  });

  // Generate a simplified 2-question quiz and store it alongside the leech card
  try {
    const quiz = await generateQuiz(card.topicName, card.roadmapDomain, undefined, undefined, true);
    const { [SR_LEECHES_KEY_REF]: leeches = {} } = await chrome.storage.local.get("roadmaphub_sr_leeches");
    if (leeches[card.id]) {
      leeches[card.id] = { ...leeches[card.id], assistQuiz: quiz };
      await chrome.storage.local.set({ roadmaphub_sr_leeches: leeches });
    }
  } catch (e) {
    console.error("[RoadmapHub] Leech quiz generation failed:", e);
  }
}

const SR_LEECHES_KEY_REF = "roadmaphub_sr_leeches";

// ========== Roadmap changelog detection ==========

async function handleCheckRoadmapUpdates(payload: {
  slug: string;
  currentCount: number;
}): Promise<ChangelogCheckResult> {
  const store = await getProgressStore();
  const previousCount = store[payload.slug]?.total || 0;
  const newTopicsCount = Math.max(0, payload.currentCount - previousCount);

  return {
    slug: payload.slug,
    previousCount,
    currentCount: payload.currentCount,
    hasNewTopics: newTopicsCount > 0,
    newTopicsCount,
  };
}
