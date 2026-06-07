/**
 * commitQueue.ts — SHA-Aware Serial Commit Queue
 *
 * Enforces a strict one-write-at-a-time mutex for all GitHub file writes.
 * Fetches a fresh SHA immediately before every PUT — never reuses a stale SHA.
 * Handles 409 conflicts with a single retry and network errors with persistent queuing.
 */
import type { TopicMetadata, PracticeFile } from "@/lib/types";
import {
  ensureRepo,
  getOwnerLogin,
  fetchFileSHA,
  putFile,
  putBase64File,
  translateGitHubError,
} from "./github";
import { getSettings } from "@/lib/settings";

// ========== Public Types ==========

export interface CommitJob {
  id: string;
  topic: TopicMetadata;
  markdownContent: string;
  commitMessage: string;
  practiceFiles: PracticeFile[];
  repoName: string;
  timestamp: number;
}

export interface CommitResult {
  success: boolean;
  url?: string;
  queued?: boolean;
  error?: string;
}

export interface QueueStatus {
  pendingCount: number;
  activeJobId: string | null;
  permanentFailures: PermanentFailure[];
  lastSuccessTimestamp: number;
  lastSuccessTopicName: string;
}

interface PermanentFailure {
  id: string;
  topicName: string;
  error: string;
  failedAt: number;
}

interface LastSuccess {
  timestamp: number;
  topicName: string;
}

// ========== Storage keys ==========

const STORAGE = {
  offlineQueue: "commit_queue",
  failures: "commit_queue_failures",
  lastSuccess: "commit_queue_last_success",
} as const;

// ========== In-memory queue state ==========
// Safe to hold in-memory because enqueue() is always called from an open
// message handler, which keeps the service worker alive until the promise resolves.

type QueueEntry = {
  job: CommitJob;
  resolve: (result: CommitResult) => void;
  reject: (error: Error) => void;
};

const memoryQueue: QueueEntry[] = [];
let isProcessing = false;
let activeJobId: string | null = null;

// ========== Public API ==========

/**
 * Add a commit job to the serial queue.
 * Returns a Promise that resolves when this specific job completes.
 */
export function enqueue(job: CommitJob): Promise<CommitResult> {
  return new Promise<CommitResult>((resolve, reject) => {
    memoryQueue.push({ job, resolve, reject });
    if (!isProcessing) {
      processNext();
    }
  });
}

/**
 * Return current queue state. Async because failures are stored in chrome.storage.
 */
export async function getStatus(): Promise<QueueStatus> {
  const [failuresResult, lastSuccessResult, offlineResult] = await Promise.all([
    chrome.storage.local.get(STORAGE.failures),
    chrome.storage.local.get(STORAGE.lastSuccess),
    chrome.storage.local.get(STORAGE.offlineQueue),
  ]);

  const failures: PermanentFailure[] = failuresResult[STORAGE.failures] || [];
  const lastSuccess: LastSuccess | null = lastSuccessResult[STORAGE.lastSuccess] || null;
  const offlineQueue: unknown[] = offlineResult[STORAGE.offlineQueue] || [];

  return {
    pendingCount: memoryQueue.length + offlineQueue.length,
    activeJobId,
    permanentFailures: failures,
    lastSuccessTimestamp: lastSuccess?.timestamp || 0,
    lastSuccessTopicName: lastSuccess?.topicName || "",
  };
}

/**
 * Process all items in the persistent offline queue immediately.
 * Called when network is restored or user clicks "Force Sync".
 */
export async function flush(): Promise<void> {
  const { [STORAGE.offlineQueue]: stored } = await chrome.storage.local.get(STORAGE.offlineQueue);
  const items: Array<{ id: string; payload: any; markdown: string; timestamp: number }> =
    stored || [];

  if (items.length === 0) return;

  // Take ownership: clear persistent queue before processing to avoid double-processing
  await chrome.storage.local.set({ [STORAGE.offlineQueue]: [] });

  const settings = await getSettings();

  for (const item of items) {
    const job: CommitJob = {
      id: item.id,
      topic: item.payload.topic,
      markdownContent: item.markdown,
      commitMessage: item.payload.commitMessage || `learn(${item.payload.topic.roadmapSlug}): ${item.payload.topic.topicName}`,
      practiceFiles: item.payload.practiceFiles || [],
      repoName: settings.repoName,
      timestamp: item.timestamp,
    };

    try {
      await enqueue(job);
    } catch (e) {
      console.error(`[RoadmapHub] Failed to process offline queue item ${job.id}:`, e);
    }
  }
}

/**
 * Dismiss a permanent failure by id.
 */
export async function dismissFailure(id: string): Promise<void> {
  const { [STORAGE.failures]: failures = [] } = await chrome.storage.local.get(STORAGE.failures);
  await chrome.storage.local.set({
    [STORAGE.failures]: (failures as PermanentFailure[]).filter((f) => f.id !== id),
  });
}

// ========== Internal processing ==========

function processNext(): void {
  if (memoryQueue.length === 0) {
    isProcessing = false;
    activeJobId = null;
    return;
  }

  isProcessing = true;
  const entry = memoryQueue.shift()!;
  activeJobId = entry.job.id;

  processJob(entry.job)
    .then((result) => {
      entry.resolve(result);
    })
    .catch((err: Error) => {
      entry.reject(err);
    })
    .finally(() => {
      activeJobId = null;
      processNext();
    });
}

