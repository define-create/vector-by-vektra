"use client";

// Joining a Club from its link (#59, #60). A newcomer types only a Nickname
// and is in as a Guest, kept on this device. Someone signed in joins with a
// tap, or, in a Club with Unclaimed Players, is asked "Played here before?"
// first (#134). If a Member already has the Nickname, the newcomer is asked
// "Is this you?" first (#61), and "I'm a different <Nickname>" carries on.
// Each is a page in the signed-out layout (#128).

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { MAX_NAME_LENGTH } from "@/lib/names";
import type { NameMatches, UnclaimedToPick } from "@/lib/services/joining";
import { Button, ButtonLink } from "@/components/Button";
import { Field } from "@/components/Field";
import { Notice } from "@/components/Notice";
import { OtherWayIn, SignedOutPage } from "@/components/SignedOutPage";
import { PlayedHereBefore } from "./PlayedHereBefore";

interface Props {
  token: string;
  clubName: string;
  signedIn: boolean;
  /** Signed in, and asked "Played here before?" first: the Club's Unclaimed Players (#134). */
  unclaimed?: UnclaimedToPick[] | null;
}

/** What the visitor chose, sent with the join. */
type Choice = { differentPerson: true } | { mergePlayerId: string } | { newHere: true };

/** Who in the Club already has the typed name (#61). */
interface NameMatch {
  name: string;
  found: NameMatches;
}

export default function JoinClub({ token, clubName, signedIn, unclaimed: unclaimedAtOpen }: Props) {
  const router = useRouter();
  // The Club may gain Unclaimed Players after the page opened: the join then asks first.
  const [unclaimed, setUnclaimed] = useState(unclaimedAtOpen ?? null);
  const [name, setName] = useState("");
  // A refused Nickname shows on its field; anything else that stops the join is a notice.
  const [nameProblem, setNameProblem] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nameMatch, setNameMatch] = useState<NameMatch | null>(null);
  const signInHref = `/sign-in?next=${encodeURIComponent(`/join/${token}`)}`;

  async function join(e?: React.FormEvent, choice?: Choice) {
    e?.preventDefault();
    setError(null);
    setNameProblem(null);
    setBusy(true);
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(signedIn ? { token, ...choice } : { token, name, ...choice }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        error?: string;
        asked?: boolean;
        players?: UnclaimedToPick[];
      } & Partial<NameMatch>;
      if (res.status === 429) {
        setError("Too many tries. Wait a minute and try again.");
        return;
      }
      if (!res.ok) {
        const onTheField = res.status === 400 && !signedIn && !nameMatch;
        (onTheField ? setNameProblem : setError)(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      if (data.status === "played_here" && data.players) {
        setUnclaimed(data.players);
        return;
      }
      if (data.status === "name_match" && data.name && data.found) {
        setNameMatch({ name: data.name, found: data.found });
        return;
      }
      if (data.status === "guest") {
        // The device now holds the Guest's secret in a cookie: sign in with it.
        const result = await signIn("guest", { redirect: false });
        if (!result || result.error) {
          setError("Something went wrong. Please try again.");
          return;
        }
      }
      // Only an Account with no Player and no name yet comes back without
      // joining (#83): it sets up its Player first. After asking its Admins,
      // Home says so (#134).
      router.push(
        data.status === "no_player"
          ? "/setup"
          : data.asked && choice && "mergePlayerId" in choice
            ? `/command?askedAbout=${encodeURIComponent(choice.mergePlayerId)}`
            : "/command",
      );
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const joinLabel = busy ? "Joining…" : `Join ${clubName}`;
  const couldntJoin = error && (
    <Notice kind="error" title={`Couldn't join ${clubName}`} onClose={() => setError(null)}>
      {error}
    </Notice>
  );

  if (signedIn && unclaimed) {
    return (
      <PlayedHereBefore
        clubName={clubName}
        players={unclaimed}
        problem={couldntJoin}
        busy={busy}
        onAsk={(mergePlayerId) => join(undefined, { mergePlayerId })}
        onNewHere={() => join(undefined, { newHere: true })}
      />
    );
  }

  if (signedIn) {
    return (
      <SignedOutPage title={`Join ${clubName}`}>
        {couldntJoin}
        <Button kind="main" full onClick={() => join()} disabled={busy}>
          {joinLabel}
        </Button>
      </SignedOutPage>
    );
  }

  if (nameMatch) {
    const { found } = nameMatch;
    return (
      <SignedOutPage
        back={() => {
          setNameMatch(null);
          setError(null);
        }}
        title="Is this you?"
        line={`Someone in ${clubName} is already called ${nameMatch.name}.`}
      >
        {couldntJoin}
        <div className="flex flex-col gap-3">
          {found.account && (
            <ButtonLink kind="main" full href={signInHref}>
              Sign in with your email
            </ButtonLink>
          )}
          {found.unclaimed && (
            <p className="text-caption text-meta">If that&apos;s you, ask a member or an Admin for your Invite.</p>
          )}
          {found.guest && (
            <p className="text-caption text-meta">
              If you joined as a Guest on another phone, ask an Admin to reconnect you.
            </p>
          )}
        </div>
        <Button kind="secondary" full onClick={() => join(undefined, { differentPerson: true })} disabled={busy}>
          {busy ? "Joining…" : `I'm a different ${nameMatch.name}`}
        </Button>
      </SignedOutPage>
    );
  }

  return (
    <SignedOutPage
      title={`Join ${clubName}`}
      line="Type your nickname and you're in."
      otherWaysIn={
        <OtherWayIn question="Already have an Account?" href={signInHref}>
          Sign in
        </OtherWayIn>
      }
    >
      {couldntJoin}
      <form onSubmit={join} className="flex flex-col gap-3">
        <Field
          label="Nickname"
          help="Other Players see it on Matches and Leaderboards."
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={MAX_NAME_LENGTH}
          autoComplete="nickname"
          autoFocus
          problem={nameProblem}
        />
        <Button kind="main" full type="submit" disabled={busy}>
          {joinLabel}
        </Button>
      </form>
    </SignedOutPage>
  );
}
