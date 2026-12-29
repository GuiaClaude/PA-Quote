import type { JSONContent } from "@tiptap/react";

/** One pen stroke. Points are [x, y, pressure] in the page's own units. */
export interface Stroke {
  t: "pen" | "marker";
  c: string;
  s: number;
  p: number[][];
}
/** Handwriting for one writing area. `w` is the layout width it was drawn at. */
export interface Ink {
  w: number;
  strokes: Stroke[];
}
/** A writing area holds typed text and handwriting together. */
export interface Section {
  doc?: JSONContent;
  ink?: Ink;
  /** Extra blank lines the person added. */
  lines?: number;
}
export type Sections = Record<string, Section>;

export interface PassageFields {
  book_id: string | null;
  chapter: number | null;
  verse_start: number | null;
  verse_end: number | null;
  translation_id: string | null;
}

export interface SyncMeta {
  id: string;
  created_at: string;
  client_updated_at: string;
  /** Server revision this copy is based on; 0 = never uploaded. */
  rev: number;
}

export interface EntryBase extends SyncMeta {
  title: string;
  entry_date: string;
  sections: Sections;
  search_text: string;
}

export type JournalKind = "note" | "testimony" | "growth_plan" | "commitment" | "faith_reflection";
export type PrayerStatus = "ongoing" | "waiting" | "answered" | "archived";
export type HighlightColor = "sky" | "gold" | "mint" | "rose" | "lilac";

export interface Tables {
  profiles: SyncMeta & {
    display_name: string; avatar: string; preferred_translation: string; timezone: string;
    ai_consent: boolean; ai_history: boolean;
  };
  notification_preferences: SyncMeta & {
    enabled: boolean; devotional_time: string; bible_reading: boolean; prayer: boolean;
    memorization: boolean; weekly_reflection: boolean; weekly_day: number; unfinished_entries: boolean;
  };
  prayer_requests: SyncMeta & PassageFields & {
    title: string; description: string; person: string; category: string; status: PrayerStatus;
    requested_on: string; learning: string;
  };
  prayer_updates: SyncMeta & { prayer_id: string; noted_on: string; body: string };
  answered_prayers: SyncMeta & { prayer_id: string; answered_on: string; outcome: string; testimony: string };
  plan_enrollments: SyncMeta & { plan_id: string; started_on: string; completed_on: string | null; active: boolean };
  plan_progress: SyncMeta & {
    enrollment_id: string; day: number; read_at: string | null; soap_at: string | null; prayed_at: string | null;
  };
  journal_entries: EntryBase & PassageFields & { kind: JournalKind };
  soap_reflections: EntryBase & PassageFields & {
    finished: boolean; enrollment_id: string | null; plan_day: number | null; prayer_id: string | null;
  };
  gratitude_entries: EntryBase & { items: string[] };
  weekly_reflections: EntryBase & { week_start: string };
  monthly_reflections: EntryBase & { month_start: string };
  scripture_bookmarks: SyncMeta & { book_id: string; chapter: number; verse: number; translation_id: string | null };
  scripture_highlights: SyncMeta & { book_id: string; chapter: number; verse: number; color: HighlightColor };
  scripture_notes: SyncMeta & { book_id: string; chapter: number; verse_start: number; verse_end: number; body: string };
  reading_progress: SyncMeta & {
    book_id: string; chapter: number; last_verse: number; translation_id: string | null;
    last_read_at: string; completed_at: string | null;
  };
  memory_verses: SyncMeta & {
    book_id: string; chapter: number; verse_start: number; verse_end: number; translation_id: string | null;
    verse_text: string; meaning: string; application: string; category: string; memorized_at: string | null;
  };
  memory_practices: SyncMeta & { verse_id: string; practiced_on: string };
  user_attachments: SyncMeta & {
    parent_table: EntryTable; parent_id: string; name: string; mime: string; size: number; path: string;
  };
}

export type TableName = keyof Tables;
export type EntryTable =
  | "journal_entries" | "soap_reflections" | "gratitude_entries" | "weekly_reflections" | "monthly_reflections";

/** Parents come before children: this is also the upload order. */
export const TABLES: TableName[] = [
  "profiles", "notification_preferences", "prayer_requests", "prayer_updates", "answered_prayers",
  "plan_enrollments", "plan_progress", "journal_entries", "soap_reflections", "gratitude_entries",
  "weekly_reflections", "monthly_reflections", "scripture_bookmarks", "scripture_highlights", "scripture_notes",
  "reading_progress", "memory_verses", "memory_practices", "user_attachments",
];

/**
 * When the same field was changed on two devices, writing in these tables is
 * never dropped: the older version is kept as a separate copy.
 */
export const KEEP_COPY: ReadonlySet<TableName> = new Set<TableName>([
  "journal_entries", "soap_reflections", "gratitude_entries", "weekly_reflections", "monthly_reflections",
  "prayer_requests", "scripture_notes",
]);

export const ENTRY_TABLES: EntryTable[] = [
  "soap_reflections", "journal_entries", "gratitude_entries", "weekly_reflections", "monthly_reflections",
];

/** Bookkeeping that stays on this device. */
export interface LocalFields {
  _dirty: 0 | 1;
  /** Bumped on each local edit, to notice edits made while an upload is running. */
  _v: number;
  /** Bumped when another device's version replaces this one, so open editors reload. */
  _ext: number;
  /** Last version agreed with the server; the common ancestor for merging. */
  _base?: Record<string, unknown>;
  /** Why the server refused this row, if it did. */
  _error?: string;
}
export type Local<T extends TableName> = Tables[T] & LocalFields;
