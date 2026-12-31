/** Sending the settlement of a Dispute, from the Open Disputes page (#48), Home (#141) and a Match's page (#136). */

import { duplicateWarningText, type EarlierMatchSummary } from "@/lib/duplicate-warning";

export interface SettleRequest {
  action: "accept" | "reject";
  /** The adjusted result, for an Admin. */
  result?: object;
  /** Accept it although the right result seems to be recorded already. */
  keep?: boolean;
}

export type SettleReply =
  /** `correctionId`: the corrected Match that replaces it, if one does. */
  | { kind: "settled"; message: string; correctionId: string | null }
  | { kind: "duplicate"; text: string }
  | { kind: "refused"; message: string };

const FAILED = "Something went wrong. Please try again.";

const DONE: Record<string, string> = {
  accepted: "Accepted. The Match is corrected, and Ratings will update in a moment.",
  adjusted: "Adjusted and accepted. The Match is corrected, and Ratings will update in a moment.",
  rejected: "Rejected. The Match stays as it was recorded.",
};

export const acceptButton =
  "rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-40";

export async function sendSettlement(url: string, request: SettleRequest): Promise<SettleReply> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    const data = (await res.json().catch(() => ({}))) as {
      outcome?: string;
      correctionId?: string | null;
      error?: string;
      message?: string;
      duplicates?: { existing?: EarlierMatchSummary }[];
    };
    if (res.ok) {
      const alreadyRight = data.outcome === "accepted" && data.correctionId === null;
      const message = alreadyRight
        ? "Accepted. The Match already had this result, so nothing changed."
        : (DONE[data.outcome ?? ""] ?? "Settled.");
      return { kind: "settled", message, correctionId: data.correctionId ?? null };
    }
    const message = data.message ?? FAILED;
    if (data.error !== "duplicate_match") return { kind: "refused", message };
    const existing = data.duplicates?.[0]?.existing;
    return { kind: "duplicate", text: existing ? duplicateWarningText(existing) : message };
  } catch {
    return { kind: "refused", message: FAILED };
  }
}
