-- Made-up rows for run.sql.
insert into "User" (id, email, "displayName", handle, "passwordHash")
values ('u1', 'a@example.com', 'Quinn', 'quinn', 'x'), ('u2', 'b@example.com', 'Robin', 'robin', 'x');

insert into "Match" (id, "enteredByUserId", "matchDate", "createdAt", tag, "voidedAt")
values
  -- One Event in three spellings; the earliest Match is void, in a spelling since corrected.
  ('m1', 'u2', '2026-02-01', '2026-02-01', 'sat  social', '2026-02-02'),
  ('m2', 'u1', '2026-02-01', '2026-02-02', 'Sat Social', null),
  ('m3', 'u1', '2026-02-01', '2026-02-03', E' SAT\u00a0SOCIAL ', null),
  -- The match date doesn't decide who was first; when it was recorded does.
  ('m4', 'u1', '2026-01-01', '2026-03-02', 'Tuesday Ladder', null),
  ('m5', 'u2', '2026-01-09', '2026-03-01', 'Tuesday Ladder', null),
  -- Renamed or corrected away: void Matches only.
  ('m6', 'u1', '2026-02-01', '2026-02-01', 'Old Name', '2026-02-02'),
  -- No Event.
  ('m7', 'u1', '2026-02-01', '2026-02-01', null, null),
  ('m8', 'u1', '2026-02-01', '2026-02-01', '  ', null);
