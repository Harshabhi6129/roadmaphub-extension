import { MSG } from "./constants";
import type { ExtensionSettings } from "./settings";

/** Shared types used across content, background, and popup scripts */

export interface TopicResource {
  /** e.g. "article", "video", "course", "official", "book" */
  type: string;
  title: string;
  url: string;
}

export interface TopicMetadata {
  topicName: string;
  roadmapSlug: string;
  roadmapDomain: string;
  nodeId: string;
  topicSlug: string;
  description: string;
  resources: TopicResource[];
  pageUrl: string;
  totalTopics: number;
  completedTopics: number;
  progressPercent: number;
}

export interface LearningCommitPayload {
  topic: TopicMetadata;
  notes: string;
  code: string;
  tags: string[];
  commitMessage: string;
  practiceFiles: PracticeFile[];
}

export interface PracticeFile {
  name: string;
  /** base64 encoded content */
  content: string;
}

export interface AIEnhanceRequest {
  topicName: string;
  roadmapDomain: string;
  description: string;
  notes: string;
}

export interface AIEnhanceResponse {
  summary: string;
  keyConcepts: string[];
  tags: string[];
}

export interface AuthStatus {
  isLoggedIn: boolean;
  username?: string;
  avatarUrl?: string;
}

export interface BulkCommitResult {
  committed: number;
  skipped: number;
  failed: number;
  topicNames: string[];
}

export interface ChangelogCheckResult {
  slug: string;
  previousCount: number;
  currentCount: number;
  hasNewTopics: boolean;
  newTopicsCount: number;
}

export interface CommitQueueStatus {
  pendingCount: number;
  activeJobId: string | null;
  permanentFailures: Array<{
    id: string;
    topicName: string;
    error: string;
    failedAt: number;
  }>;
  lastSuccessTimestamp: number;
  lastSuccessTopicName: string;
}

/**
 * Type-safe message union for chrome.runtime messaging
 */
export type TypedExtensionMessage =
  | { type: typeof MSG.GET_AUTH_STATUS; payload?: never }
  | { type: typeof MSG.LOGIN_GITHUB; payload?: never }
  | { type: typeof MSG.LOGOUT_GITHUB; payload?: never }
  | { type: typeof MSG.AI_ENHANCE; payload: AIEnhanceRequest }
  | { type: typeof MSG.COMMIT_LEARNING; payload: LearningCommitPayload }
  | { type: typeof MSG.SYNC_PROGRESS; payload: { slug: string; completed: number; total: number; displayName: string } }
  | { type: typeof MSG.CHECK_TOPIC_EXISTS; payload: { slug: string; topicSlug: string } }
  | { type: typeof MSG.SYNC_FROM_GITHUB; payload?: never }
  | { type: typeof MSG.BULK_COMMIT; payload: { topics: TopicMetadata[] } }
  | { type: typeof MSG.GET_SETTINGS; payload?: never }
  | { type: typeof MSG.SAVE_SETTINGS; payload: Partial<ExtensionSettings> }
  | { type: typeof MSG.GET_STREAK; payload?: never }
  | { type: typeof MSG.EXPORT_NOTES; payload?: never }
  | { type: typeof MSG.CHECK_ROADMAP_UPDATES; payload: { slug: string; currentCount: number } }
  | { type: typeof MSG.SYNC_PUBLIC_PROFILE; payload?: never }
  | { type: typeof MSG.GET_DUE_REVIEWS; payload?: never }
  | { type: typeof MSG.RECORD_REVIEW; payload: { cardId: string; quality: number } }
  | { type: typeof MSG.GENERATE_QUIZ; payload: { topicName: string; roadmapDomain: string; summary?: string; keyConcepts?: string[] } }
  | { type: typeof MSG.EXPORT_NOTION; payload?: never }
  | { type: typeof MSG.EXPORT_OBSIDIAN; payload?: never }
  | { type: typeof MSG.GET_SHARE_CONTENT; payload: { topic: TopicMetadata; commitUrl: string; progressPercent: number } }
  | { type: typeof MSG.CHECK_TOKEN_HEALTH; payload?: never }
  | { type: typeof MSG.FORCE_SYNC_REPO; payload?: never }
  | { type: typeof MSG.GET_COMMIT_QUEUE_STATUS; payload?: never }
  | { type: typeof MSG.IMPORT_HISTORICAL_PROGRESS; payload: { topics: TopicMetadata[] } };

/** Re-export for convenience */
export type { ExtensionSettings };
