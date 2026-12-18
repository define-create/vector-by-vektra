import { useEffect, useRef } from "react";

const MARK = "vectorReview";

/**
 * While `active`, leaving the screen asks first: `onLeave` gets a way to carry
 * on to the link that was tapped, or null for the phone's Back. Closing or
 * reloading the page shows the browser's own question.
 */
export function useLeaveGuard(active: boolean, onLeave: (carryOn: (() => void) | null) => void) {
  const ask = useRef(onLeave);
  useEffect(() => {
    ask.current = onLeave;
  });

  useEffect(() => {
    if (!active) return;
    let lettingGo = false;

    const onUnload = (e: BeforeUnloadEvent) => {
      if (!lettingGo) e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (lettingGo || !(link instanceof HTMLAnchorElement)) return;
      if (link.target === "_blank" || e.ctrlKey || e.metaKey || e.shiftKey) return; // opens beside this page
      e.preventDefault();
      e.stopPropagation();
      ask.current(() => {
        lettingGo = true;
        link.click();
      });
    };
    // Back leaves this extra history entry first, not the page.
    const holdBack = () => {
      if (!window.history.state?.[MARK]) window.history.pushState({ [MARK]: true }, "", window.location.href);
    };
    const onPop = () => {
      holdBack();
      ask.current(null);
    };

    holdBack();
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("popstate", onPop);
    window.addEventListener("click", onClick, true); // on window: before React sees the tap
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("click", onClick, true);
    };
  }, [active]);
}
