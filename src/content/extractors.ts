import type { TopicMetadata, TopicResource } from "@/lib/types";
import { slugify } from "@/lib/utils";

// ========== URL parsing ==========

export interface RoadmapUrlInfo {
  /** Slug used as GitHub directory name — prefixed with "custom-" for custom roadmaps */
  roadmapSlug: string;
  /** Human-readable name */
  roadmapDomain: string;
  isCustom: boolean;
}

/**
 * Parse the current URL to determine roadmap type and slug.
 *
 * Official roadmaps: /backend, /frontend, /devops, etc.
 * Custom roadmaps:   /r/:slug  or  /r?id=UUID
 */
export function parseRoadmapUrl(): RoadmapUrlInfo {
  const { pathname, search } = window.location;
  const parts = pathname.split("/").filter(Boolean);

  if (parts[0] === "r") {
    // Custom roadmap
    const rawSlug = parts[1] || new URLSearchParams(search).get("id") || "unknown";
    const roadmapSlug = `custom-${slugify(rawSlug)}`;
    const displayName = extractCustomRoadmapTitle() || formatDomain(rawSlug);
    return { roadmapSlug, roadmapDomain: displayName, isCustom: true };
  }

  const rawSlug = parts[0] || "unknown";
  return { roadmapSlug: rawSlug, roadmapDomain: formatDomain(rawSlug), isCustom: false };
}

/** Extract the title from a custom roadmap's <h1>. */
function extractCustomRoadmapTitle(): string {
  const h1 = document.querySelector("h1");
  const text = h1?.textContent?.trim();
  if (text && text.length > 0 && text.length < 100) return text;
  return "";
}

// ========== Topic metadata extraction ==========

/**
 * Extract metadata from the currently open roadmap.sh topic modal.
 */
export function extractTopicMetadata(): TopicMetadata | null {
  const { roadmapSlug, roadmapDomain, isCustom } = parseRoadmapUrl();

  const modal = findTopicModal();
  if (!modal) {
    console.warn("[RoadmapHub] No topic modal found in the DOM.");
    return null;
  }

  const h1 = modal.querySelector("h1");
  const topicName = h1?.textContent?.trim() || "Unknown Topic";

  const paragraphs = modal.querySelectorAll("p, .prose p");
  let description = "";
  for (const p of Array.from(paragraphs)) {
    const text = p.textContent?.trim();
    if (text && text.length > 20 && !text.startsWith("Visit")) {
      description = text;
      break;
    }
  }

  const resources = extractResources(modal);
  const { nodeId, topicSlug: slugFromNode } = getActiveNodeInfo(topicName);
  const topicSlug = slugFromNode || slugify(topicName);
  const progress = scrapedProgress();

  return {
    topicName,
    roadmapSlug,
    roadmapDomain,
    nodeId,
    topicSlug,
    description,
    resources,
    pageUrl: window.location.href,
    totalTopics: progress.total,
    completedTopics: progress.completed,
    progressPercent: progress.percent,
  };
}

/**
 * Extract all completed topics from the current roadmap page for bulk commit.
 */
export function extractAllCompletedTopics(): TopicMetadata[] {
  const { roadmapSlug, roadmapDomain } = parseRoadmapUrl();
  const progress = scrapedProgress();
  const topics: TopicMetadata[] = [];
  const seen = new Set<string>();

  // Strategy 1: SVG nodes with explicit done attribute
  const doneNodes = document.querySelectorAll(
    'g[data-node-id][data-done="true"], g[data-node-id][data-status="done"], g[data-node-id].done'
  );

  for (const node of Array.from(doneNodes)) {
    const nodeId = node.getAttribute("data-node-id") || "";
    const title = node.getAttribute("data-title") || node.getAttribute("title") || "";
    if (!title || seen.has(nodeId)) continue;
    seen.add(nodeId);

    const topicSlug = slugify(title);
    topics.push({
      topicName: title,
      roadmapSlug,
      roadmapDomain,
      nodeId,
      topicSlug,
      description: "",
      resources: [],
      pageUrl: window.location.href,
      totalTopics: progress.total,
      completedTopics: progress.completed,
      progressPercent: progress.percent,
    });
  }

  // Strategy 2: Green-filled SVG nodes
  if (topics.length === 0) {
    const allNodes = document.querySelectorAll("g[data-node-id]");
    for (const node of Array.from(allNodes)) {
      const nodeEl = node as SVGElement;
      const nodeId = nodeEl.getAttribute("data-node-id") || "";
      const title =
        nodeEl.getAttribute("data-title") ||
        nodeEl.getAttribute("title") ||
        nodeEl.querySelector("text")?.textContent?.trim() ||
        "";
      if (!title || seen.has(nodeId)) continue;

      const shapes = nodeEl.querySelectorAll("rect, path, circle");
      let isDone = false;
      for (const shape of Array.from(shapes)) {
        const fill = shape.getAttribute("fill") || "";
        const style = (shape as HTMLElement).style?.fill || "";
        const color = fill || style;
        if (
          color.startsWith("#5b") ||
          color.startsWith("#4c") ||
          color === "green" ||
          color.includes("rgb(91") ||
          color.includes("rgb(76")
        ) {
          isDone = true;
          break;
        }
      }

      if (!isDone) continue;
      seen.add(nodeId);
      topics.push({
        topicName: title,
        roadmapSlug,
        roadmapDomain,
        nodeId,
        topicSlug: slugify(title),
        description: "",
        resources: [],
        pageUrl: window.location.href,
        totalTopics: progress.total,
        completedTopics: progress.completed,
        progressPercent: progress.percent,
      });
    }
  }

  return topics;
}

