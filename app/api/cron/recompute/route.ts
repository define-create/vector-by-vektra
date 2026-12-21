import { NextResponse } from "next/server";
import { runRecompute } from "@/lib/services/recompute";
import { remindAdminsOfOpenDisputes } from "@/lib/services/dispute-reminder";
import { revalidatePath, revalidateTag } from "next/cache";

const LOG = "[cron/recompute]";

/**
 * The nightly job, started by Vercel on production only (vercel.json). It
 * reminds Admins of Disputes left open, then recalculates every Rating. The
 * reminder goes first: it's quick, and a slow recalculation can't stop it.
 */
export async function GET(req: Request) {
  // Without a secret set, nobody may start it, whatever they send.
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let disputesReminded: number | null = null;
  try {
    disputesReminded = await remindAdminsOfOpenDisputes();
  } catch (err) {
    console.error(`${LOG} The Dispute reminder failed:`, err);
  }

  await runRecompute("nightly");
  revalidateTag("command", "default");
  revalidatePath("/command");

  return NextResponse.json({ ok: true, completedAt: new Date().toISOString(), disputesReminded });
}
