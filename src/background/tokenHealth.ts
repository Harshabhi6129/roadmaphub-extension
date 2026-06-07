/**
 * tokenHealth.ts — Proactive OAuth token monitoring.
 *
 * Checks token validity on startup and every 6 hours.
 * Sets a badge + notification when the token is revoked.
 * Clears all warnings after successful re-auth.
 */
import { createOctokit } from "./github";
import { getSettings, saveSettings } from "@/lib/settings";

const HEALTH_ALARM = "token_health_check";
const HEALTH_WARNING_KEY = "token_health_warning";

// ========== Setup ==========

export function setupTokenHealthAlarm(): void {
  // Check every 6 hours
  chrome.alarms.create(HEALTH_ALARM, {
    delayInMinutes: 1,      // First check 1 minute after startup
    periodInMinutes: 360,   // Then every 6 hours
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === HEALTH_ALARM) {
      checkTokenHealth().catch(console.error);
    }
  });
}

// ========== Health check ==========

export async function checkTokenHealth(): Promise<{ healthy: boolean; error?: string }> {
  const { gh_token } = await chrome.storage.local.get("gh_token");
  if (!gh_token) {
    // Not logged in — clear any stale warnings
    await clearHealthWarning();
    return { healthy: false };
  }

  try {
    const octokit = createOctokit(gh_token);
    await octokit.rest.users.getAuthenticated();

    // Token is valid
    await clearHealthWarning();
    await saveSettings({ tokenHealthLastChecked: new Date().toISOString() });

    return { healthy: true };
  } catch (e: any) {
    if (e.status === 401 || e.status === 403) {
      await setHealthWarning();
      return { healthy: false, error: e.status === 401
        ? "GitHub token expired. Please reconnect."
        : "GitHub access was revoked. Please reconnect."
      };
    }
    // Transient error (network, 5xx) — don't set warning
    console.warn("[RoadmapHub] Token health check transient error:", e.message);
    return { healthy: true }; // Assume healthy on transient errors
  }
}

async function setHealthWarning(): Promise<void> {
  await chrome.storage.local.set({ [HEALTH_WARNING_KEY]: true });
  chrome.action.setBadgeText({ text: "!" });
  chrome.action.setBadgeBackgroundColor({ color: "#ef4444" });

  chrome.notifications.create("token-health-warning", {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icons/icon48.png"),
    title: "RoadmapHub — Reconnect Required",
    message: "Your GitHub connection has expired. Click to reconnect and resume auto-committing.",
    priority: 2,
  });
}

export async function clearHealthWarning(): Promise<void> {
  await chrome.storage.local.set({ [HEALTH_WARNING_KEY]: false });
  chrome.action.setBadgeText({ text: "" });
}
