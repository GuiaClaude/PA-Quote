import { create, stableId, update, upsert, type JournalDB } from "./db/local";
import type { Local, Tables } from "./db/types";
import { dayOf } from "./dates";

export type Step = "read_at" | "soap_at" | "prayed_at";

export async function activeEnrollment(db: JournalDB): Promise<Local<"plan_enrollments"> | undefined> {
  return (await db.rows("plan_enrollments").toArray()).filter((e) => e.active).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
}
/** Starts a plan, or repeats it; earlier rounds stay in the history. */
export async function startPlan(db: JournalDB, planId: string): Promise<string> {
  for (const e of await db.rows("plan_enrollments").toArray()) if (e.active) await update(db, "plan_enrollments", e.id, { active: false });
  return create(db, "plan_enrollments", crypto.randomUUID(), { plan_id: planId, started_on: dayOf(), completed_on: null, active: true });
}
export async function setStep(db: JournalDB, enrollmentId: string, day: number, step: Step, done: boolean, totalDays: number) {
  const id = await stableId(enrollmentId, "day", day);
  const blank: Omit<Tables["plan_progress"], "id" | "rev" | "created_at" | "client_updated_at"> = { enrollment_id: enrollmentId, day, read_at: null, soap_at: null, prayed_at: null };
  await upsert(db, "plan_progress", id, blank, { [step]: done ? new Date().toISOString() : null });
  if (step !== "read_at") return;
  const read = (await db.rows("plan_progress").where("enrollment_id").equals(enrollmentId).toArray()).filter((p) => p.read_at).length;
  const enrol = await db.rows("plan_enrollments").get(enrollmentId);
  const complete = read >= totalDays;
  if (enrol && complete !== Boolean(enrol.completed_on)) await update(db, "plan_enrollments", enrollmentId, { completed_on: complete ? dayOf() : null });
}
