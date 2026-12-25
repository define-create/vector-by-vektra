/**
 * Where email goes, by environment. Outside production the app must never
 * email a real person: everything goes to the owner, marked as a test.
 * Resend is mocked; made-up addresses only.
 */

const send = jest.fn().mockResolvedValue({ data: { id: "email-1" }, error: null });
jest.mock("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({ emails: { send } })),
}));

type EmailModule = typeof import("./email");

const PLAYER = "player@example.com";
const OWNER = "owner@example.com";
const PROD = { VERCEL: "1", VERCEL_ENV: "production", NEXTAUTH_URL: "https://vector.example.com" };
const PREVIEW = {
  VERCEL: "1",
  VERCEL_ENV: "preview",
  VERCEL_BRANCH_URL: "vector-git-feature-dev.vercel.app",
  // A Preview-wide auth URL pointing at production must not leak into links.
  NEXTAUTH_URL: "https://vector.example.com",
};

function loadEmail(vars: Record<string, string>): EmailModule {
  const saved = { ...process.env };
  for (const key of ["VERCEL", "VERCEL_ENV", "VERCEL_BRANCH_URL", "NEXTAUTH_URL", "TEST_EMAIL_TO"]) {
    delete process.env[key];
  }
  Object.assign(process.env, { RESEND_API_KEY: "re_test", EMAIL_FROM: "Vector <noreply@example.com>" }, vars);
  let mod: EmailModule | undefined;
  jest.isolateModules(() => {
    mod = jest.requireActual<EmailModule>("./email");
  });
  // Restored after each test, so the env is still in place while sending.
  restore = () => {
    process.env = saved;
  };
  return mod!;
}

let restore = () => {};
let warn: jest.SpyInstance;

beforeEach(() => {
  send.mockClear();
  warn = jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  restore();
  warn.mockRestore();
});

function sent() {
  expect(send).toHaveBeenCalledTimes(1);
  return send.mock.calls[0][0] as { to: string; subject: string; html: string; from: string; replyTo?: string };
}

describe("in production", () => {
  it("sends to the real recipient with production links, unchanged", async () => {
    const { sendPasswordResetEmail } = loadEmail(PROD);
    await sendPasswordResetEmail(PLAYER, "tok123");
    const email = sent();
    expect(email.to).toBe(PLAYER);
    expect(email.from).toBe("Vector <noreply@example.com>");
    expect(email.subject).toBe("Reset your Vector password");
    expect(email.html).toContain('href="https://vector.example.com/reset-password?token=tok123"');
    expect(email.html).not.toMatch(/test/i);
  });

  it("ignores the owner address even if it's set", async () => {
    const { sendVerificationEmail } = loadEmail({ ...PROD, TEST_EMAIL_TO: OWNER });
    await sendVerificationEmail(PLAYER, "tok456");
    expect(sent().to).toBe(PLAYER);
  });

  it("keeps the feedback reply-to", async () => {
    const { sendFeedbackEmail } = loadEmail(PROD);
    await sendFeedbackEmail({ fromEmail: PLAYER, subject: "Hi", message: "Hello" });
    expect(sent().replyTo).toBe(PLAYER);
  });
});

