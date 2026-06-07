/**
 * publicProfile.ts — Cloudflare KV public profile sync.
 *
 * Assembles a public profile from local progress + streak data and
 * PUTs it to the Worker's KV store. Opt-in only.
 * Never includes auth tokens or private data.
 */
import { WORKER_BASE_URL, EXTENSION_SECRET, REPO_NAME } from "@/lib/constants";
import { getProgressStore } from "@/lib/progressStore";
import { getStreakData } from "@/lib/streakStore";
import { getSettings } from "@/lib/settings";

export interface PublicProfile {
  username: string;
  totalTopics: number;
  totalRoadmaps: number;
  currentStreak: number;
  longestStreak: number;
  roadmaps: Array<{
    slug: string;
    displayName: string;
    completed: number;
    total: number;
    progressPercent: number;
    lastCommitDate: string;
  }>;
  lastUpdated: string;
  repoUrl: string;
}

export async function syncPublicProfile(username: string, repoName: string = REPO_NAME): Promise<void> {
  if (!username || !WORKER_BASE_URL) return;

  const [store, streak] = await Promise.all([getProgressStore(), getStreakData()]);

  const roadmaps = Object.values(store)
    .filter((r) => r.committedSlugs.length > 0)
    .map((r) => ({
      slug: r.slug,
      displayName: r.displayName,
      completed: r.completed,
      total: r.total,
      progressPercent: r.progressPercent,
      lastCommitDate: r.lastCommitDate,
    }));

  const totalTopics = roadmaps.reduce((s, r) => s + r.completed, 0);

  const profile: PublicProfile = {
    username,
    totalTopics,
    totalRoadmaps: roadmaps.length,
    currentStreak: streak.currentStreak,
    longestStreak: streak.longestStreak,
    roadmaps,
    lastUpdated: new Date().toISOString(),
    repoUrl: `https://github.com/${username}/${repoName}`,
  };

  await fetch(`${WORKER_BASE_URL}/profile`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "X-Extension-Secret": EXTENSION_SECRET,
    },
    body: JSON.stringify(profile),
  });
}

export async function deletePublicProfile(username: string): Promise<void> {
  if (!username || !WORKER_BASE_URL) return;

  await fetch(`${WORKER_BASE_URL}/profile`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      "X-Extension-Secret": EXTENSION_SECRET,
    },
    body: JSON.stringify({ username }),
  });
}
