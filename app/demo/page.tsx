import type { Metadata } from "next";
import { connection } from "next/server";
import { DemoHome } from "@/components/demo/DemoHome";
import { loadDemoHome } from "@/lib/demo/screens";

export const metadata: Metadata = { title: "Vector demo" };

/** The public demo's Home (#74): invented data, open without signing in. */
export default async function DemoHomePage() {
  // At request time, so the invented Matches are always recent.
  await connection();
  return <DemoHome {...await loadDemoHome()} />;
}
