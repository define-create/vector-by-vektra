// The browser's side of a Club's join link (#59, #84): load it, draw its QR
// code, share it, and note that it was shared. Used by the Admin's Join link
// page and by the Saved screen of the Match that started the Club (#101).

import QRCode from "qrcode";
import type { JoinLink } from "@/lib/services/join-link";

export type { JoinLink };

const API = "/api/admin/club/join-link";
const FAILED = "Something went wrong. Please try again.";

/** The open Club's join link; a POST replaces it. Throws with the server's words. */
export async function loadJoinLink(init?: RequestInit): Promise<JoinLink> {
  const res = await fetch(API, init);
  const data = (await res.json().catch(() => ({}))) as Partial<JoinLink> & { error?: string };
  if (!res.ok || !data.url || !data.clubName || !data.clubId) throw new Error(data.error ?? FAILED);
  return { clubId: data.clubId, clubName: data.clubName, url: data.url, shared: data.shared === true };
}

/** Notes that the link was copied or shared. Sharing worked either way, so a failure is let go. */
export function noteJoinLinkShared(): void {
  fetch(`${API}/shared`, { method: "POST" }).catch(() => {});
}

/** The link's QR code, as an image's src. */
export async function joinLinkQrCode(url: string): Promise<string> {
  const svg = await QRCode.toString(url, { type: "svg", margin: 1 });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Whether this browser has a share menu. */
export const canShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function";

/** Opens the share menu; true once shared, false when it was closed without sharing. */
export async function shareJoinLink(link: JoinLink): Promise<boolean> {
  try {
    await navigator.share({ title: `Join ${link.clubName} on Vector`, url: link.url });
    return true;
  } catch {
    return false;
  }
}
