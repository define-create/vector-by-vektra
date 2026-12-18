-- Fails unless the backfill made exactly the expected Events from the made-up rows.
do $$
declare
  got text;
  want text := 'Sat Social|sat social|u2|2026-02-01; Tuesday Ladder|tuesday ladder|u2|2026-03-01';
begin
  select string_agg(concat_ws('|', name, "nameKey", "createdByUserId", "createdAt"::date), '; ' order by "nameKey")
  into got from "Event";
  if got is distinct from want then
    raise exception 'Event backfill: expected %, got %', want, got;
  end if;
end
$$;
