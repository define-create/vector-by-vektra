"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import BottomNav from "@/components/nav/BottomNav";
import { TopBar } from "@/components/TopBar";
import { TAB_HOME, type FromTab } from "@/components/nav/from-tab";

/**
 * A page opened from a tab (docs/design.md › The header), such as a Match's page: the top bar with
 * Back and the page's title in place of the header, the page, and the tab bar with the tab it was
 * opened from still lit. Back returns to where the page was opened in the app, or to that tab's
 * first screen for a page opened from outside it, such as a shared link, so Back never leaves Vector.
 */
export function TabPage({ title, tab, openedInApp, children }: {
  title: string;
  tab: FromTab;
  /** Whether one of the app's own screens opened the page, so going back stays in the app. */
  openedInApp: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const goBack = () => (openedInApp && window.history.length > 1 ? router.back() : router.push(TAB_HOME[tab]));
  return (
    // One screen tall, less the test-site strip when there is one, as the tab screens are.
    <div className="flex h-[calc(100dvh_-_var(--test-strip-height,0px))] flex-col overflow-hidden">
      <div className="mx-auto w-full max-w-xl">
        <TopBar title={title} back={goBack} />
      </div>
      <main className="mx-auto w-full min-w-0 max-w-xl flex-1 overflow-x-hidden overflow-y-auto pb-tab-rise">{children}</main>
      <BottomNav open={tab} />
    </div>
  );
}
