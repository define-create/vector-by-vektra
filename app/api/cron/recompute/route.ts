import { NextResponse } from "next/server";
import { runRecompute } from "@/lib/services/recompute";
import { runDisputeReminders } from "@/lib/services/dispute-reminder";
import { emailWaitlist } from "@/lib/services/waitlist-email";
import { revalidatePath, revalidateTag } from "next/cache";

const LOG = "[cron/recompute]";

/**
 * The nightly job, started by Vercel on production only (vercel.json). It
 * expires Disputes nobody settled and reminds Admins of the others, emails
 * the waitlist entries not yet told that Vector is open (#92), then
 * recalculates every Rating. The emails go first: they're quick, and a slow
 * recalculation can't stop them. Each step's failure is logged and doesn't
 * stop the next.
 */
export async function GET(req: Request) {
  // Without a secret set, nobody may start it, whatever they send.
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let disputes: { expired: number; reminded: number } | null = null;
  try {
    disputes = await runDisputeReminders();
  } catch (err) {
    console.error(`${LOG} Expiring and reminding Disputes failed:`, err);
  }

  let waitlist: { sent: number; failed: number } | null = null;
  try {
    waitlist = await emailWaitlist();
  } catch (err) {
    console.error(`${LOG} Emailing the waitlist failed:`, err);
  }

  await runRecompute("nightly");
  revalidateTag("command", "default");
  revalidatePath("/command");

  return NextResponse.json({ ok: true, completedAt: new Date().toISOString(), disputes, waitlist });
}
