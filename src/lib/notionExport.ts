/**
 * notionExport.ts — Notion API integration.
 *
 * Creates a Notion page for a committed topic in the user's database.
 * All API calls go directly from the extension to api.notion.com (no proxy).
 * Non-blocking: Notion failures must never undo a GitHub commit.
 */

const NOTION_API = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";

export interface NotionTopicData {
  topicName: string;
  roadmapSlug: string;
  roadmapDomain: string;
  commitUrl: string;
  completedDate: string;
  tags: string[];
}

export interface NotionConnectionResult {
  success: boolean;
  databaseName?: string;
  error?: string;
}

// ========== Connection test ==========

/**
 * Verify the Notion token and database ID.
 * Returns the database name on success so the UI can display it.
 */
export async function testNotionConnection(
  token: string,
  databaseId: string
): Promise<NotionConnectionResult> {
  if (!token || !databaseId) {
    return { success: false, error: "Token and database ID are required." };
  }

  try {
    const resp = await fetch(`${NOTION_API}/databases/${databaseId}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Notion-Version": NOTION_VERSION,
      },
    });

    if (resp.status === 401) {
      return { success: false, error: "Invalid token. Ensure you copied the integration secret correctly." };
    }
    if (resp.status === 403) {
      return { success: false, error: "The integration does not have access to this database. Add it via the database's Share menu." };
    }
    if (resp.status === 404) {
      return { success: false, error: "Database not found. Check your database ID." };
    }
    if (!resp.ok) {
      return { success: false, error: `Notion API error (${resp.status}).` };
    }

    const db = await resp.json() as any;
    const title = db.title?.[0]?.plain_text || "Untitled Database";
    return { success: true, databaseName: title };
  } catch (e: any) {
    return { success: false, error: e.message || "Network error contacting Notion." };
  }
}

// ========== Page creation ==========

/**
 * Create a Notion page for a committed topic.
 * Returns true on success, false on any failure (caller should log but not throw).
 */
export async function createNotionPage(
  token: string,
  databaseId: string,
  data: NotionTopicData
): Promise<boolean> {
  if (!token || !databaseId) return false;

  const body = {
    parent: { database_id: databaseId },
    properties: {
      Name: {
        title: [{ text: { content: data.topicName } }],
      },
      Roadmap: {
        select: { name: data.roadmapDomain },
      },
      Tags: {
        multi_select: data.tags.slice(0, 10).map((tag) => ({ name: tag })),
      },
      "Completed Date": {
        date: { start: data.completedDate },
      },
      "GitHub URL": {
        url: data.commitUrl || null,
      },
      Status: {
        select: { name: "Committed" },
      },
    },
  };

  try {
    const resp = await fetch(`${NOTION_API}/pages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Notion-Version": NOTION_VERSION,
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({})) as any;
      console.error("[RoadmapHub] Notion page creation failed:", err?.message || resp.status);
      return false;
    }

    return true;
  } catch (e: any) {
    console.error("[RoadmapHub] Notion API network error:", e.message);
    return false;
  }
}
