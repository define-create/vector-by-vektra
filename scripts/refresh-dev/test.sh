#!/usr/bin/env bash
# Tests the Refresh dev scrub and checks on made-up data (#25). CI runs it in
# the Migration check job, on a throwaway database with every migration
# applied. Never point it at a real database: it writes test rows.
#
#   scripts/refresh-dev/test.sh postgresql://postgres:throwaway@localhost:5432/postgres
set -euo pipefail

db="${1:?usage: test.sh <throwaway database url>}"
here="$(cd "$(dirname "$0")" && pwd)"
export DEV_PASSWORD_HASH='$2b$12$made.up.hash.for.the.scrub.test.only'

run() { psql "$db" -X -q --single-transaction -v ON_ERROR_STOP=1 "$@"; }
val() { psql "$db" -XAtqc "$1"; }
fail() { echo "::error::Scrub test: $1"; exit 1; }
pass() { echo "ok: $1"; }
counts() {
  val "select format('%s/%s/%s/%s', (select count(*) from \"Match\"), (select count(*) from \"Player\"),
                     (select count(*) from \"User\"), (select count(*) from \"RatingSnapshot\"))"
}

# Expects check.sql to fail after the given SQL, with a message matching $1.
expect_check_fails() {
  local expected="$1" sql="$2" out
  if out=$(run -c "$sql" -f "$here/check.sql" 2>&1); then
    fail "the checks passed after: $sql"
  fi
  grep -q -- "$expected" <<< "$out" || { echo "$out"; fail "expected \"$expected\" after: $sql"; }
  pass "the checks catch it: $expected"
}

run -f "$here/test-data.sql"
before=$(counts)

# The unscrubbed data must fail the checks (with no originals recorded yet).
expect_check_fails "real-looking email" \
  'create schema refresh; create table refresh.originals (h text primary key)'

run -f "$here/scrub.sql"
run -f "$here/check.sql"
pass "scrubbed data passes the checks"

after=$(counts)
[ "$before" = "$after" ] || fail "counts changed: $before -> $after"
pass "Matches, Players, Accounts and snapshots kept ($after)"

[ "$(val "select count(distinct tag) from \"Match\" where id in ('m1', 'm2')")" = 1 ] \
  || fail "the same Tag got different names"
[ "$(val "select count(distinct tag) from \"Match\" where id in ('m1', 'm3')")" = 2 ] \
  || fail "different Tags got the same name"
[ "$(val "select count(*) from \"Match\" where id = 'm4' and tag is null")" = 1 ] \
  || fail "a Match without a Tag got one"
pass "each Tag maps to one made-up Event name"

[ "$(val "select count(*) from \"Match\" m join \"Event\" e on e.name = m.tag where (m.id, e.id) in (('m1', 'e1'), ('m2', 'e1'), ('m3', 'e2'))")" = 3 ] \
  || fail "a Match's Tag no longer names its Event"
[ "$(val "select count(*) from \"Event\" where \"nameKey\" = lower(name)")" = 3 ] \
  || fail "an Event's name key doesn't match its name"
pass "Events keep their Matches and name keys"

[ "$(val "select count(*) from \"User\" u join \"Player\" p on p.\"userId\" = u.id where u.\"displayName\" <> p.\"displayName\"")" = 0 ] \
  || fail "an Account's name differs from its Player's"
[ "$(val "select count(*) from \"User\" where \"passwordHash\" = '$DEV_PASSWORD_HASH'")" = 3 ] \
  || fail "not every Account has the dev password"
[ "$(val "select role from \"User\" where id = 'u_admin'")" = admin ] || fail "a role changed"
[ "$(val "select id from \"User\" where \"scorekeeperGrantedByUserId\" = 'u_admin'")" = u_linked ] \
  || fail "a Scorekeeper lost the permission"
[ "$(val "select count(*) from \"Match\" where \"flagReason\" = 'anomaly:high_volume'")" = 1 ] \
  || fail "a safe column changed"
pass "Accounts match their Players, share the dev password and keep their roles"

[ "$(val "select count(*) from \"DisputePlayer\" where \"newName\" is not null and \"newName\" <> 'Morgan Newcomer'")" = 1 ] \
  || fail "a new name proposed in a Dispute wasn't replaced"
[ "$(val "select count(*) from \"Dispute\" where status = 'open' and note is null")" = 1 ] \
  || fail "a Dispute was lost or kept its note"
pass "Disputes are kept, with made-up names and no notes"

robin=$(val "select \"displayName\" from \"User\" where id = 'u_linked'")
[ "$(val "select name from \"Club\" where id = 'c_robin'")" = "$robin's games" ] \
  || fail "a Club isn't named after its starter's made-up name"
[ "$(val "select name from \"Club\" where id = 'c_robin2'")" = "$robin's games 2" ] \
  || fail "a second Club by the same Account isn't numbered"
[ "$(val "select name from \"Club\" where id = 'c_nobody'")" = "Club 1" ] \
  || fail "a Club with no starter kept its name"
[ "$(val "select name from \"Club\" where id = 'founders-club'")" = "Founders Club" ] \
  || fail "the Founders Club was renamed"
pass "Clubs get made-up names; the Founders Club keeps its"

expect_check_fails "isn't in the coverage list" \
  'alter table "Player" add column nickname text'
expect_check_fails "should be empty" \
  "update \"RatingRun\" set notes = 'left behind' where id = 'r1'"
expect_check_fails "real-looking email" \
  "update \"Match\" set \"flagReason\" = 'ask someone@example.com' where id = 'm1'"
expect_check_fails "original name, email, handle or Tag" \
  "update \"Match\" set tag = 'Thursday League' where id = 'm1'"
expect_check_fails "original name, email, handle or Tag" \
  "update \"Club\" set name = 'Robin and Casey Thursdays' where id = 'c_robin2'"
(
  export REFRESH_FORCE_FAIL=1
  expect_check_fails "Failed on purpose" "select 1"
)
echo "The scrub test passed."
