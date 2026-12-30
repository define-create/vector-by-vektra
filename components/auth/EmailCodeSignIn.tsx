"use client";

// Signing in or up with an emailed code (#54, #56): an email, then six code
// boxes. An email with no Account gets one when its code is used, so signing
// up is the same flow. The email also carries a link (#55).
//
// Sign in gives each step its own page (#127), so it uses the steps' pieces
// with useEmailCode. Everywhere else, EmailCodeSignIn shows both in place.

import { useState } from "react";
import { signIn } from "next-auth/react";
import CodeBoxes, { emptyCode } from "@/components/auth/CodeBoxes";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { Notice } from "@/components/Notice";

/** What went wrong, and where it shows: on the email's field, on the code's boxes, or in a notice above the form. */
type Trouble =
  | { on: "field" | "code"; words: string }
  /** onAField: the words on their own, where a field shows them without the title. */
  | { on: "notice"; title: string; words: string; onAField?: string };

const COULDNT_SEND = "Couldn't send the code";
const TOO_MANY_TRIES: Trouble = {
  on: "notice",
  title: "Too many tries",
  words: "Wait a minute and try again.",
  onAField: "Too many tries. Wait a minute and try again.",
};
const wentWrong = (title: string): Trouble => ({ on: "notice", title, words: "Something went wrong. Please try again." });
const WRONG_CODE: Trouble = { on: "code", words: "That code didn't work. Check it, or send a new one." };

interface Props {
  /** Called once the code has signed someone in. */
  onSignedIn: () => void;
  /** Ask for a code for this email only, without asking for it. */
  fixedEmail?: string;
}

/** The emailed-code flow's state and steps: ask for a code, then sign in with it. */
export function useEmailCode({ onSignedIn, fixedEmail }: Props) {
  const [email, setEmail] = useState(fixedEmail ?? "");
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [digits, setDigits] = useState<string[]>(emptyCode);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [loading, setLoading] = useState(false);

  async function askForCode(e?: React.FormEvent) {
    e?.preventDefault();
    setTrouble(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/email-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.status === 429) {
        setTrouble(TOO_MANY_TRIES);
        return;
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        // The email's own problem goes on its field, where there is one to fix.
        if (!data.error) setTrouble(wentWrong(COULDNT_SEND));
        else if (fixedEmail) setTrouble({ on: "notice", title: COULDNT_SEND, words: data.error });
        else setTrouble({ on: "field", words: data.error });
        return;
      }
      setDigits(emptyCode());
      setCodeSentTo(email);
    } catch {
      setTrouble(wentWrong(COULDNT_SEND));
    } finally {
      setLoading(false);
    }
  }

  async function signInWithCode(code: string) {
    if (!codeSentTo) return;
    setTrouble(null);
    setLoading(true);
    try {
      const result = await signIn("email-code", { email: codeSentTo, code, redirect: false });
      if (!result || result.error) {
        setDigits(emptyCode());
        setTrouble(WRONG_CODE);
        return;
      }
      onSignedIn();
    } catch {
      setTrouble(wentWrong("Couldn't sign you in"));
    } finally {
      setLoading(false);
    }
  }

  return {
    email,
    setEmail,
    /** The one email a code can go to, where it can't change. */
    fixedEmail,
    codeSentTo,
    digits,
    trouble,
    loading,
    askForCode,
    signInWithCode,
    /** Typing a digit takes away a wrong code's marks. */
    typeDigits(next: string[]) {
      setDigits(next);
      if (trouble?.on === "code") setTrouble(null);
    },
    clearTrouble: () => setTrouble(null),
    /** What is wrong with the email's field or the code's boxes, if anything. */
    problemOn: (on: "field" | "code") => (trouble?.on === on ? trouble.words : null),
    /** Back to the email step, keeping the email typed. */
    backToEmail() {
      setCodeSentTo(null);
      setTrouble(null);
    },
  };
}

export type EmailCodeFlow = ReturnType<typeof useEmailCode>;

/** What went wrong in words that make sense without a title, for a field to show. */
const onItsOwn = (trouble: Trouble | null) =>
  !trouble ? null : trouble.on === "notice" ? (trouble.onAField ?? trouble.words) : trouble.words;

/** A notice above the form, for what isn't the email's or the code's own problem. */
function TroubleNotice({ flow }: { flow: EmailCodeFlow }) {
  const { trouble } = flow;
  if (trouble?.on !== "notice") return null;
  return (
    <Notice kind="error" title={trouble.title} onClose={flow.clearTrouble}>
      {trouble.words}
    </Notice>
  );
}

/**
 * Where the steps are drawn: each on its own page (Sign in, #127), or both in place in a page or
 * card (Create account, Player setup), which keep the look they had before the signed-out pages.
 */
type Placing = { flow: EmailCodeFlow; inPlace?: boolean };

/** The email step: the Email field (unless the email is fixed) and "Email me a code". */
export function EmailForm({ flow, inPlace = false }: Placing) {
  // In place, every message about the email shows on its field.
  const allOnField = inPlace && !flow.fixedEmail;
  return (
    <form onSubmit={flow.askForCode} className="space-y-3">
      {!allOnField && <TroubleNotice flow={flow} />}
      {!flow.fixedEmail && (
        <Field
          label="Email"
          type="email"
          value={flow.email}
          onChange={(e) => flow.setEmail(e.target.value)}
          required
          autoComplete="email"
          problem={allOnField ? onItsOwn(flow.trouble) : flow.problemOn("field")}
        />
      )}
      <Button kind="main" full type="submit" disabled={flow.loading} className="mt-1">
        {flow.loading ? "Sending…" : "Email me a code"}
      </Button>
    </form>
  );
}

/**
 * The code step: the six boxes, then "Send a new code" and, where the email can change, "Use a
 * different email" in zinc-300. On its own page they stand one above the other, as Small quiet
 * buttons side by side in place.
 */
export function CodeForm({ flow, inPlace = false }: Placing) {
  return (
    <div className="space-y-4">
      <TroubleNotice flow={flow} />
      <CodeBoxes
        digits={flow.digits}
        onChange={flow.typeDigits}
        onComplete={flow.signInWithCode}
        disabled={flow.loading}
        problem={flow.problemOn("code")}
      />
      <div className={inPlace ? "flex justify-between" : "flex flex-col items-center gap-1"}>
        <Button kind="quiet" small={inPlace} onClick={() => flow.askForCode()} disabled={flow.loading}>
          Send a new code
        </Button>
        {!flow.fixedEmail && (
          <Button kind="quiet" small={inPlace} muted={!inPlace} onClick={flow.backToEmail}>
            Use a different email
          </Button>
        )}
      </div>
    </div>
  );
}

/** Both steps in place, for a page or card that doesn't give each step its own page. */
export default function EmailCodeSignIn({ onSignedIn, fixedEmail }: Props) {
  const flow = useEmailCode({ onSignedIn, fixedEmail });

  if (flow.codeSentTo) {
    return (
      <div className="space-y-4">
        <div className="text-body text-sub">
          <p className="font-medium">Check your email</p>
          <p className="text-small text-meta mt-1">
            We sent a 6-digit code to <span className="text-sub">{flow.codeSentTo}</span>.
          </p>
        </div>
        <CodeForm flow={flow} inPlace />
      </div>
    );
  }
  return <EmailForm flow={flow} inPlace />;
}
