-- Everything that changed for the caller since each table's cursor, in one request.
-- p_cursors: { "<table>": { "t": timestamptz, "id": uuid }, "deletions": { "t": ... } }
-- Runs as the caller, so row level security applies to every row returned.
create or replace function public.pull_changes(p_cursors jsonb default '{}', p_limit integer default 300)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  t text; rows jsonb; result jsonb := '{}';
  lim integer := least(greatest(p_limit, 1), 1000);
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  foreach t in array array[
    'profiles','notification_preferences','prayer_requests','prayer_updates','answered_prayers',
    'plan_enrollments','plan_progress','journal_entries','soap_reflections','gratitude_entries',
    'weekly_reflections','monthly_reflections','scripture_bookmarks','scripture_highlights','scripture_notes',
    'reading_progress','memory_verses','memory_practices','user_attachments']
  loop
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(x) order by x.server_updated_at, x.id), ''[]'') from (
         select * from public.%I
         where user_id = auth.uid() and (server_updated_at, id) > ($1, $2)
         order by server_updated_at, id limit $3) x', t)
    into rows
    using coalesce((p_cursors -> t ->> 't')::timestamptz, '-infinity'),
          coalesce((p_cursors -> t ->> 'id')::uuid, '00000000-0000-0000-0000-000000000000'::uuid),
          lim;
    if jsonb_array_length(rows) > 0 then result := result || jsonb_build_object(t, rows); end if;
  end loop;

  select coalesce(jsonb_agg(to_jsonb(d) order by d.deleted_at, d.row_id), '[]') into rows from (
    select table_name, row_id, deleted_at from public.deletions
    where user_id = auth.uid()
      and (deleted_at, row_id) > (coalesce((p_cursors -> 'deletions' ->> 't')::timestamptz, '-infinity'),
                                  coalesce((p_cursors -> 'deletions' ->> 'id')::uuid, '00000000-0000-0000-0000-000000000000'::uuid))
    order by deleted_at, row_id limit lim) d;
  return jsonb_build_object('tables', result, 'deletions', rows, 'limit', lim);
end $$;

revoke execute on function public.pull_changes(jsonb, integer) from public, anon;
grant execute on function public.pull_changes(jsonb, integer) to authenticated;
