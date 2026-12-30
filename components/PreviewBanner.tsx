import { Notice } from "@/components/Notice";

/**
 * Shown to new users while the demo preview is active: an Information notice (#120) that stays at
 * the top. It can't be closed: it goes once the user crosses the match threshold (PRD §4.5).
 */
export function PreviewBanner() {
  return (
    <Notice kind="info" title="Example dashboard" className="sticky top-0 z-20 mx-4 mt-2">
      This is what your dashboard will look like after a few matches. Start playing to make it yours.
    </Notice>
  );
}
