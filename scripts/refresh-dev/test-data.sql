-- Made-up data for testing the scrub in CI (scripts/refresh-dev/test.sh).
-- Shaped like production: Accounts with and without Players, shadow Players,
-- shared Tags, free text, invites and shares. Every name here is invented.

insert into "User" (id, email, "displayName", handle, "passwordHash", role,
                    "emailVerificationToken", "passwordResetToken")
values
  ('u_admin', 'quinn.admin@example.com', 'Quinn Admin', 'quinnadmin', 'hash-1', 'admin', null, null),
  ('u_linked', 'robin.test@example.org', 'Robin Test', 'robintest', 'hash-2', 'user', 'verify-token', 'reset-token'),
  ('u_alone', 'sky.sample@example.net', 'Sky Sample', 'skysample', 'hash-3', 'user', null, null);

update "User" set "scorekeeperSince" = '2026-01-05', "scorekeeperGrantedByUserId" = 'u_admin' where id = 'u_linked';

insert into "Player" (id, "userId", "displayName", claimed, "createdAt")
values
  ('p_admin', 'u_admin', 'Quinn Admin', true, '2026-01-01'),
  ('p_linked', 'u_linked', 'Robin T.', true, '2026-01-02'),
  ('p_shadow1', null, 'Casey Example', false, '2026-01-03'),
  ('p_shadow2', null, 'Jordan Placeholder', false, '2026-01-04');

insert into "Match" (id, "enteredByUserId", "matchDate", tag, "flagReason", fingerprint)
values
  ('m1', 'u_admin', '2026-02-01', 'Thursday League', null, 'p_admin,p_linked;p_shadow1,p_shadow2;2026-02-01;11-5'),
  ('m2', 'u_linked', '2026-02-08', 'Thursday League', 'anomaly:high_volume', null),
  ('m3', 'u_linked', '2026-02-09', '02/09 · Robin', null, null),
  ('m4', 'u_admin', '2026-02-10', null, null, null);

insert into "Event" (id, name, "nameKey", "createdByUserId")
values
  ('e1', 'Thursday League', 'thursday league', 'u_admin'),
  ('e2', '02/09 · Robin', '02/09 · robin', 'u_linked'),
  ('e3', 'Casey''s Birthday', 'casey''s birthday', 'u_admin'); -- no Matches yet

insert into "RosterEntry" (id, "eventId", "playerId", "addedByUserId", source)
values
  ('re1', 'e1', 'p_shadow1', 'u_admin', 'recorded'),
  ('re2', 'e3', 'p_linked', 'u_linked', 'added');

insert into "MatchParticipant" (id, "matchId", "playerId", team)
select 'mp_' || m.id || '_' || p.id, m.id, p.id, case when p.id in ('p_admin', 'p_linked') then 1 else 2 end
from "Match" m cross join "Player" p;

insert into "Game" (id, "matchId", "gameOrder", "team1Score", "team2Score")
select 'g_' || id, id, 1, 11, 5 from "Match";

insert into "Dispute" (id, "matchId", "raisedByUserId", "team1Score", "team2Score", note)
values ('d1', 'm1', 'u_linked', 5, 11, 'Robin says Morgan played, not Casey');

insert into "DisputePlayer" (id, "disputeId", team, "playerId", "newName")
values
  ('dp1', 'd1', 1, 'p_admin', null),
  ('dp2', 'd1', 1, 'p_linked', null),
  ('dp3', 'd1', 2, null, 'Morgan Newcomer'),
  ('dp4', 'd1', 2, 'p_shadow2', null);

insert into "RatingRun" (id, "runType", status, notes)
values ('r1', 'admin', 'succeeded', 'Rerun after fixing Robin''s match, ask robin.test@example.org'),
       ('r2', 'nightly', 'succeeded', null);

insert into "RatingSnapshot" (id, "runId", "playerId", "matchId", "matchDate", rating, "effectiveK", "expectedScore")
values ('s1', 'r1', 'p_linked', 'm1', '2026-02-01', 1010, 24, 0.5);

insert into "AuditEvent" (id, "entityType", "entityId", "actionType", "adminUserId", metadata)
values ('a1', 'Player', 'p_shadow1', 'merge_player', 'u_admin',
        '{"mergeDisplayName": "Casey Example", "contact": "casey@example.com"}');

insert into "MatchupShare" (id, "tokenHash", "createdByUserId", "snapshotJson")
values ('ms1', 'share-hash', 'u_linked', '{"players": ["Robin T.", "Casey Example"]}');

insert into "PodiumShare" (id, "tokenHash", "createdByUserId", "snapshotJson")
values ('ps1', 'podium-hash', 'u_linked', '{"sharedBy": "Robin Test", "podium": [{"rank": 1, "displayName": "Casey Example", "wins": 3, "losses": 0}]}');

-- Clubs named after real people, as the app names them or by hand.
insert into "Club" (id, name, "timeZone", "createdByUserId", "createdAt")
values
  ('c_robin', 'Robin Test''s games', 'America/New_York', 'u_linked', '2026-02-01'),
  ('c_robin2', 'Robin and Casey Thursdays', 'America/New_York', 'u_linked', '2026-02-05'),
  ('c_nobody', 'Morgan''s old crew', 'Europe/London', null, '2026-02-07');

insert into "InviteToken" (id, "tokenHash", "playerId", "invitedByUserId", "invitedEmail", "expiresAt")
values ('i1', 'invite-hash', 'p_shadow2', 'u_linked', 'jordan@example.com', '2027-01-01');