describe("outside production", () => {
  it("sends to the owner, marked as a test, naming the original recipient", async () => {
    const { sendPasswordResetEmail } = loadEmail({ ...PREVIEW, TEST_EMAIL_TO: OWNER });
    await sendPasswordResetEmail(PLAYER, "tok123");
    const email = sent();
    expect(email.to).toBe(OWNER);
    expect(email.subject).toBe("[Test] Reset your Vector password");
    expect(email.html).toContain(`meant for ${PLAYER}`);
  });

  it("uses the environment's links, never production's", async () => {
    const { sendPasswordResetEmail } = loadEmail({ ...PREVIEW, TEST_EMAIL_TO: OWNER });
    await sendPasswordResetEmail(PLAYER, "tok123");
    const { html } = sent();
    expect(html).toContain('href="https://vector-git-feature-dev.vercel.app/reset-password?token=tok123"');
    expect(html).not.toContain("vector.example.com");
  });

  it("works the same locally", async () => {
    const { sendVerificationEmail } = loadEmail({ TEST_EMAIL_TO: OWNER });
    await sendVerificationEmail(PLAYER, "tok456");
    const email = sent();
    expect(email.to).toBe(OWNER);
    expect(email.subject).toBe("[Test] Verify your Vector account");
    expect(email.html).toContain('href="http://localhost:3000/api/auth/verify-email?token=tok456"');
  });

  it("sends each admin alert to the owner, naming each admin", async () => {
    const { sendFlagNotification } = loadEmail({ ...PREVIEW, TEST_EMAIL_TO: OWNER });
    await sendFlagNotification({
      flaggedUserHandle: "sam",
      flaggedUserDisplayName: "Sam Example",
      matchId: "m1",
      matchDate: new Date("2026-12-01T12:00:00Z"),
      matchCountInWindow: 11,
      adminEmails: ["admin1@example.com", "admin2@example.com"],
    });
    expect(send).toHaveBeenCalledTimes(2);
    const calls = send.mock.calls.map((c) => c[0]);
    expect(calls.map((c) => c.to)).toEqual([OWNER, OWNER]);
    expect(calls[0].html).toContain("meant for admin1@example.com");
    expect(calls[1].html).toContain("meant for admin2@example.com");
  });

  it("drops the feedback reply-to, so replying can't reach a real person", async () => {
    const { sendFeedbackEmail } = loadEmail({ ...PREVIEW, TEST_EMAIL_TO: OWNER });
    await sendFeedbackEmail({ fromEmail: PLAYER, subject: "Hi", message: "Hello" });
    const email = sent();
    expect(email.to).toBe(OWNER);
    expect(email.replyTo).toBeUndefined();
    expect(email.html).toContain(PLAYER);
  });

  it("escapes the original recipient", async () => {
    const { sendInviteEmail } = loadEmail({ ...PREVIEW, TEST_EMAIL_TO: OWNER });
    await sendInviteEmail("<b>x</b>@example.com", "Alex", "Sam", 3, "https://vector-git-feature-dev.vercel.app/invite/t");
    expect(sent().html).toContain("&lt;b&gt;x&lt;/b&gt;@example.com");
  });

  it("sends nothing, and logs it, when no owner address is set", async () => {
    const { sendPasswordResetEmail, sendInviteClaimedEmail } = loadEmail(PREVIEW);
    await sendPasswordResetEmail(PLAYER, "tok123");
    await sendInviteClaimedEmail(PLAYER, "Alex", "Sam");
    expect(send).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0][0]).toContain("TEST_EMAIL_TO");
  });
});

describe("a new Dispute", () => {
  const DISPUTE = {
    matchId: "m1",
    event: "Ladder <1>",
    recordedBy: "Gray",
    recordedResult: "Avery & Blake beat Casey & Drew 11–9",
    raisedBy: "Casey",
    proposedResult: "Casey & Drew beat Avery & Blake 11–9",
    note: "<img src=x> we won",
    club: "Harbour <2>",
    adminEmails: ["admin1@example.com", "admin2@example.com"],
  };

  it("emails each Admin both results and a link, with typed text escaped", async () => {
    const { sendDisputeNotification } = loadEmail(PROD);
    await sendDisputeNotification(DISPUTE);

    const calls = send.mock.calls.map((c) => c[0]);
    expect(calls.map((c) => c.to)).toEqual(["admin1@example.com", "admin2@example.com"]);
    expect(calls[0].subject).toBe("[Vector] Match disputed by Casey");
    expect(calls[0].html).toContain("Avery &amp; Blake beat Casey &amp; Drew 11–9 (by Gray, Ladder &lt;1&gt;)");
    expect(calls[0].html).toContain("Casey &amp; Drew beat Avery &amp; Blake 11–9");
    expect(calls[0].html).toContain("&lt;img src=x&gt; we won");
    expect(calls[0].html).toContain("<strong>Club:</strong> Harbour &lt;2&gt;");
    expect(calls[0].html).toContain('href="https://vector.example.com/admin/disputes"');
  });

  it("still emails the next Admin when one address fails", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    const { sendDisputeNotification } = loadEmail(PROD);
    send.mockRejectedValueOnce(new Error("bad address"));
    await sendDisputeNotification(DISPUTE);
    expect(send).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });
});

