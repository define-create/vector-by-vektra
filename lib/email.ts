import { environment } from "@/lib/environment";
import { isUndeliverableEmail } from "@/lib/guests";
import { START_SCREEN } from "@/lib/after-sign-in";

type Message = {
  from: string;
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
};

/** The Vector Team's inbox: feedback, and replies to "Not you? Tell us." */
const TEAM_EMAIL = "vectorbyvektra@gmail.com";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Every email goes out through here. In production it's sent as is.
 * Outside production the app must never email a real person: it goes to the
 * owner's address (TEST_EMAIL_TO), marked as a test and naming who it was
 * meant for. Without that address, nothing is sent.
 *
 * A Guest has no email (#60): its placeholder address is never sent to, and
 * never logged.
 *
 * Answers whether Resend took it. One it turned down is logged, without the
 * address.
 */
async function send(message: Message): Promise<boolean> {
  if (isUndeliverableEmail(message.to)) {
    console.warn(`[email] Not sent: "${message.subject}" was for a Guest, who has no email.`);
    return false;
  }

  const { Resend } = await import("resend");
  const resend = new Resend(process.env.RESEND_API_KEY);
  const accepted = (result: { error?: { name?: string; message?: string } | null } | undefined) => {
    if (!result?.error) return true;
    console.error(`[email] Resend didn't send "${message.subject}": ${result.error.name ?? "error"}.`);
    return false;
  };

  if (environment.isProduction) {
    return accepted(await resend.emails.send(message));
  }

  const owner = process.env.TEST_EMAIL_TO?.trim();
  if (!owner) {
    console.warn(
      `[email] Not sent: TEST_EMAIL_TO isn't set on this ${environment.name} site. ` +
        `"${message.subject}" was meant for ${message.to}.`,
    );
    return false;
  }

  // No reply-to: replying must not reach a real person either.
  return resend.emails.send({
    from: message.from,
    to: owner,
    subject: `[Test] ${message.subject}`,
    html:
      `<p style="padding:8px 12px;background:#fbbf24;color:#09090b;font-size:13px;">` +
      `Test email from the ${environment.name} site. It was meant for ${escapeHtml(message.to)}.</p>` +
      message.html,
  }).then(accepted);
}

export async function sendFlagNotification(params: {
  flaggedUserHandle: string;
  flaggedUserDisplayName: string;
  matchId: string;
  matchDate: Date;
  matchCountInWindow: number;
  adminEmails: string[];
}): Promise<void> {
  const {
    flaggedUserHandle,
    flaggedUserDisplayName,
    matchId,
    matchDate,
    matchCountInWindow,
    adminEmails,
  } = params;

  const baseUrl = environment.baseUrl;
  const flaggedUrl = `${baseUrl}/admin/matches?flagged=true`;
  const formattedDate = matchDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    console.log(
      `[email] Flag notification for @${flaggedUserHandle}: ${matchCountInWindow} matches in the past hour. Match ID: ${matchId}. Admins: ${adminEmails.join(", ")}`,
    );
    return;
  }


  for (const adminEmail of adminEmails) {
    await send({
      from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
      to: adminEmail,
      subject: `[Vector] Suspicious match entry — @${flaggedUserHandle}`,
      html: `
        <p><strong>Suspicious match submission detected.</strong></p>
        <p><strong>User:</strong> ${flaggedUserDisplayName} (@${flaggedUserHandle})</p>
        <p><strong>Matches submitted in the past hour:</strong> ${matchCountInWindow}</p>
        <p><strong>Triggering match:</strong> ID <code>${matchId}</code> — played ${formattedDate}</p>
        <p><a href="${flaggedUrl}">Review flagged matches →</a></p>
        <p style="font-size:12px;color:#71717a;">This alert was generated automatically by Vector. If this activity is legitimate, no action is needed.</p>
      `,
    });
  }
}

/** Tells each Admin about a new Dispute. One address failing doesn't stop the others. */
export async function sendDisputeNotification(params: {
  matchId: string;
  event: string | null;
  recordedBy: string;
  recordedResult: string;
  raisedBy: string;
  proposedResult: string;
  note: string | null;
  /** The Match's Club, whose Admins these are (#82). */
  club: string;
  adminEmails: string[];
}): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    console.log(`[email] New Dispute on Match ${params.matchId}, for ${params.adminEmails.length} Admin(s).`);
    return;
  }

  // Names, Tags and the note are typed by people.
  const line = (label: string, value: string) => `<p><strong>${label}:</strong> ${escapeHtml(value)}</p>`;
  const html = [
    `<p><strong>${escapeHtml(params.raisedBy)} says a Match was recorded wrongly.</strong></p>`,
    line("Club", params.club),
    line("Recorded", `${params.recordedResult} (by ${params.recordedBy}${params.event ? `, ${params.event}` : ""})`),
    line("Should be", params.proposedResult),
    params.note ? line("Note", params.note) : "",
    `<p><a href="${environment.baseUrl}/admin/disputes">Settle it →</a></p>`,
    `<p style="font-size:12px;color:#71717a;">The Match keeps counting until the Dispute is settled.</p>`,
  ].join("");

  for (const to of params.adminEmails) {
    try {
      await send({
        from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
        to,
        subject: `[Vector] Match disputed by ${params.raisedBy}`,
        html,
      });
    } catch (err) {
      console.error("[email] A Dispute notification wasn't sent:", err);
    }
  }
}

