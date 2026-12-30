"use client";

import { useState } from "react";
import BottomNav from "@/components/nav/BottomNav";
import { BottomSheet } from "@/components/BottomSheet";
import { Button, ButtonLink } from "@/components/Button";

/**
 * The Demo's tab bar (#132, #133): the app's, with Home and Stats in the Demo. The Demo saves
 * nothing, so Match opens a sheet that says what recording is, and offers Start.
 */
export function DemoTabBar({ tab }: { tab: "home" | "stats" }) {
  const [explaining, setExplaining] = useState(false);
  const close = () => setExplaining(false);
  return (
    <>
      <BottomNav links={{ home: "/demo", stats: "/demo/stats" }} open={tab} onMatch={() => setExplaining(true)} />
      {explaining && (
        <BottomSheet title="Record a Match" onClose={close}>
          <div className="flex flex-col gap-3.5">
            <p className="text-body text-sub">
              In your own Club, this is where a Match goes in: pick the four Players, type the score, done. The Demo saves
              nothing, so it stops here.
            </p>
            <ButtonLink kind="main" full href="/start">
              Start tracking your games
            </ButtonLink>
            <Button kind="quiet" muted full onClick={close}>
              Keep looking around
            </Button>
          </div>
        </BottomSheet>
      )}
    </>
  );
}