// ========== Internal helpers ==========

function findTopicModal(): Element | null {
  const testIdModal = document.querySelector(
    '[data-testid="topic-detail"], [data-testid="resource-modal"]'
  );
  if (testIdModal) return testIdModal;

  const fixedSidePanel = document.querySelector("div.fixed.top-0.right-0");
  if (fixedSidePanel && fixedSidePanel.querySelector("h1")) {
    const text = fixedSidePanel.textContent?.toLowerCase() || "";
    if (text.includes("completed") || text.includes("resources") || text.includes("visit")) {
      return fixedSidePanel;
    }
  }

  const modals = document.querySelectorAll(
    '[role="dialog"], [aria-modal="true"], div.fixed.inset-0'
  );
  for (const modal of Array.from(modals)) {
    const hasHeader = modal.querySelector("h1");
    const text = modal.textContent?.toLowerCase() || "";
    const isTopicLike =
      text.includes("completed") ||
      text.includes("mark as done") ||
      text.includes("resources");
    if (hasHeader && isTopicLike) {
      const style = window.getComputedStyle(modal);
      if (style.display !== "none" && style.visibility !== "hidden") return modal;
    }
  }

  return null;
}

function extractResources(modal: Element): TopicResource[] {
  const resources: TopicResource[] = [];
  const seenUrls = new Set<string>();

  for (const link of Array.from(modal.querySelectorAll("a[href]"))) {
    const anchor = link as HTMLAnchorElement;
    const href = anchor.href;

    if (
      !href ||
      href.startsWith("javascript:") ||
      href.includes("roadmap.sh/signup") ||
      seenUrls.has(href)
    ) {
      continue;
    }

    const badge = anchor.querySelector("span, .badge");
    const badgeText = badge?.textContent?.trim().toLowerCase() || "";
    const fullText = anchor.textContent?.trim().toLowerCase() || "";

    let type = "article";
    if (
      badgeText.includes("video") ||
      fullText.includes("video:") ||
      href.includes("youtube.com") ||
      href.includes("youtu.be")
    ) type = "video";
    else if (
      badgeText.includes("course") ||
      href.includes("udemy.com") ||
      href.includes("coursera.org")
    ) type = "course";
    else if (badgeText.includes("official") || badgeText.includes("docs")) type = "official";
    else if (badgeText.includes("book") || fullText.includes("book:")) type = "book";

    let title = anchor.innerText.trim();
    if (badge?.textContent) title = title.replace(badge.textContent, "").trim();
    title = title.replace(/^(video|article|course|official|book):\s*/i, "");

    if (title && href) {
      seenUrls.add(href);
      resources.push({ type, title, url: href });
    }
  }

  return resources;
}

function getActiveNodeInfo(topicTitle: string): { nodeId: string; topicSlug: string } {
  const nodes = document.querySelectorAll("g[data-node-id]");
  for (const node of Array.from(nodes)) {
    const nodeTitle = node.getAttribute("data-title") || "";
    if (nodeTitle.toLowerCase() === topicTitle.toLowerCase()) {
      return {
        nodeId: node.getAttribute("data-node-id") || "",
        topicSlug: slugify(nodeTitle),
      };
    }
  }
  return { nodeId: "", topicSlug: slugify(topicTitle) };
}

export function scrapedProgress(): { completed: number; total: number; percent: number } {
  const bodyText = document.body.innerText;
  // Case-insensitive: matches "X of Y Done", "X of Y done", etc.
  const match = bodyText.match(/(\d+)\s+of\s+(\d+)\s+Done/i);

  if (match) {
    const completed = parseInt(match[1], 10);
    const total = parseInt(match[2], 10);
    if (!isNaN(completed) && !isNaN(total) && total > 0) {
      return {
        completed,
        total,
        percent: Math.round((completed / total) * 100),
      };
    }
  }

  // SVG fallback
  const topics = document.querySelectorAll('g[data-node-id][data-type="topic"]').length;
  const subtopics = document.querySelectorAll('g[data-node-id][data-type="subtopic"]').length;
  const total = topics + subtopics;
  return { completed: 0, total, percent: 0 };
}

function formatDomain(slug: string): string {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