/** A Dispute in the daily reminder. */
export interface WaitingDispute {
  event: string | null;
  recordedBy: string;
  recordedResult: string;
  raisedBy: string;
  /** The club's date it was raised, e.g. "Dec 18". */
  raisedOn: string;
  /** Whole days open, at least 1. */
  daysOpen: number;
  proposedResult: string;
  /** The last reminder: it expires the night after. */
  final: boolean;
}

/**
 * The daily reminder of Disputes still open after a day: one email to each
 * Admin. One address failing doesn't stop the others.
 */
export async function sendDisputeReminder(params: {
  /** The Club the Disputes are in, whose Admins these are (#82). */
  club: string;
  disputes: WaitingDispute[];
  adminEmails: string[];
}): Promise<void> {
  const { club, disputes, adminEmails } = params;
  const count = disputes.length === 1 ? "1 Dispute" : `${disputes.length} Disputes`;
  const finals = disputes.filter((d) => d.final).length;
  const subject =
    finals === 0
      ? `[Vector] ${count} waiting to be settled`
      : finals === disputes.length
        ? `[Vector] Final reminder: ${count} waiting to be settled`
        : `[Vector] ${count} waiting to be settled, ${finals} for the last time`;
  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    console.log(`[email] Reminder of ${count} waiting, for ${adminEmails.length} Admin(s).`);
    return;
  }

  // Names and Tags are typed by people.
  const each = disputes.map((d) => {
    const days = d.daysOpen === 1 ? "1 day" : `${d.daysOpen} days`;
    return (
      `<p><strong>${d.final ? "Final reminder: r" : "R"}aised by ${escapeHtml(d.raisedBy)} on ${escapeHtml(d.raisedOn)}, open ${days}</strong><br>` +
      `Recorded: ${escapeHtml(`${d.recordedResult} (by ${d.recordedBy}${d.event ? `, ${d.event}` : ""})`)}<br>` +
      `Should be: ${escapeHtml(d.proposedResult)}` +
      (d.final ? `<br><strong>If nobody settles it in the next 24 hours, it expires and the Match stays as recorded.</strong>` : "") +
      `</p>`
    );
  });
  const html = [
    `<p><strong>${count} in ${escapeHtml(club)} ${disputes.length === 1 ? "has" : "have"} been open for more than a day.</strong></p>`,
    ...each,
    `<p><a href="${environment.baseUrl}/admin/disputes">Settle ${disputes.length === 1 ? "it" : "them"} →</a></p>`,
    `<p style="font-size:12px;color:#71717a;">Each Match keeps counting as recorded until its Dispute is settled. ` +
      `A Dispute gets a reminder once a day for 3 days after its first day open. ` +
      `If nobody settles it, it expires the day after the final reminder.</p>`,
  ].join("");

  for (const to of adminEmails) {
    try {
      await send({
        from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
        to,
        subject,
        html,
      });
    } catch (err) {
      console.error("[email] A Dispute reminder wasn't sent:", err);
    }
  }
}

export async function sendInviteEmail(
  recipientEmail: string,
  inviterName: string,
  playerName: string,
  matchCount: number,
  inviteUrl: string,
): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    console.log(`[email] Invite URL for ${recipientEmail}:\n  ${inviteUrl}`);
    return;
  }


  await send({
    from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
    to: recipientEmail,
    subject: `${inviterName} invites you to join Vector and see your pickleball stats`,
    html: `
      <p>${escapeHtml(inviterName)} sent you an Invite to your pickleball history on Vector.</p>
      <p>${escapeHtml(playerName)} has ${matchCount} Match${matchCount === 1 ? "" : "es"} recorded, with a Rating and win history.</p>
      <p><a href="${inviteUrl}">See your history →</a></p>
      <p style="font-size:12px;color:#71717a;">This Invite was sent by ${escapeHtml(inviterName)} through Vector. The link expires in 30 days.</p>
    `,
  });
}

