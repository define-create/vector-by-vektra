/**
 * Marks a card that shows example data, so a new Player never mistakes it for
 * their own (#71). Same amber as the Example dashboard banner.
 */
export function ExampleTag() {
  return (
    <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-widest text-amber-300">
      Example
    </span>
  );
}
