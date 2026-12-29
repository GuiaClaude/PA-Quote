import type { EntryTable, JournalKind, Sections } from "@/lib/db/types";

export interface TemplateSection {
  key: string;
  label: string;
  prompts: string[];
  /** Starting height in notebook lines. */
  lines: number;
}
export type EntryType = "soap" | "gratitude" | "weekly" | "monthly" | JournalKind;
export interface Template {
  type: EntryType;
  table: EntryTable;
  label: string;
  plural: string;
  intro: string;
  sections: TemplateSection[];
  /** Whether a Bible passage can be attached to the page. */
  passage?: boolean;
}

const s = (key: string, label: string, lines: number, ...prompts: string[]): TemplateSection => ({ key, label, lines, prompts });

/**
 * Every journal page is described here. To add a journal template, add an entry
 * (and its kind to the journal_entries check constraint); the editor, library,
 * search, sync and PDF export pick it up.
 */
export const TEMPLATES: Record<EntryType, Template> = {
  soap: {
    type: "soap", table: "soap_reflections", label: "Daily Devotional", plural: "Daily Devotional Entries", passage: true,
    intro: "Read slowly, then work through the four SOAP prompts. There is no right length.",
    sections: [
      s("scripture", "Scripture", 3, "Which verses stand out to you? Write what you notice."),
      s("observation", "Observation", 5, "What is happening in this passage?", "What does it reveal about God’s character?", "What lesson can I learn from this Scripture?"),
      s("application", "Application", 5, "How does this passage relate to my life?", "What attitude, habit, or behavior should I change?", "What practical action can I take today?"),
      s("prayer", "Prayer", 5, "Respond to God honestly. Give thanks, ask for help, confess, and surrender your concerns."),
      s("commitment", "Today’s Commitment", 2, "One practical action I intend to take."),
      s("remember", "Scripture to Remember", 2, "A verse to carry with me."),
    ],
  },
  note: {
    type: "note", table: "journal_entries", label: "Bible Study Note", plural: "Bible Study Notes", passage: true,
    intro: "An open page for sermon notes, questions, cross-references, study insights, or anything you want to remember.",
    sections: [s("body", "Notes", 14, "Start writing…")],
  },
  gratitude: {
    type: "gratitude", table: "gratitude_entries", label: "Gratitude", plural: "Gratitude Entries",
    intro: "Pause and name the good things in your life, including ordinary moments, people, provision, and encouragement.",
    sections: [s("blessing", "A blessing I want to remember", 4, "What made me grateful today?", "Where did I experience God’s goodness?", "Who encouraged me today?", "What blessing do I want to remember?")],
  },
  weekly: {
    type: "weekly", table: "weekly_reflections", label: "Weekly Reflection", plural: "Weekly Reflections",
    intro: "Look back over the past week. There is no need to judge your progress. Notice what you learned and where you were encouraged.",
    sections: [
      s("scripture", "What Scripture stood out this week?", 4), s("character", "What did I learn about God’s character?", 4),
      s("prayers", "What prayers do I want to revisit?", 4), s("applied", "How did I apply God’s Word?", 4),
      s("challenges", "What challenges did I experience?", 4), s("next", "What do I want to improve next week?", 4),
    ],
  },
  monthly: {
    type: "monthly", table: "monthly_reflections", label: "Monthly Review", plural: "Monthly Reflections",
    intro: "Take time to look back over the month without rushing. Growth may appear in your understanding, habits, relationships, or decisions.",
    sections: [
      s("progress", "My progress this month", 4), s("lessons", "Meaningful lessons", 4),
      s("prayers", "Prayer developments", 4), s("testimony", "My personal testimony", 6), s("next", "My intention for the coming month", 3),
    ],
  },
  testimony: {
    type: "testimony", table: "journal_entries", label: "Personal Testimony", plural: "Personal Testimonies",
    intro: "Write what you experienced, learned, or want to remember from this season. It can be a few sentences or longer. Be honest and specific.",
    sections: [s("body", "My testimony", 12, "What happened, and what did I learn about God?")],
  },
  growth_plan: {
    type: "growth_plan", table: "journal_entries", label: "My Spiritual Growth Plan", plural: "Growth Plans",
    intro: "Set a gentle direction for the next 30 days. Keep your goals specific, realistic, and rooted in your desire to know God more deeply.",
    sections: [
      s("time", "My preferred devotional time and place", 2), s("grow", "What I hope to grow in during these 30 days", 3),
      s("habit", "A habit I would like to build", 3), s("person", "A person I would like to pray for", 2), s("truth", "A Bible truth I want to remember", 2),
    ],
  },
  commitment: {
    type: "commitment", table: "journal_entries", label: "My 30-Day Commitment", plural: "Commitments",
    intro: "I am choosing to make room for God in my everyday life. Spiritual growth is a journey of grace, learning, and faithful practice. When I miss a day, I will begin again without giving up.",
    sections: [s("commitment", "My personal commitment", 5), s("verse", "A verse I want to carry into this journey", 2)],
  },
  faith_reflection: {
    type: "faith_reflection", table: "journal_entries", label: "My 30-Day Faith Reflection", plural: "30-Day Reflections",
    intro: "You have reached the end of the 30-day reading path. Take time to look back without rushing.",
    sections: [
      s("discover", "What did I discover about God during these 30 days?", 4), s("impact", "Which Scripture or lesson had the greatest impact on me?", 4),
      s("change", "What change have I noticed in my prayer life or daily habits?", 4), s("continue", "What do I want to continue practicing?", 3),
      s("next", "What is my next step in growing with God?", 3),
    ],
  },
};

export const typeOf = (table: EntryTable, row: { kind?: JournalKind }): EntryType =>
  table === "journal_entries" ? row.kind! : (Object.values(TEMPLATES).find((t) => t.table === table)!.type);
export const entryHref = (type: EntryType, id: string) => `/journal/entry?type=${type}&id=${id}`;

type Doc = { type?: string; text?: string; content?: Doc[] };
export function docText(d?: Doc): string {
  if (!d) return "";
  if (d.type === "text") return d.text ?? "";
  if (d.type === "hardBreak") return "\n";
  const inner = (d.content ?? []).map(docText).join("");
  return ["paragraph", "heading"].includes(d.type ?? "") ? `${inner}\n` : inner;
}
export const sectionsText = (x: Sections) => Object.values(x).map((v) => docText(v.doc as Doc)).join("\n").replace(/\n{2,}/g, "\n").trim();
export const hasContent = (x: Sections) => Object.values(x).some((v) => docText(v.doc as Doc).trim() || v.ink?.strokes.length);
