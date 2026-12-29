type Row = Record<string, unknown>;

/** JSON with sorted keys, so Postgres' jsonb key order does not look like a change. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v).sort().filter((k) => (v as Row)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((v as Row)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}
const isTime = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d\d-\d\dT\d\d:/.test(s);
export function same(a: unknown, b: unknown): boolean {
  if (isTime(a) && isTime(b)) return Date.parse(a) === Date.parse(b);
  return stable(a) === stable(b);
}

const META = new Set(["id", "user_id", "rev", "created_at", "client_updated_at", "server_updated_at"]);
/** Derived from other fields, so a difference here alone is never a conflict. */
const DERIVED = new Set(["search_text"]);

export const dataFields = (r: Row) => Object.keys(r).filter((k) => !META.has(k) && !k.startsWith("_"));

export interface Merge {
  merged: Row;
  /** Fields changed on both sides to different values. The newer side is in `merged`. */
  conflicts: string[];
}

/**
 * Three-way merge. Each field, and each writing area inside `sections`, is
 * decided on its own, so an Observation typed on a phone and a Prayer typed on
 * a laptop both survive.
 */
export function merge3(base: Row | undefined, local: Row, server: Row): Merge {
  const localNewer = Date.parse(String(local.client_updated_at)) > Date.parse(String(server.client_updated_at));
  const conflicts: string[] = [];
  const pick = (b: unknown, l: unknown, s: unknown, name: string) => {
    if (same(l, s)) return s;
    if (base && same(l, b)) return s;
    if (base && same(s, b)) return l;
    if (!DERIVED.has(name)) conflicts.push(name);
    return localNewer ? l : s;
  };
  const merged: Row = { ...server };
  for (const f of new Set([...dataFields(local), ...dataFields(server)])) {
    if (f === "sections") {
      const b = (base?.sections ?? {}) as Row, l = (local.sections ?? {}) as Row, s = (server.sections ?? {}) as Row;
      const out: Row = {};
      for (const k of new Set([...Object.keys(l), ...Object.keys(s)])) {
        const v = pick(b[k], l[k], s[k], `sections.${k}`);
        if (v !== undefined) out[k] = v;
      }
      merged.sections = out;
    } else merged[f] = pick(base?.[f], local[f], server[f], f);
  }
  return { merged, conflicts };
}