describe("the daily reminder of Disputes left open", () => {
  const WAITING = {
    event: "Ladder <1>",
    recordedBy: "Gray",
    recordedResult: "Avery & Blake beat Casey & Drew 11–9",
    raisedBy: "Casey",
    raisedOn: "Dec 17",
    daysOpen: 3,
    proposedResult: "Casey & Drew beat Avery & Blake 11–9",
    final: false,
  };
  const ADMINS = ["admin1@example.com", "admin2@example.com"];

  it("lists them all in one email to each Admin, with typed text escaped", async () => {
    const { sendDisputeReminder } = loadEmail(PROD);
    await sendDisputeReminder({
      club: "Harbour <2>",
      disputes: [WAITING, { ...WAITING, event: null, raisedBy: "Drew", raisedOn: "Dec 19", daysOpen: 1 }],
      adminEmails: ADMINS,
    });

    const calls = send.mock.calls.map((c) => c[0]);
    expect(calls.map((c) => c.to)).toEqual(ADMINS);
    expect(calls[0].subject).toBe("[Vector] 2 Disputes waiting to be settled");
    const { html } = calls[0];
    expect(html).toContain("2 Disputes in Harbour &lt;2&gt; have been open for more than a day.");
    expect(html).toContain("Raised by Casey on Dec 17, open 3 days");
    expect(html).toContain("Recorded: Avery &amp; Blake beat Casey &amp; Drew 11–9 (by Gray, Ladder &lt;1&gt;)");
    expect(html).toContain("Should be: Casey &amp; Drew beat Avery &amp; Blake 11–9");
    expect(html).toContain("Raised by Drew on Dec 19, open 1 day</strong>");
    expect(html).toContain("(by Gray)<br>");
    expect(html).toContain('href="https://vector.example.com/admin/disputes">Settle them');
  });

  it("speaks of one Dispute when there's one", async () => {
    const { sendDisputeReminder } = loadEmail(PROD);
    await sendDisputeReminder({ club: "Founders Club", disputes: [WAITING], adminEmails: ["admin1@example.com"] });
    expect(sent().subject).toBe("[Vector] 1 Dispute waiting to be settled");
    expect(sent().html).toContain("1 Dispute in Founders Club has been open for more than a day.");
    expect(sent().html).toContain("Settle it →");
    expect(sent().html).not.toContain("expires and the Match stays");
  });

  it("marks a final reminder, and says what happens next", async () => {
    const { sendDisputeReminder } = loadEmail(PROD);
    await sendDisputeReminder({ club: "Founders Club", disputes: [{ ...WAITING, final: true }], adminEmails: ["admin1@example.com"] });
    expect(sent().subject).toBe("[Vector] Final reminder: 1 Dispute waiting to be settled");
    expect(sent().html).toContain("<strong>Final reminder: raised by Casey on Dec 17, open 3 days</strong>");
    expect(sent().html).toContain(
      "If nobody settles it in the next 24 hours, it expires and the Match stays as recorded.",
    );
  });

  it("says how many are final when only some are", async () => {
    const { sendDisputeReminder } = loadEmail(PROD);
    await sendDisputeReminder({
      club: "Founders Club",
      disputes: [{ ...WAITING, final: true }, WAITING, WAITING],
      adminEmails: ["admin1@example.com"],
    });
    expect(sent().subject).toBe("[Vector] 3 Disputes waiting to be settled, 1 for the last time");
    expect(sent().html.match(/expires and the Match stays/g)).toHaveLength(1);
  });

  it("goes to the owner on staging, marked as a test", async () => {
    const { sendDisputeReminder } = loadEmail({ ...PREVIEW, TEST_EMAIL_TO: OWNER });
    await sendDisputeReminder({ club: "Founders Club", disputes: [WAITING], adminEmails: ["admin1@example.com"] });
    expect(sent().to).toBe(OWNER);
    expect(sent().subject).toBe("[Test] [Vector] 1 Dispute waiting to be settled");
  });

  it("still emails the next Admin when one address fails", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    const { sendDisputeReminder } = loadEmail(PROD);
    send.mockRejectedValueOnce(new Error("bad address"));
    await sendDisputeReminder({ club: "Founders Club", disputes: [WAITING], adminEmails: ADMINS });
    expect(send).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });
});

