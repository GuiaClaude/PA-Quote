export interface PlanDay {
  day: number;
  book_id: string;
  chapter: number;
  theme: string;
}
export interface ReadingPlan {
  id: string;
  slug: string;
  title: string;
  description: string;
  days: PlanDay[];
}

const D = `JHN 1 Knowing Jesus|JHN 3 Being Born Again|JHN 4 Worship and Faith|JHN 6 Jesus, the Bread of Life|JHN 8 Walking in Truth|JHN 10 Knowing the Good Shepherd|JHN 14 Trusting Jesus|JHN 15 Abiding in Christ|JHN 16 The Holy Spirit|JHN 17 The Prayer of Jesus|PSA 23 Trusting God’s Guidance|PSA 27 Courage Over Fear|PSA 46 Finding Peace in God|PSA 91 God’s Protection|PRO 3 Trust and Wisdom|PRO 4 Guarding Your Heart|MAT 5 The Beatitudes|MAT 6 Prayer and Priorities|MAT 7 Building on God’s Word|ROM 8 Life in the Spirit|ROM 12 Living as a Christian|1CO 13 The Meaning of Love|GAL 5 The Fruit of the Spirit|EPH 4 Growing in Christian Character|PHP 4 Peace and Contentment|COL 3 A Christ-Centered Life|JAS 1 Faith Through Challenges|JAS 2 Faith Expressed Through Action|1PE 5 Trusting God Through Difficulties|MAT 28 Living Out the Great Commission`;

/** The plan shipped with the app, so it works before the first sync. Mirrored in the seed migration. */
export const DEFAULT_PLAN: ReadingPlan = {
  id: "a30d0000-0000-4000-8000-000000000001",
  slug: "30-day-beginner",
  title: "30-Day Bible Reading Plan",
  description:
    "Read the passage at a comfortable pace. The theme is a guide for reflection, not a replacement for reading the full passage in context.",
  days: D.split("|").map((s, i) => {
    const m = s.match(/^(\S+) (\d+) (.+)$/)!;
    return { day: i + 1, book_id: m[1], chapter: Number(m[2]), theme: m[3] };
  }),
};
