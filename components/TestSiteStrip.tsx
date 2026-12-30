/**
 * The strip at the top of every page outside production. Its height is
 * TEST_STRIP_HEIGHT, which full-screen layouts subtract through the
 * --test-strip-height CSS variable that the root layout sets.
 */
export const TEST_STRIP_HEIGHT = "1.75rem";

export default function TestSiteStrip() {
  return (
    <div
      role="note"
      className="flex items-center justify-center bg-amber-400 px-3 text-caption font-semibold text-zinc-950"
      style={{ height: TEST_STRIP_HEIGHT }}
    >
      Test site, not real results
    </div>
  );
}
