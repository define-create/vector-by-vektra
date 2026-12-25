import type { Metadata } from "next";
import { connection } from "next/server";
import { DemoMatchup } from "@/components/demo/DemoMatchup";
import { loadDemoMatchup } from "@/lib/demo/screens";

export const metadata: Metadata = { title: "Vector demo: Matchup Projection" };

type Params = Record<"partner" | "opp1" | "opp2", string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/** The public demo's Matchup Projection (#75): the Players chosen come in the address. */
export default async function DemoMatchupPage({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const p = await searchParams;
  return <DemoMatchup {...await loadDemoMatchup(new Date(), { partner: one(p.partner), opp1: one(p.opp1), opp2: one(p.opp2) })} />;
}
