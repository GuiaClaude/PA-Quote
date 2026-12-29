export interface Topic { name: string; also: string[]; refs: string[] }

/** A small curated index: references only, the text always comes from the chosen translation. */
const topics: Topic[] = [
  { name: "Anxiety", also: ["worry", "anxious", "stress"], refs: ["Philippians 4:6-7", "1 Peter 5:7", "Matthew 6:25-34", "Psalm 94:19", "Isaiah 41:10"] },
  { name: "Comfort", also: ["grief", "sorrow", "mourning"], refs: ["2 Corinthians 1:3-4", "Psalm 34:18", "Matthew 5:4", "Psalm 23:4", "Revelation 21:4"] },
  { name: "Courage", also: ["bravery", "strength"], refs: ["Joshua 1:9", "Psalm 27:1", "Deuteronomy 31:6", "2 Timothy 1:7", "Isaiah 40:31"] },
  { name: "Faith", also: ["belief", "believing"], refs: ["Hebrews 11:1", "Romans 10:17", "Ephesians 2:8-9", "James 2:17", "Mark 11:22-24"] },
  { name: "Family", also: ["parents", "children"], refs: ["Ephesians 6:1-4", "Joshua 24:15", "Proverbs 22:6", "Psalm 127:3", "Colossians 3:18-21"] },
  { name: "Fear", also: ["afraid"], refs: ["Isaiah 41:10", "Psalm 56:3", "2 Timothy 1:7", "1 John 4:18", "Psalm 27:1"] },
  { name: "Forgiveness", also: ["forgive", "forgiving"], refs: ["Ephesians 4:32", "1 John 1:9", "Colossians 3:13", "Matthew 6:14-15", "Psalm 103:12"] },
  { name: "Friendship", also: ["friends", "friend"], refs: ["Proverbs 17:17", "John 15:13", "Proverbs 27:17", "Ecclesiastes 4:9-10"] },
  { name: "Grace", also: [], refs: ["Ephesians 2:8-9", "2 Corinthians 12:9", "Romans 3:23-24", "Titus 2:11", "Hebrews 4:16"] },
  { name: "Gratitude", also: ["thankfulness", "thanksgiving", "thankful"], refs: ["1 Thessalonians 5:18", "Psalm 100:4", "Colossians 3:15-17", "Psalm 107:1", "James 1:17"] },
  { name: "Guidance", also: ["direction", "decisions"], refs: ["Proverbs 3:5-6", "Psalm 119:105", "James 1:5", "Psalm 32:8", "Isaiah 30:21"] },
  { name: "Healing", also: ["health", "sickness"], refs: ["Psalm 147:3", "James 5:14-16", "Isaiah 53:5", "Jeremiah 17:14", "Psalm 103:2-3"] },
  { name: "Holy Spirit", also: ["spirit"], refs: ["John 14:26", "Acts 1:8", "Romans 8:26", "Galatians 5:22-23", "1 Corinthians 6:19"] },
  { name: "Hope", also: [], refs: ["Romans 15:13", "Jeremiah 29:11", "Lamentations 3:22-24", "Hebrews 6:19", "Romans 5:3-5"] },
  { name: "Humility", also: ["pride", "humble"], refs: ["Philippians 2:3-4", "James 4:10", "Micah 6:8", "Proverbs 11:2", "1 Peter 5:6"] },
  { name: "Joy", also: ["happiness", "rejoice"], refs: ["Nehemiah 8:10", "Psalm 16:11", "Philippians 4:4", "John 15:11", "James 1:2-3"] },
  { name: "Love", also: [], refs: ["1 Corinthians 13:4-7", "John 3:16", "1 John 4:7-8", "Romans 5:8", "John 13:34-35"] },
  { name: "Marriage", also: ["husband", "wife"], refs: ["Genesis 2:24", "Ephesians 5:25-33", "Colossians 3:14", "Hebrews 13:4"] },
  { name: "Money", also: ["finances", "wealth", "giving"], refs: ["Matthew 6:19-21", "1 Timothy 6:10", "Hebrews 13:5", "2 Corinthians 9:7", "Philippians 4:19"] },
  { name: "Patience", also: ["waiting", "perseverance"], refs: ["Psalm 27:14", "Romans 12:12", "Galatians 6:9", "James 5:7-8", "Isaiah 40:31"] },
  { name: "Peace", also: ["rest"], refs: ["John 14:27", "Philippians 4:6-7", "Isaiah 26:3", "Matthew 11:28-30", "Colossians 3:15"] },
  { name: "Prayer", also: ["praying", "pray"], refs: ["Matthew 6:9-13", "1 Thessalonians 5:16-18", "Philippians 4:6", "James 5:16", "1 John 5:14"] },
  { name: "Salvation", also: ["saved", "gospel"], refs: ["John 3:16-17", "Romans 10:9-10", "Ephesians 2:8-9", "Acts 4:12", "Romans 6:23"] },
  { name: "Temptation", also: ["sin"], refs: ["1 Corinthians 10:13", "James 1:13-15", "Matthew 26:41", "Hebrews 4:15-16", "Psalm 119:11"] },
  { name: "Trust", also: ["trusting"], refs: ["Proverbs 3:5-6", "Psalm 56:3-4", "Isaiah 26:3-4", "Psalm 37:5", "Jeremiah 17:7-8"] },
  { name: "Wisdom", also: ["understanding"], refs: ["James 1:5", "Proverbs 9:10", "Proverbs 2:6", "Colossians 3:16", "James 3:17"] },
  { name: "Work", also: ["career", "job"], refs: ["Colossians 3:23-24", "Proverbs 16:3", "Ecclesiastes 9:10", "1 Corinthians 15:58"] },
];
export default topics;
