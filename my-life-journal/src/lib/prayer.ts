import type { PrayerStatus } from "@/lib/db/types";
export const PRAYER_CATEGORIES: Record<string, string> = {
  personal_growth: "Personal Growth", family: "Family", health: "Health", relationships: "Relationships",
  financial: "Financial Needs", career: "Career and Business", church: "Church and Ministry", other: "Other",
};
export const PRAYER_STATUS: Record<PrayerStatus, string> = { ongoing: "Ongoing", waiting: "Waiting", answered: "Answered", archived: "Archived" };
export const VERSE_CATEGORIES = ["Faith", "Love", "Hope", "Wisdom", "Courage", "Forgiveness", "Peace", "Gratitude"];
