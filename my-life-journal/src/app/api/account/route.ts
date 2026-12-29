import { fail, requireUser } from "@/lib/server/supabase";

/** Permanently deletes the caller's files, rows and login. */
export async function DELETE(req: Request) {
  const user = await requireUser(req);
  if (!user) return fail(401, "Please sign in");
  const files = user.sb.storage.from("attachments");
  for (;;) {
    const { data, error } = await files.list(user.id, { limit: 100 });
    if (error) return fail(502, "Your files could not be deleted, so nothing else was removed. Please try again.");
    if (!data.length) break;
    const r = await files.remove(data.map((f) => `${user.id}/${f.name}`));
    if (r.error || !r.data?.length) return fail(502, "Your files could not be deleted, so nothing else was removed. Please try again.");
  }
  const { error } = await user.sb.rpc("delete_account");
  if (error) { console.error("delete_account", error.code); return fail(502, "Your account could not be deleted. Please try again."); }
  return Response.json({ deleted: true });
}