async function processJob(job: CommitJob): Promise<CommitResult> {
  const { gh_token } = await chrome.storage.local.get("gh_token");
  if (!gh_token) {
    throw new Error("Not connected to GitHub. Please sign in via the extension popup.");
  }

  try {
    await ensureRepo(gh_token);
  } catch (e: any) {
    // Repo creation failure is non-fatal if repo already exists
    if (e.status !== 422) throw new Error(translateGitHubError(e));
  }

  const owner = await getOwnerLogin(gh_token);
  const domainSlug = job.topic.roadmapSlug;
  const topicSlug = job.topic.topicSlug;
  // Custom roadmaps commit to custom/{slug}/{topicSlug}.md to avoid namespace collision
  const notePath = domainSlug.startsWith("custom-")
    ? `custom/${domainSlug.replace(/^custom-/, "")}/${topicSlug}.md`
    : `${domainSlug}/${topicSlug}.md`;

  // Attempt the commit with one retry on 409
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) {
      await sleep(2000); // Wait before retry to allow remote to settle
    }

    // Always fetch a fresh SHA — never reuse from memory
    let sha: string | null;
    try {
      sha = await fetchFileSHA(gh_token, owner, job.repoName, notePath);
    } catch (shaErr: any) {
      if (isNetworkError(shaErr)) {
        return persistAndQueue(job);
      }
      throw new Error(translateGitHubError(shaErr));
    }

    try {
      const url = await putFile(
        gh_token,
        owner,
        job.repoName,
        notePath,
        job.commitMessage,
        job.markdownContent,
        sha
      );

      // Commit practice files in parallel — they have unique paths, no SHA conflict
      if (job.practiceFiles.length > 0) {
        const practiceBase = domainSlug.startsWith("custom-")
          ? `custom/${domainSlug.replace(/^custom-/, "")}/${topicSlug}-practice`
          : `${domainSlug}/${topicSlug}-practice`;
        await Promise.all(
          job.practiceFiles.map(async (file) => {
            const practicePath = `${practiceBase}/${file.name}`;
            const practiceSHA = await fetchFileSHA(gh_token, owner, job.repoName, practicePath);
            await putBase64File(
              gh_token,
              owner,
              job.repoName,
              practicePath,
              `practice(${domainSlug}): ${file.name} — ${job.topic.topicName}`,
              file.content,
              practiceSHA
            );
          })
        );
      }

      await chrome.storage.local.set({
        [STORAGE.lastSuccess]: { timestamp: Date.now(), topicName: job.topic.topicName },
      });

      return { success: true, url };

    } catch (e: any) {
      if (e.status === 409 && attempt < 1) {
        // SHA conflict on first attempt: retry with a fresh SHA fetch next iteration
        console.warn(`[RoadmapHub] SHA conflict on "${job.topic.topicName}", retrying with fresh SHA…`);
        continue;
      }

      if (isNetworkError(e)) {
        return persistAndQueue(job);
      }

      // Permanent failure after all retries
      const errMsg = translateGitHubError(e);
      await recordPermanentFailure(job, errMsg);
      sendFailureNotification(job.topic.topicName, errMsg);
      throw new Error(errMsg);
    }
  }

  // Both attempts failed (409 persisted after retry)
  const errMsg = "Conflict: the file was modified externally. Please try committing again.";
  await recordPermanentFailure(job, errMsg);
  sendFailureNotification(job.topic.topicName, errMsg);
  throw new Error(errMsg);
}

// ========== Helpers ==========

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function isNetworkError(e: any): boolean {
  return (
    e instanceof TypeError ||
    !e.status || // No HTTP status code = network-level failure
    e.message?.includes("Failed to fetch") ||
    e.message?.includes("Load failed") ||
    e.message?.includes("network")
  );
}

async function persistAndQueue(job: CommitJob): Promise<CommitResult> {
  // Convert CommitJob back to the offline queue format (compatible with queue.ts)
  const { [STORAGE.offlineQueue]: existing = [] } = await chrome.storage.local.get(
    STORAGE.offlineQueue
  );
  await chrome.storage.local.set({
    [STORAGE.offlineQueue]: [
      { id: job.id, payload: { topic: job.topic, commitMessage: job.commitMessage, practiceFiles: job.practiceFiles }, markdown: job.markdownContent, timestamp: job.timestamp, retries: 0 },
      ...existing, // Push to front so it's the next item flushed
    ],
  });

  // Schedule retry alarm
  chrome.alarms.create("process_queue", { delayInMinutes: 0.5 });

  console.log(`[RoadmapHub] Network error — "${job.topic.topicName}" queued for offline retry`);
  return { success: true, url: "", queued: true };
}

async function recordPermanentFailure(job: CommitJob, error: string): Promise<void> {
  const { [STORAGE.failures]: existing = [] } = await chrome.storage.local.get(STORAGE.failures);
  const failures = existing as PermanentFailure[];
  // Cap at 20 permanent failures to prevent unbounded growth
  const updated = [
    { id: job.id, topicName: job.topic.topicName, error, failedAt: Date.now() },
    ...failures,
  ].slice(0, 20);
  await chrome.storage.local.set({ [STORAGE.failures]: updated });
}

function sendFailureNotification(topicName: string, error: string): void {
  chrome.notifications.create(`commit-fail-${Date.now()}`, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icons/icon48.png"),
    title: "RoadmapHub — Commit Failed",
    message: `Could not commit "${topicName}": ${error}`,
    priority: 1,
  });
}