describe("Guests (#60)", () => {
  const GUEST = "guest-0a1b2c@guest.invalid";

  it.each([
    ["in production", PROD],
    ["outside production", { ...PREVIEW, TEST_EMAIL_TO: OWNER }],
  ])("are never sent anything %s, and the placeholder isn't logged", async (_where, vars) => {
    const log = jest.spyOn(console, "log").mockImplementation(() => {});
    const { sendPasswordResetEmail, sendInviteClaimedEmail } = loadEmail(vars);
    await sendPasswordResetEmail(GUEST, "tok123");
    await sendInviteClaimedEmail(GUEST, "Alex", "Sam");

    expect(send).not.toHaveBeenCalled();
    const logged = JSON.stringify([...warn.mock.calls, ...log.mock.calls]);
    expect(logged).not.toContain("guest-0a1b2c");
    log.mockRestore();
  });
});

describe("the sign-in email", () => {
  it("carries the code and a link whose token isn't sent to the server (#55)", async () => {
    const { sendSignInCodeEmail } = loadEmail(PROD);
    await sendSignInCodeEmail(PLAYER, "123456", "tok-abc_123");
    const { subject, html } = sent();
    expect(subject).toBe("123456 is your Vector sign-in code");
    expect(html).toContain("123456");
    expect(html).toContain('href="https://vector.example.com/sign-in/link#tok-abc_123"');
  });
});

describe("the waitlist's one email (#92)", () => {
  it("says Vector is open, links only to the signed-out screen, and says it's the only one", async () => {
    const { sendWaitlistOpenEmail } = loadEmail(PROD);
    expect(await sendWaitlistOpenEmail(PLAYER)).toBe(true);
    const { to, subject, html } = sent();
    expect(to).toBe(PLAYER);
    expect(subject).toBe("Vector is open: start tracking your games");
    expect(html.match(/href="/g)).toHaveLength(1);
    expect(html).toContain('href="https://vector.example.com/sign-in"');
    expect(html).toMatch(/only email/i);
  });

  it("goes to the owner on staging, marked as a test", async () => {
    const { sendWaitlistOpenEmail } = loadEmail({ ...PREVIEW, TEST_EMAIL_TO: OWNER });
    expect(await sendWaitlistOpenEmail(PLAYER)).toBe(true);
    expect(sent().to).toBe(OWNER);
    expect(sent().html).toContain('href="https://vector-git-feature-dev.vercel.app/sign-in"');
  });

  it("says it wasn't sent when there's nowhere to send it", async () => {
    const { sendWaitlistOpenEmail } = loadEmail(PREVIEW);
    expect(await sendWaitlistOpenEmail(PLAYER)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("says it wasn't sent when Resend turns it down, without logging the address", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    const { sendWaitlistOpenEmail } = loadEmail(PROD);
    send.mockResolvedValueOnce({ data: null, error: { name: "validation_error", message: "Invalid `to` field" } });
    expect(await sendWaitlistOpenEmail(PLAYER)).toBe(false);
    expect(JSON.stringify(error.mock.calls)).not.toContain(PLAYER);
    error.mockRestore();
  });
});
