/** Placeholder in the shape of the Steps layout: top line, summary, question, name grid. */
export default function EnterLoading() {
  return (
    <div className="flex flex-col gap-3 px-3.5 pt-2 pb-3 animate-pulse">
      {/* Top line: Event, Type-or-photo, light/dark */}
      <div className="flex min-h-10 items-center gap-2">
        <div className="h-4 flex-1 rounded-full bg-zinc-800" />
        <div className="h-8 w-16 rounded-full bg-zinc-800" />
        <div className="h-[38px] w-[38px] rounded-full bg-zinc-800" />
      </div>

      {/* Summary line */}
      <div className="h-9 rounded-full bg-zinc-800/60" />

      {/* Question */}
      <div className="mt-1 h-7 w-3/4 rounded-full bg-zinc-800" />

      {/* Name grid */}
      <div className="grid grid-cols-2 gap-[9px]">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-[54px] rounded-card bg-zinc-800/60" />
        ))}
      </div>
    </div>
  );
}
