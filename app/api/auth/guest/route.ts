// Forgets this device's Guest (#60): deletes the cookie with its secret, so it
// can't sign back in silently. Used when an Account with an email signs in on
// this device, and when a Guest signs out. The Guest's Player and Matches stay.

import { NextResponse } from "next/server";
import { GUEST_COOKIE } from "@/lib/guests";

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(GUEST_COOKIE);
  return res;
}
