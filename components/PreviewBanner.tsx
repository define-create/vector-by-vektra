import { Notice } from "@/components/Notice";

/**
 * Shown to new users while the demo preview is active: an Information notice (#120) that stays at
 * the top. It can't be closed: it goes once the user crosses the match threshold (PRD §4.5).
 */
export function PreviewBanner() {
  return (
    <div className="sticky top-0 z-20 px-4 pt-2">
      <Notice kind="info" title="Example dashboard" stays>
        This is what your dashboard will look like after a few matches. Start playing to make it yours.
      </Notice>
    </div>
  );
}
