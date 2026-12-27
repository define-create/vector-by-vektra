import { ImageResponse } from "next/og";
import { type NextRequest } from "next/server";
import { findPodiumShare } from "@/lib/services/podium-share";
import { eventSize, formatClubDay } from "@/lib/podium-words";

// GET /api/og/podium/<token>: a shared Podium's preview picture (#106), as
// steps like the app's Podium. Node, not Edge: it reads the snapshot itself,
// so no names travel in the URL. Satori allows flexbox and inline styles only.

export const runtime = "nodejs";

const BG = "#09090b";
const STEP = "#27272a";
const BORDER = "#27272a";
const T1 = "#fafafa";
const T2 = "#a1a1aa";
const T3 = "#71717a";
const EM = "#10b981";
const MEDALS = {
  1: { label: "GOLD", color: "#fbbf24", height: 150 },
  2: { label: "SILVER", color: "#d4d4d8", height: 105 },
  3: { label: "BRONZE", color: "#fb923c", height: 70 },
} as const;
const MAX_NAMES_PER_STEP = 3;

let geistFont: ArrayBuffer | null = null;

async function loadGeistFont(reqUrl: string): Promise<ArrayBuffer> {
  if (geistFont) return geistFont;
  const res = await fetch(`${new URL(reqUrl).origin}/fonts/geist-400.ttf`);
  if (!res.ok) throw new Error(`Font fetch failed: ${res.status}`);
  geistFont = await res.arrayBuffer();
  return geistFont;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const snapshot = await findPodiumShare(token);
  if (!snapshot) return new Response("Not found", { status: 404 });
  const font = await loadGeistFont(req.url);

  const step = (rank: 1 | 2 | 3) => {
    const people = snapshot.podium.filter((p) => p.rank === rank);
    const shown = people.slice(0, MAX_NAMES_PER_STEP);
    const hidden = people.length - shown.length;
    const medal = MEDALS[rank];
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, marginBottom: 12 }}>
          {shown.map((p) => (
            <div key={p.displayName} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <span style={{ fontSize: 28, color: T1 }}>{p.displayName}</span>
              <span style={{ fontSize: 20, color: T2 }}>{`${p.wins}W – ${p.losses}L`}</span>
            </div>
          ))}
          {hidden > 0 && <span style={{ fontSize: 18, color: T3 }}>{`+${hidden} more`}</span>}
        </div>
        <div
          style={{
            width: "100%",
            height: medal.height,
            background: STEP,
            borderRadius: "12px 12px 0 0",
            display: "flex",
            justifyContent: "center",
            paddingTop: 14,
          }}
        >
          {people.length > 0 && (
            <span style={{ fontSize: 20, color: medal.color, letterSpacing: "0.1em" }}>{medal.label}</span>
          )}
        </div>
      </div>
    );
  };

  const subtitle = [formatClubDay(snapshot.date), snapshot.club].filter(Boolean).join(" · ");

  return new ImageResponse(
    (
      <div
        style={{
          width: 1200,
          height: 630,
          background: BG,
          display: "flex",
          flexDirection: "column",
          padding: "48px 64px",
          fontFamily: "'Geist', sans-serif",
          border: `1px solid ${BORDER}`,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 52, color: T1 }}>{snapshot.event}</span>
            <span style={{ fontSize: 24, color: T2, marginTop: 6 }}>{subtitle}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 14, height: 14, borderRadius: 7, background: EM }} />
            <span style={{ fontSize: 26, color: T1 }}>Vector</span>
          </div>
        </div>

        <div style={{ flex: 1, display: "flex", alignItems: "flex-end", gap: 8, padding: "0 120px" }}>
          {step(2)}
          {step(1)}
          {step(3)}
        </div>

        <span style={{ fontSize: 20, color: T3, marginTop: 16, alignSelf: "center" }}>
          {eventSize(snapshot.players, snapshot.matches, " · ")}
        </span>
      </div>
    ),
    { width: 1200, height: 630, fonts: [{ name: "Geist", data: font, weight: 400, style: "normal" }] },
  );
}
