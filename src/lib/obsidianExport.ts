/**
 * obsidianExport.ts — Obsidian-compatible markdown vault generator.
 *
 * Generates files with YAML frontmatter and [[wikilinks]] for vault navigation.
 * Primary output: a single .md file (downloaded via Blob).
 * If File System Access API is available, offers writing directly to a folder.
 */
import type { ProgressStore } from "./progressStore";

interface ObsidianFile {
  path: string;
  content: string;
}

// ========== YAML frontmatter ==========

function buildFrontmatter(fields: Record<string, string | string[]>): string {
  const lines = ["---"];
  for (const [key, val] of Object.entries(fields)) {
    if (Array.isArray(val)) {
      lines.push(`${key}:`);
      val.forEach((v) => lines.push(`  - ${v}`));
    } else {
      lines.push(`${key}: ${JSON.stringify(val)}`);
    }
  }
  lines.push("---");
  return lines.join("\n");
}

// ========== Topic file ==========

function buildTopicFile(
  topicSlug: string,
  topicName: string,
  roadmapSlug: string,
  roadmapDisplayName: string,
  completedDate: string,
  siblingTopics: string[]
): ObsidianFile {
  const frontmatter = buildFrontmatter({
    title: topicName,
    roadmap: roadmapDisplayName,
    roadmap_slug: roadmapSlug,
    completed: completedDate,
    tags: ["learning", roadmapSlug],
    source: `https://roadmap.sh/${roadmapSlug}`,
  });

  const relatedLinks = siblingTopics
    .filter((s) => s !== topicSlug)
    .slice(0, 5)
    .map((s) => {
      const name = s.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
      return `- [[${roadmapDisplayName}/${name}]]`;
    })
    .join("\n");

  const content = [
    frontmatter,
    "",
    `# ${topicName}`,
    "",
    `> Part of the [${roadmapDisplayName} roadmap](https://roadmap.sh/${roadmapSlug})`,
    "",
    "## Notes",
    "",
    "_Add your notes here._",
    "",
    relatedLinks ? `## Related Topics\n\n${relatedLinks}` : "",
    "",
    `[[${roadmapDisplayName}/Index]]`,
  ].filter(Boolean).join("\n");

  const fileName = topicSlug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  return { path: `${roadmapDisplayName}/${fileName}.md`, content };
}

// ========== Index file ==========

function buildIndexFile(
  roadmapSlug: string,
  roadmapDisplayName: string,
  topicSlugs: string[],
  completed: number,
  total: number
): ObsidianFile {
  const frontmatter = buildFrontmatter({
    title: `${roadmapDisplayName} — Index`,
    roadmap_slug: roadmapSlug,
    tags: ["roadmap-index", roadmapSlug],
  });

  const links = topicSlugs.map((s) => {
    const name = s.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
    return `- [[${roadmapDisplayName}/${name}]]`;
  });

  const content = [
    frontmatter,
    "",
    `# ${roadmapDisplayName}`,
    "",
    `**Progress:** ${completed}/${total} topics (${total > 0 ? Math.round((completed / total) * 100) : 0}%)`,
    "",
    "## Committed Topics",
    "",
    ...links,
  ].join("\n");

  return { path: `${roadmapDisplayName}/Index.md`, content };
}

// ========== Full vault generation ==========

export function generateObsidianVault(store: ProgressStore): ObsidianFile[] {
  const files: ObsidianFile[] = [];
  const today = new Intl.DateTimeFormat("en-CA").format(new Date());

  for (const [slug, roadmap] of Object.entries(store)) {
    if (roadmap.committedSlugs.length === 0) continue;

    const displayName = roadmap.displayName;
    const topicSlugs = roadmap.committedSlugs;

    // Index file
    files.push(buildIndexFile(slug, displayName, topicSlugs, roadmap.completed, roadmap.total));

    // Individual topic files
    for (const topicSlug of topicSlugs) {
      const topicName = topicSlug
        .split("-")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");

      files.push(buildTopicFile(topicSlug, topicName, slug, displayName, roadmap.lastCommitDate || today, topicSlugs));
    }
  }

  return files;
}

/**
 * Combine all vault files into a single downloadable .md file.
 * Each section is delimited by its path as a heading.
 */
export function combineVaultForDownload(files: ObsidianFile[]): string {
  const today = new Intl.DateTimeFormat("en-CA").format(new Date());
  const header = `# RoadmapHub — Obsidian Vault Export\n\n> Generated: ${today} | ${files.length} files\n\n---\n\n`;

  const sections = files.map((f) => `## ${f.path}\n\n${f.content}`);
  return header + sections.join("\n\n---\n\n");
}

/**
 * Try to write files directly to a user-selected folder via File System Access API.
 * Falls back gracefully if the API is not available.
 * Returns true if successful, false to signal that caller should use download fallback.
 */
export async function writeVaultToFolder(files: ObsidianFile[]): Promise<boolean> {
  if (!("showDirectoryPicker" in window)) return false;

  try {
    const dirHandle = await (window as any).showDirectoryPicker({ mode: "readwrite" });

    for (const file of files) {
      const parts = file.path.split("/");
      let currentDir = dirHandle;

      // Create subdirectories as needed
      for (const part of parts.slice(0, -1)) {
        currentDir = await currentDir.getDirectoryHandle(part, { create: true });
      }

      const fileName = parts[parts.length - 1];
      const fileHandle = await currentDir.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(file.content);
      await writable.close();
    }

    return true;
  } catch (e: any) {
    // User cancelled or API error — fall through to download
    if (e.name !== "AbortError") {
      console.error("[RoadmapHub] Obsidian folder write failed:", e.message);
    }
    return false;
  }
}
