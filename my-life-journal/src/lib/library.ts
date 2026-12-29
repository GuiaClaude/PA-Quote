import { typeOf, type EntryType } from "./content/templates";
import { ENTRY_TABLES, type EntryBase, type EntryTable, type JournalKind, type PassageFields } from "./db/types";
import type { JournalDB } from "./db/local";

export type LibraryRow = EntryBase & Partial<PassageFields> & { kind?: JournalKind; items?: string[]; finished?: boolean };
export interface LibraryItem { type: EntryType; table: EntryTable; row: LibraryRow }
/** Every journal page, newest first. */
export async function allPages(db: JournalDB): Promise<LibraryItem[]> {
  const lists = await Promise.all(ENTRY_TABLES.map(async (t) => ((await db.table(t).toArray()) as LibraryRow[]).map((row) => ({ type: typeOf(t, row), table: t, row }))));
  return lists.flat().sort(newest);
}
export const newest = (a: LibraryItem, b: LibraryItem) => b.row.entry_date.localeCompare(a.row.entry_date) || b.row.created_at.localeCompare(a.row.created_at);
/** The person's words without the title and reference that search_text starts with. */
export const snippet = (r: LibraryRow) => {
  const lines = r.search_text.split("\n").filter(Boolean);
  if (lines[0] === r.title.trim()) lines.shift();
  return lines.join("  ").slice(0, 220);
};
