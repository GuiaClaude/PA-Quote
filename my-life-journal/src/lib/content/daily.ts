import { parseReference } from "@/lib/bible/reference";

const VERSES = `Lamentations 3:22-23|Psalm 118:24|Philippians 4:6-7|Isaiah 41:10|Proverbs 3:5-6|Psalm 46:10|Matthew 11:28|Romans 8:28|Joshua 1:9|Psalm 23:1-3|2 Corinthians 12:9|John 14:27|Psalm 119:105|Galatians 5:22-23|1 Peter 5:7|Romans 15:13|Hebrews 11:1|Micah 6:8|Psalm 34:8|John 15:5|Colossians 3:15|James 1:5|Psalm 27:1|Ephesians 2:8-9|Isaiah 40:31|Matthew 6:33|1 John 4:19|Psalm 103:2-4|Romans 12:2|Zephaniah 3:17|1 Thessalonians 5:16-18|Psalm 16:11|2 Timothy 1:7|John 8:12|Psalm 121:1-2|Colossians 3:23|Hebrews 4:16|Psalm 51:10|Jeremiah 29:11|John 3:16`;
export const VERSE_REFS = VERSES.split("|");
export const REFLECTIONS = [
  "Where might you slow down today and notice God’s presence?",
  "What is one thing you can place in God’s hands this morning?",
  "Who around you could use a kind word today?",
  "What did you learn recently about God that you want to remember?",
  "Is there someone you could forgive, or ask to forgive you?",
  "What ordinary gift did you almost overlook yesterday?",
  "What would it look like to trust God with your next decision?",
  "Which fruit of the Spirit would you like to practice today?",
  "What worry could become a prayer?",
  "How did God show you kindness this week?",
  "What truth from Scripture do you need to hear today?",
  "Where could you serve quietly, without being noticed?",
  "What are you waiting for, and how can you wait with hope?",
  "What would you like to thank God for before the day ends?",
];
const dayNumber = (day: string) => Math.floor(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8)) / 86_400_000);
export const verseOfDay = (day: string) => parseReference(VERSE_REFS[dayNumber(day) % VERSE_REFS.length])!;
export const reflectionOfDay = (day: string) => REFLECTIONS[dayNumber(day) % REFLECTIONS.length];
