import Link from "next/link";

/** The "Demo" label on every demo screen (#74): the same look as "Example". */
export function DemoTag() {
  return (
    <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-widest text-amber-300">
      Demo
    </span>
  );
}

const TABS = [
  { key: "home", label: "Home", href: "/demo" },
  { key: "leaderboards", label: "Leaderboards", href: "/demo/leaderboards" },
] as const;

/**
 * Every demo screen (#74): the invented Club's name, "Demo", a banner saying
 * nothing is saved, and the way back to sign in. There's nothing to record,
 * dispute or claim, so the app's own header and tabs aren't here.
 */
export function DemoFrame({
  clubName,
  active,
  children,
}: {
  clubName: string;
  active: (typeof TABS)[number]["key"];
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-zinc-800 bg-zinc-950">
        <div className="mx-auto flex h-14 w-full max-w-xl items-center justify-between px-5">
          <div className="flex items-center gap-2">
            <div className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span className="text-base font-bold text-zinc-50">Vector</span>
          </div>
          <span className="text-sm font-medium text-zinc-400">{clubName}</span>
          <DemoTag />
        </div>
      </header>

      <div className="mx-auto w-full max-w-xl">
        <div className="mx-4 mt-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 flex items-start gap-3">
          <span className="text-amber-400 text-base leading-none mt-0.5">✦</span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-amber-100 leading-tight">Demo</p>
            <p className="text-xs text-amber-200/70 leading-snug mt-0.5">
              An invented Club after six months of play. Nothing you do here is saved.
            </p>
          </div>
        </div>

        <nav aria-label="Demo screens" className="flex gap-2 px-5 pt-4">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={t.href}
              aria-current={t.key === active ? "page" : undefined}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                t.key === active ? "bg-zinc-100 text-zinc-900" : "bg-zinc-800 text-zinc-300"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        <main>{children}</main>

        <footer className="px-5 pb-10 pt-4 text-center text-sm text-zinc-500">
          <p>To use Vector with your group, ask someone in it for their Club&apos;s link.</p>
          <p className="mt-2">
            Already playing?{" "}
            <Link href="/sign-in" className="text-zinc-300 hover:text-white">
              Sign in
            </Link>
          </p>
        </footer>
      </div>
    </div>
  );
}
