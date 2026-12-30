"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { ListRow } from "@/components/List";
import { FeedbackSheet } from "@/components/nav/FeedbackSheet";
import { GuestEmailSheet } from "@/components/auth/GuestEmailSheet";

/**
 * "Send feedback", a row on Profile (#114) that opens the Feedback sheet. A Guest has no email to
 * be replied to, so it asks for one first and opens Feedback once they're signed in with it (#103).
 */
export function SendFeedback() {
  const { data: session } = useSession();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [askingEmail, setAskingEmail] = useState(false);
  const [signedInWithEmail, setSignedInWithEmail] = useState(false);

  return (
    <>
      <ListRow
        onClick={() => {
          if (session?.user?.guest) setAskingEmail(true);
          else setFeedbackOpen(true);
        }}
      >
        <span className="text-sm text-zinc-200">Send feedback</span>
      </ListRow>
      {askingEmail && (
        <GuestEmailSheet
          title="Add your email to send Feedback"
          onAdded={setSignedInWithEmail}
          onClose={() => {
            setAskingEmail(false);
            // Signed in with the new email: on to the Feedback it was opened for.
            // If the sign-in didn't work, the sheet said to sign in with the email.
            if (signedInWithEmail) setFeedbackOpen(true);
            setSignedInWithEmail(false);
          }}
        />
      )}
      {session?.user?.email && (
        <FeedbackSheet open={feedbackOpen} onClose={() => setFeedbackOpen(false)} userEmail={session.user.email} />
      )}
    </>
  );
}
