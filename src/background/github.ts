import { Octokit } from "@octokit/rest";
import { throttling } from "@octokit/plugin-throttling";
import { retry } from "@octokit/plugin-retry";
import { REPO_NAME, GITHUB_ERRORS } from "@/lib/constants";
import type { ProgressStore } from "@/lib/progressStore";

// ========== Octokit factory ==========

const OctokitWithPlugins = Octokit.plugin(throttling, retry);

type OctokitInstance = InstanceType<typeof OctokitWithPlugins>;

/**
 * Create a resilient Octokit instance with throttling and retry plugins.
 * All GitHub API calls in this codebase MUST go through this factory.
 */
export function createOctokit(token: string): OctokitInstance {
  return new OctokitWithPlugins({
    auth: token,
    throttle: {
      onRateLimit: (retryAfter: number, _options: object, _octokit: Octokit, retryCount: number) => {
        console.warn(`[RoadmapHub] Primary rate limit — waiting ${retryAfter}s (retry #${retryCount + 1})`);
        return retryCount < 1;
      },
      onSecondaryRateLimit: (retryAfter: number, _options: object) => {
        const wait = Math.max(65, retryAfter);
        console.warn(`[RoadmapHub] Secondary rate limit (abuse detection) — ${wait}s backoff enforced`);
        return true;
      },
    },
    retry: {
      doNotRetry: [401, 403, 404, 409, 422],
    },
  } as any);
}

// ========== Encoding helpers ==========

