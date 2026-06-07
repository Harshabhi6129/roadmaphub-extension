import { flush as flushCommitQueue } from "./commitQueue";

export function setupAlarms() {
  chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === "process_queue" || alarm.name === "periodic_process") {
      await processOfflineQueue();
    }
  });

  // Regular check every 30 minutes for offline queue
  chrome.alarms.create("periodic_process", { periodInMinutes: 30 });
}

async function processOfflineQueue() {
  const { commit_queue = [] } = await chrome.storage.local.get("commit_queue");
  if (commit_queue.length === 0) return;

  const { gh_token } = await chrome.storage.local.get("gh_token");
  if (!gh_token) {
    console.debug("[RoadmapHub] Queue flush skipped: no GitHub token.");
    return;
  }

  console.log(`[RoadmapHub] Flushing offline queue (${commit_queue.length} items)…`);

  try {
    // commitQueue.flush() reads the persistent queue, re-enqueues each item serially,
    // and handles all retry/failure logic in one place.
    await flushCommitQueue();
  } catch (e) {
    console.error("[RoadmapHub] Queue flush failed:", e);
  }
}