export async function sendInviteClaimedEmail(
  inviterEmail: string,
  inviterName: string,
  claimedPlayerName: string,
): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    console.log(`[email] Invite claimed notification for ${inviterEmail}: ${claimedPlayerName} claimed their Player.`);
    return;
  }

  const baseUrl = environment.baseUrl;

  await send({
    from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
    to: inviterEmail,
    subject: `Good news — ${claimedPlayerName} joined Vector!`,
    html: `
      <p>${claimedPlayerName} used your Invite.</p>
      <p>${claimedPlayerName} joined Vector, and the Matches you recorded with them are now theirs. Thank you!</p>
      <p><a href="${baseUrl}/command">View stats →</a></p>
    `,
  });
}

export async function sendPasswordResetEmail(email: string, rawToken: string): Promise<void> {
  const baseUrl = environment.baseUrl;
  const resetUrl = `${baseUrl}/reset-password?token=${rawToken}`;

  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    console.log(`[email] Password reset URL for ${email}:\n  ${resetUrl}`);
    return;
  }


  await send({
    from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
    to: email,
    subject: "Reset your Vector password",
    html: `
      <p>You requested a password reset for your Vector by Vektra account.</p>
      <p>Click the link below to set a new password. This link expires in 1 hour.</p>
      <p><a href="${resetUrl}">Reset password</a></p>
      <p>If you didn't request this, you can ignore this email — your password won't change.</p>
    `,
  });
}

export async function sendFeedbackEmail(params: {
  fromEmail: string;
  subject: string;
  message: string;
}): Promise<void> {
  const { fromEmail, subject, message } = params;

  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    console.log(`[email] Feedback from ${fromEmail}: ${message}`);
    return;
  }

  // HTML-escape user content before interpolating into HTML
  const esc = escapeHtml;


  await send({
    from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
    to: TEAM_EMAIL,
    replyTo: fromEmail,
    subject: `[Vector Feedback] ${esc(subject) || "(no subject)"}`,
    html: `
      <p><strong>From:</strong> ${esc(fromEmail)}</p>
      ${subject ? `<p><strong>Subject:</strong> ${esc(subject)}</p>` : ""}
      <p><strong>Message:</strong></p>
      <pre style="white-space:pre-wrap;font-family:inherit">${esc(message)}</pre>
      <p style="font-size:12px;color:#71717a;">Sent via Vector by Vektra feedback form.</p>
    `,
  });
}

export async function sendVerificationEmail(email: string, rawToken: string): Promise<void> {
  const baseUrl = environment.baseUrl;
  const verifyUrl = `${baseUrl}/api/auth/verify-email?token=${rawToken}`;

  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    // Development fallback: log to console so the developer can verify manually
    console.log(`[email] Verification URL for ${email}:\n  ${verifyUrl}`);
    return;
  }


  await send({
    from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
    to: email,
    subject: "Verify your Vector account",
    html: `
      <p>Thanks for signing up for Vector by Vektra.</p>
      <p>Click the link below to verify your email address. This link expires in 24 hours.</p>
      <p><a href="${verifyUrl}">Verify email</a></p>
      <p>If you didn't create an account, you can ignore this email.</p>
    `,
  });
}

/**
 * The code, and a link that signs in on the device that opens it (#55). The
 * token is after the #, so it never reaches a server or its logs: the page
 * reads it and sends it only when Sign in is pressed.
 */
export async function sendSignInCodeEmail(email: string, code: string, token: string): Promise<void> {
  const linkUrl = `${environment.baseUrl}/sign-in/link#${token}`;

  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    // Development fallback: log to console so the developer can sign in
    console.log(`[email] Sign-in code for ${email}: ${code}\n  ${linkUrl}`);
    return;
  }

  await send({
    from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
    to: email,
    subject: `${code} is your Vector sign-in code`,
    html: `
      <p>Your Vector sign-in code:</p>
      <p style="font-size:28px;font-weight:600;letter-spacing:6px;">${code}</p>
      <p>Type it into the window where you asked for it. Or, on this device, <a href="${linkUrl}">sign in with this link</a>.</p>
      <p>The code and the link work once, for 15 minutes.</p>
      <p>If you didn't ask for it, you can ignore this email.</p>
    `,
  });
}

/** The code a Guest types to add this email to their Account (#63). No link: it's typed where it was asked for. */
export async function sendAddEmailCodeEmail(email: string, code: string): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    console.log(`[email] Add-email code for ${email}: ${code}`);
    return;
  }

  await send({
    from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
    to: email,
    subject: `${code} is your Vector code`,
    html: `
      <p>Your code to add this email to Vector:</p>
      <p style="font-size:28px;font-weight:600;letter-spacing:6px;">${code}</p>
      <p>Type it into the window where you asked for it. It works once, for 15 minutes.</p>
      <p>If you didn't ask for it, you can ignore this email.</p>
    `,
  });
}