export function encodeUTF8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeUTF8(base64: string): string {
  const binary = atob(base64.replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

// ========== GitHub error translation ==========

export function translateGitHubError(e: unknown): string {
  const err = e as { status?: number; message?: string };
  if (err.status && GITHUB_ERRORS[err.status]) {
    return GITHUB_ERRORS[err.status];
  }
  if (err.message?.includes("rate limit")) {
    return GITHUB_ERRORS[403];
  }
  if (err.message?.includes("Bad credentials") || err.message?.includes("Unauthorized")) {
    return GITHUB_ERRORS[401];
  }
  return err.message || "An unexpected GitHub error occurred. Please try again.";
}

// ========== Low-level file operations ==========

/**
 * Fetch the current SHA for a file. Returns null if the file doesn't exist.
 * Throws for non-404 errors so callers can handle them appropriately.
 */
export async function fetchFileSHA(
  token: string,
  owner: string,
  repo: string,
  path: string
): Promise<string | null> {
  const octokit = createOctokit(token);
  try {
    const { data } = await octokit.rest.repos.getContent({ owner, repo, path });
    if (Array.isArray(data)) return null; // directory
    return 'sha' in data ? data.sha : null;
  } catch (e: any) {
    if (e.status === 404) return null;
    throw e;
  }
}

/**
 * Write a UTF-8 text file to GitHub. Handles create and update (via sha).
 * Returns the html_url of the committed file.
 */
export async function putFile(
  token: string,
  owner: string,
  repo: string,
  path: string,
  message: string,
  textContent: string,
  sha?: string | null
): Promise<string> {
  const octokit = createOctokit(token);
  const { data } = await octokit.request(
    "PUT /repos/{owner}/{repo}/contents/{path+}",
    {
      owner,
      repo,
      path,
      message,
      content: encodeUTF8(textContent),
      ...(sha ? { sha } : {}),
    }
  );
  return (data as any).content?.html_url || "";
}

/**
 * Write a pre-encoded base64 file to GitHub (e.g., binary practice files).
 */
export async function putBase64File(
  token: string,
  owner: string,
  repo: string,
  path: string,
  message: string,
  base64Content: string,
  sha?: string | null
): Promise<void> {
  const octokit = createOctokit(token);
  await octokit.request(
    "PUT /repos/{owner}/{repo}/contents/{path+}",
    {
      owner,
      repo,
      path,
      message,
      content: base64Content,
      ...(sha ? { sha } : {}),
    }
  );
}

// ========== Owner login ==========

/**
 * Return the authenticated user's GitHub login.
 * Uses cached value from storage; refreshes if not present.
 */
export async function getOwnerLogin(token: string): Promise<string> {
  const { gh_username } = await chrome.storage.local.get("gh_username");
  if (gh_username) return gh_username;

  const octokit = createOctokit(token);
  const { data: user } = await octokit.rest.users.getAuthenticated();
  await chrome.storage.local.set({ gh_username: user.login });
  return user.login;
}

// ========== Repo management ==========

async function isRepoConfirmed(): Promise<boolean> {
  const r = await chrome.storage.local.get("repo_confirmed");
  return !!r.repo_confirmed;
}

async function markRepoConfirmed(): Promise<void> {
  await chrome.storage.local.set({ repo_confirmed: true });
}

export async function ensureRepo(token: string): Promise<string> {
  if (await isRepoConfirmed()) return "";

  const octokit = createOctokit(token);
  const { data: user } = await octokit.rest.users.getAuthenticated();
  const login = user.login;
  await chrome.storage.local.set({ gh_username: login });

  const repoName = REPO_NAME;

  try {
    await octokit.rest.repos.get({ owner: login, repo: repoName });
    await markRepoConfirmed();
  } catch (e: unknown) {
    const err = e as { status?: number };
    if (err.status === 404) {
      const defaultReadme =
        `# 🗺️ Dev Learning Log\n\n` +
        `> Automatically tracked by [RoadmapHub](https://github.com/Harshabhi6129/roadmaphub-extension)  \n` +
        `> Every topic I complete on [roadmap.sh](https://roadmap.sh) gets committed here automatically.\n\n` +
        `<!-- ROADMAPHUB:BADGES:START -->\n<!-- ROADMAPHUB:BADGES:END -->\n\n` +
        `<!-- ROADMAPHUB:DASHBOARD:START -->\n<!-- ROADMAPHUB:DASHBOARD:END -->\n\n` +
        `---\n\n## 📖 Topics by Roadmap\n\n` +
        `_Learning notes will appear here organized by roadmap domain as you commit topics._\n\n`;

      await octokit.rest.repos.createForAuthenticatedUser({
        name: repoName,
        description: "My developer learning journal — auto-generated by RoadmapHub 🚀",
        private: false,
        auto_init: false,
      });
      await new Promise((r) => setTimeout(r, 1000));
      await octokit.request("PUT /repos/{owner}/{repo}/contents/{path+}", {
        owner: login,
        repo: repoName,
        path: "README.md",
        message: "init: create dev-learning-log with RoadmapHub",
        content: encodeUTF8(defaultReadme),
      });
      await markRepoConfirmed();
    } else if (err.status !== 422) {
      throw e;
    }
  }

  return `https://github.com/${login}/${repoName}`;
}

// ========== README dashboard ==========

export async function updateReadme(
  token: string,
  login: string,
  progressStore: ProgressStore,
  repoName: string = REPO_NAME
): Promise<void> {
  const octokit = createOctokit(token);
  let currentSHA: string | null = null;
  let currentContent = "";

  try {
    const { data } = await octokit.rest.repos.getContent({
      owner: login,
      repo: repoName,
      path: "README.md",
    });
    if (!Array.isArray(data) && 'sha' in data) {
      currentSHA = data.sha;
      currentContent = decodeUTF8((data as any).content || "");
    }
  } catch (e: any) {
    if (e.status !== 404) {
      console.error("[RoadmapHub] Failed to fetch README:", translateGitHubError(e));
    }
    return;
  }

  if (!currentSHA) return;

  const BADGE_REGEX =
    /<!-- ROADMAPHUB:BADGES:START -->[\s\S]*?<!-- ROADMAPHUB:BADGES:END -->/;
  const DASHBOARD_REGEX =
    /<!-- ROADMAPHUB:DASHBOARD:START -->[\s\S]*?<!-- ROADMAPHUB:DASHBOARD:END -->/;

  const newBadgeSection = buildBadgeSection(progressStore);
  const newDashboard = buildDashboard(progressStore);

  let updatedContent = currentContent;

  if (BADGE_REGEX.test(updatedContent)) {
    updatedContent = updatedContent.replace(BADGE_REGEX, newBadgeSection);
  }
  if (DASHBOARD_REGEX.test(updatedContent)) {
    updatedContent = updatedContent.replace(DASHBOARD_REGEX, newDashboard);
  } else {
    const firstHeadingEnd = updatedContent.indexOf("\n", updatedContent.search(/^#\s/m));
    if (firstHeadingEnd !== -1) {
      updatedContent =
        updatedContent.slice(0, firstHeadingEnd + 1) +
        "\n" + newDashboard + "\n\n" +
        updatedContent.slice(firstHeadingEnd + 1);
    } else {
      updatedContent = newDashboard + "\n\n" + updatedContent;
    }
  }

  try {
    await octokit.request("PUT /repos/{owner}/{repo}/contents/{path+}", {
      owner: login,
      repo: repoName,
      path: "README.md",
      message: "docs: update dashboard stats across all roadmaps",
      content: encodeUTF8(updatedContent),
      sha: currentSHA,
    });
  } catch (e: any) {
    if (e.status === 404) await chrome.storage.local.remove("repo_confirmed");
    console.error("[RoadmapHub] Failed to update README dashboard:", translateGitHubError(e));
  }
}

// ========== Reinstall sync ==========

export async function syncCommittedSlugsFromGitHub(
  token: string,
  repoName: string = REPO_NAME
): Promise<Record<string, string[]>> {
  const octokit = createOctokit(token);

  const { data: user } = await octokit.rest.users.getAuthenticated();
  const login = user.login;
  await chrome.storage.local.set({ gh_username: login });

  try {
    const { data: tree } = await octokit.rest.git.getTree({
      owner: login,
      repo: repoName,
      tree_sha: "HEAD",
      recursive: "1",
    });

    const result: Record<string, string[]> = {};

    for (const item of tree.tree) {
      if (!item.path || item.type !== "blob") continue;

      // Official: "roadmap/topic.md"
      const officialMatch = item.path.match(/^([^/]+)\/([^/]+)\.md$/);
      if (officialMatch) {
        const [, roadmapSlug, topicSlug] = officialMatch;
        if (topicSlug.toLowerCase() === "readme") continue;
        if (!result[roadmapSlug]) result[roadmapSlug] = [];
        result[roadmapSlug].push(topicSlug);
        continue;
      }

      // Custom: "custom/{slug}/{topicSlug}.md"
      const customMatch = item.path.match(/^custom\/([^/]+)\/([^/]+)\.md$/);
      if (customMatch) {
        const [, rawSlug, topicSlug] = customMatch;
        if (topicSlug.toLowerCase() === "readme") continue;
        const roadmapSlug = `custom-${rawSlug}`;
        if (!result[roadmapSlug]) result[roadmapSlug] = [];
        result[roadmapSlug].push(topicSlug);
      }
    }

    return result;
  } catch (e: any) {
    if (e.status === 404) return {};
    throw new Error(translateGitHubError(e));
  }
}

// ========== Badge section builder ==========

function buildBadgeSection(store: ProgressStore): string {
  const slugs = Object.keys(store).filter((k) => store[k].total > 0);
  if (slugs.length === 0) {
    return "<!-- ROADMAPHUB:BADGES:START -->\n<!-- ROADMAPHUB:BADGES:END -->";
  }

  let out = "<!-- ROADMAPHUB:BADGES:START -->\n\n";
  out += `<div align="center">\n\n`;
  for (const slug of slugs) {
    const r = store[slug];
    const pct = r.progressPercent;
    const color = pct >= 75 ? "22c55e" : pct >= 50 ? "eab308" : pct >= 25 ? "f97316" : "ef4444";
    const label = encodeURIComponent(`${r.displayName}: ${pct}% complete`);
    out += `![${r.displayName}](https://img.shields.io/badge/${encodeURIComponent(r.displayName)}-${pct}%25_complete-${color}?style=flat-square)\n`;
  }
  out += `\n</div>\n\n<!-- ROADMAPHUB:BADGES:END -->`;
  return out;
}

// ========== Dashboard builder ==========

function buildDashboard(store: ProgressStore): string {
  const slugs = Object.keys(store)
    .filter((k) => store[k].total > 0)
    .sort((a, b) => store[b].progressPercent - store[a].progressPercent);

  if (slugs.length === 0) {
    return "<!-- ROADMAPHUB:DASHBOARD:START -->\n<!-- ROADMAPHUB:DASHBOARD:END -->";
  }

  const totalCompleted = slugs.reduce((s, k) => s + store[k].completed, 0);
  const totalTopics = slugs.reduce((s, k) => s + store[k].total, 0);
  const overallPct = totalTopics > 0
    ? Math.min(100, Math.round((totalCompleted / totalTopics) * 100))
    : 0;
  const today = new Date().toISOString().split("T")[0];
  const unslugify = (slug: string) =>
    slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

  let out = `<!-- ROADMAPHUB:DASHBOARD:START -->\n\n`;
  out += `## 📊 Progress Dashboard\n\n`;
  out += `> Tracked by [RoadmapHub](https://github.com/Harshabhi6129/roadmaphub-extension) &nbsp;·&nbsp; Last updated: \`${today}\`\n\n`;
  out += `<div align="center">\n\n`;
  out += `**Overall Progress across all roadmaps**\n\n`;
  out += `![Overall Progress](${getBarUrl(overallPct, `Overall ${overallPct}%`)})\n\n`;
  out += `| 📚 Roadmaps | ✅ Completed | 🎯 Total | 📈 Overall |\n`;
  out += `|:-----------:|:------------:|:--------:|:----------:|\n`;
  out += `| **${slugs.length}** | **${totalCompleted}** | **${totalTopics}** | **${overallPct}%** |\n\n`;
  out += `</div>\n\n---\n\n`;

  slugs.forEach((slug, idx) => {
    const r = store[slug];
    const emoji = getRoadmapEmoji(slug);
    const pct = r.progressPercent;

    out += `### ${emoji} ${r.displayName} — ${pct}% complete\n`;
    out += `![Progress](${getBarUrl(pct, `${pct}%`)})\n\n`;
    out += `<details>\n`;
    out += `<summary>✅ ${r.completed} topics completed — click to expand</summary>\n\n`;
    out += `| Topic | Committed |\n`;
    out += `|-------|-----------|\n`;
    r.committedSlugs.forEach((topicSlug) => {
      out += `| [${unslugify(topicSlug)}](${slug}/${topicSlug}.md) | ${r.lastCommitDate} |\n`;
    });
    out += `\n</details>\n\n`;
    if (idx < slugs.length - 1) out += `---\n\n`;
  });

  out += `<!-- ROADMAPHUB:DASHBOARD:END -->`;
  return out;
}

function getBarUrl(pct: number, label: string): string {
  const encoded = encodeURIComponent(label);
  if (pct < 25) return `https://geps.dev/progress/${pct}?dangerColor=ef4444&barColor=ef4444&label=${encoded}`;
  if (pct < 50) return `https://geps.dev/progress/${pct}?barColor=f97316&label=${encoded}`;
  if (pct < 75) return `https://geps.dev/progress/${pct}?barColor=eab308&label=${encoded}`;
  return `https://geps.dev/progress/${pct}?barColor=22c55e&label=${encoded}`;
}

function getRoadmapEmoji(slug: string): string {
  const map: Record<string, string> = {
    backend: "⚙️", frontend: "🎨", devops: "🚀", "full-stack": "🌐",
    react: "⚛️", nodejs: "💚", "node.js": "💚", python: "🐍",
    java: "☕", docker: "🐳", kubernetes: "☸️", aws: "☁️",
    linux: "🐧", javascript: "🟨", typescript: "🔷", golang: "🐹",
    rust: "🦀", sql: "🗄️", mongodb: "🍃", "postgresql-dba": "🐘",
    redis: "🔴", "cyber-security": "🔒", "machine-learning": "🤖",
    "ai-engineer": "🧠", "system-design": "🏗️", "computer-science": "💻",
    angular: "🔴", vue: "💚", nextjs: "▲", flutter: "💙",
    android: "🤖", ios: "🍎", "swift-ui": "🍎", kotlin: "🟣",
    "spring-boot": "🌿", django: "🟩", laravel: "🔴", php: "🐘",
    graphql: "🩷", terraform: "🟪", cloudflare: "🟠",
    blockchain: "⛓️", "game-developer": "🎮", "ux-design": "🎭",
    "ai-agents": "🤖", "prompt-engineering": "✨",
  };
  return map[slug] || "📘";
}
