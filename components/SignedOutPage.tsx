import type { ReactNode } from "react";
import { ButtonLink } from "@/components/Button";
import { SignedOutTopBar } from "@/components/SignedOutTopBar";

/**
 * The signed-out layout (docs/design.md › Signed-out pages): the top bar, then the title (the
 * Title style) and a line in Body zinc-300, then the page's own part, and the other way in at the
 * bottom. A line in Caption may come above the title, such as who sent an Invite. It fills the phone's screen, less the test-site strip where there is one. A page that is
 * all one empty screen, such as a join link that no longer works, has no title of its own.
 */
export function SignedOutPage({ back, above, title, line, children, otherWaysIn }: {
  /** Where the top bar's Back goes, where there's a step to go back to. */
  back?: string | (() => void);
  /** A line in Caption zinc-400 above the title. */
  above?: ReactNode;
  title?: ReactNode;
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
          {above && <p className="mt-3 text-caption text-meta">{above}</p>}
          {title && <h1 className={`${above ? "mt-2" : "mt-3"} text-title`}>{title}</h1>}
          {line && <p className="mt-2.5 text-body text-sub">{line}</p>}
          {children && <div className={`${title ? "mt-8" : "mt-3"} flex flex-col gap-4`}>{children}</div>}
          {otherWaysIn && <div className="mt-auto flex flex-col gap-3 pt-8">{otherWaysIn}</div>}
        </main>
      </div>
    </div>
  );
}

/** The other way in (docs/design.md › Signed-out pages): a zinc-400 question, then a quiet action. */
export function OtherWayIn({ question, href, children }: { question: ReactNode; href: string; children: ReactNode }) {
  return (
    <p className="flex items-center justify-center gap-1 text-small text-meta">
      {question}
      <ButtonLink kind="quiet" small href={href}>
        {children}
      </ButtonLink>
    </p>
  );
}
