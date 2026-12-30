import type { ReactNode } from "react";
import { SignedOutTopBar } from "@/components/SignedOutTopBar";

/**
 * The signed-out layout (docs/design.md › Signed-out pages): the top bar, then the title (the
 * Title style) and a line in Body zinc-300, then the page's own part, and the other way in at the
 * bottom. It fills the phone's screen, less the test-site strip where there is one.
 */
export function SignedOutPage({ back, title, line, children, otherWaysIn }: {
  /** Where the top bar's Back goes, where there's a step to go back to. */
  back?: string | (() => void);
  title: ReactNode;
  line?: ReactNode;
  children?: ReactNode;
  /** The other way in, at the foot of the screen. */
  otherWaysIn?: ReactNode;
}) {
  return (
    <div className="flex min-h-[calc(100dvh_-_var(--test-strip-height,0px))] justify-center">
      <div className="flex w-full max-w-sm flex-col">
        <SignedOutTopBar back={back} />
        <main className="flex flex-1 flex-col px-5 pb-7 pt-3">
          <h1 className="mt-3 text-title">{title}</h1>
          {line && <p className="mt-2.5 text-body text-sub">{line}</p>}
          {children && <div className="mt-8 flex flex-col gap-4">{children}</div>}
          {otherWaysIn && <div className="mt-auto flex flex-col gap-3 pt-8">{otherWaysIn}</div>}
        </main>
      </div>
    </div>
  );
}
