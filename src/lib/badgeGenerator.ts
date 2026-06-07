/**
 * badgeGenerator.ts — Dynamic SVG badge URL builder.
 *
 * Builds shields.io-compatible badge URLs and Worker badge endpoint URLs.
 * This module makes NO HTTP requests — it only constructs parameterized URL strings.
 */

import { WORKER_BASE_URL } from "./constants";
import type { ProgressStore } from "./progressStore";

// ========== Shields.io badge URLs (static, per-roadmap) ==========

/**
 * Build a shields.io progress badge URL for a single roadmap.
 * Color: red (0-24), orange (25-49), yellow (50-74), green (75-100).
 */
export function progressBadgeUrl(roadmapSlug: string, displayName: string, pct: number): string {
  const color = pct >= 75 ? "22c55e" : pct >= 50 ? "eab308" : pct >= 25 ? "f97316" : "ef4444";
  const label = encodeURIComponent(displayName);
  const message = encodeURIComponent(`${pct}% complete`);
  return `https://img.shields.io/badge/${label}-${message}-${color}?style=flat-square`;
}

// ========== Worker-hosted dynamic badge URLs (read from KV on each request) ==========

/**
 * URL for the streak badge SVG served by the Cloudflare Worker.
 * The Worker reads from KV on each request — no stale cache beyond 5 minutes.
 */
export function streakBadgeUrl(username: string): string {
  return `${WORKER_BASE_URL}/badge/${encodeURIComponent(username)}/streak`;
}

/**
 * URL for the topics-committed badge SVG served by the Cloudflare Worker.
 */
export function topicsBadgeUrl(username: string): string {
  return `${WORKER_BASE_URL}/badge/${encodeURIComponent(username)}/topics`;
}

// ========== README badge section ==========

/**
 * Build the complete badge section markdown to embed above the dashboard.
 * Delimited by HTML comment markers so future updates can replace it correctly.
 */
export function buildReadmeBadgeSection(
  username: string,
  store: ProgressStore
): string {
  const slugs = Object.keys(store).filter((k) => store[k].total > 0);

  let out = "<!-- ROADMAPHUB:BADGES:START -->\n\n<div align=\"center\">\n\n";

  if (username) {
    out += `[![Streak](${streakBadgeUrl(username)})](https://github.com/${username})\n`;
    out += `[![Topics](${topicsBadgeUrl(username)})](https://github.com/${username})\n\n`;
  }

  for (const slug of slugs) {
    const r = store[slug];
    out += `![${r.displayName}](${progressBadgeUrl(slug, r.displayName, r.progressPercent)})\n`;
  }

  out += "\n</div>\n\n<!-- ROADMAPHUB:BADGES:END -->";
  return out;
}