/** Who to tell after a phone's Matches join an Account (#65), and the names. */
export interface MergeNotice {
  /** The Account's email. */
  email: string;
  /** The Account's Player, now holding the Matches. */
  keptName: string;
  /** The name the Matches were recorded under on the phone. */
  mergedName: string;
}

/**
 * After a phone's Matches join an Account (#65): the Account's email is told,
 * in case someone else got into that inbox.
 */
export async function sendMergeNoticeEmail(params: MergeNotice): Promise<void> {
  const keptName = escapeHtml(params.keptName);
  const mergedName = escapeHtml(params.mergedName);

  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    console.log(`[email] Merge notice for ${params.email}: ${params.mergedName} merged into ${params.keptName}.`);
    return;
  }

  await send({
    from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
    to: params.email,
    replyTo: TEAM_EMAIL,
    subject: "Matches from another phone were added to your Vector Account",
    html: `
      <p>Someone added this email on a phone that was using Vector as a Guest, with the code we sent here.</p>
      <p>The Matches recorded there as ${mergedName} are now part of ${keptName}'s history.</p>
      <p><strong>Not you? Tell us</strong> by replying to this email, and we'll put things right.</p>
    `,
  });
}

/**
 * A Club merge request (#86): the Admins of the Club asked are told another
 * Club wants to join it, and where to answer. Answers whether it was sent.
 */
export async function sendClubMergeRequestEmail(params: { email: string; fromName: string; intoName: string }): Promise<boolean> {
  const fromName = escapeHtml(params.fromName);
  const intoName = escapeHtml(params.intoName);

  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    console.log(`[email] Club merge request email not sent: RESEND_API_KEY isn't set.`);
    return false;
  }

  return send({
    from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
    to: params.email,
    replyTo: TEAM_EMAIL,
    subject: `${params.fromName} asks for a Club merge into ${params.intoName}`,
    html: `
      <p>An Admin of ${fromName} asks for a Club merge into ${intoName}, so everyone is in one Club.</p>
      <p>If you accept, ${fromName}'s Matches, Members and Events move into ${intoName}, which keeps its name and link. It can't be undone.</p>
      <p><a href="${environment.baseUrl}/admin/club">Accept or decline →</a></p>
      <p style="font-size:12px;color:#71717a;">Open ${intoName} in Vector first if you're in more than one Club.</p>
    `,
  });
}

/**
 * After a Club merge (#86): someone who was in the absorbed Club is told it's
 * now part of the other, with a link to Vector. Answers whether it was sent.
 */
export async function sendClubMergedEmail(params: { email: string; fromName: string; intoName: string }): Promise<boolean> {
  const fromName = escapeHtml(params.fromName);
  const intoName = escapeHtml(params.intoName);

  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    console.log(`[email] Club merge email not sent: RESEND_API_KEY isn't set.`);
    return false;
  }

  return send({
    from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
    to: params.email,
    replyTo: TEAM_EMAIL,
    subject: `${params.fromName} is now part of ${params.intoName}`,
    html: `
      <p>${fromName} has been merged into ${intoName} on Vector, so everyone is in one Club.</p>
      <p>Your Matches, Events and Ratings are all still there, now in ${intoName}. Nothing changes in how you record.</p>
      <p><a href="${environment.baseUrl}/command">Open Vector →</a></p>
    `,
  });
}

/**
 * The waitlist's one email (#92): Vector is open, with one link, to the
 * Start screen (#96). Answers whether it was sent, so an entry is marked only
 * once its email has gone.
 */
export async function sendWaitlistOpenEmail(email: string): Promise<boolean> {
  const startUrl = `${environment.baseUrl}${START_SCREEN}`;

  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is not configured.");
    }
    console.log(`[email] Waitlist email not sent: RESEND_API_KEY isn't set.`);
    return false;
  }

  return send({
    from: process.env.EMAIL_FROM ?? "Vector by Vektra <noreply@yourdomain.com>",
    to: email,
    replyTo: TEAM_EMAIL,
    subject: "Vector is open: start tracking your games",
    html: `
      <p>You left your email for Vector, to hear when you could start your club.</p>
      <p>It's open now. Record your first Match and Vector starts your Club, with a link to bring everyone in.</p>
      <p><a href="${startUrl}">Start tracking your games →</a></p>
      <p style="font-size:12px;color:#71717a;">This is the only email about the waitlist. We won't email you again unless you sign up.</p>
    `,
  });
}
