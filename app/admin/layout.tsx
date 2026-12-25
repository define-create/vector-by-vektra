import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { isAdminOf } from "@/lib/services/club-roles";

const NAV_LINKS = [
  { href: "/admin", label: "Dashboard" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  // The real check: proxy.ts only reads the session's hint (#77).
  if (!session?.user?.id || !(await isAdminOf(prisma, session.user.id, FOUNDERS_CLUB_ID))) {
    redirect("/");
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50">
      {/* Admin top nav */}
      <nav className="border-b border-zinc-800 bg-zinc-900 px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <span className="text-sm font-bold tracking-widest text-zinc-400 uppercase">
            Vector Admin
          </span>
          <div className="flex items-center gap-1 overflow-x-auto">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              >
                {link.label}
              </Link>
            ))}
            <Link
              href="/command"
              className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
            >
              ← Home
            </Link>
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}
