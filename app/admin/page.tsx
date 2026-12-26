import Link from "next/link";

const LINKS = [
  {
    href: "/admin/tournament",
    title: "Events",
    description: "View an event's leaderboard, podium and matches by tag.",
  },
  {
    href: "/admin/matches",
    title: "Void / Edit Matches",
    description: "Search, edit, or void match records.",
  },
  {
    href: "/admin/disputes",
    title: "Open Disputes",
    description: "Accept, adjust or reject the results Players say are right.",
  },
  {
    href: "/admin/merge-requests",
    title: "Merge review requests",
    description: "Approve or decline merges that need a second look.",
  },
  {
    href: "/admin/recorded-twice",
    title: "Recorded twice?",
    description: "Matches that may be one Match recorded twice, after a Club merge or a Player merge.",
  },
  {
    href: "/admin/players",
    title: "Merge / Edit Players",
    description: "Merge duplicate profiles or edit player display names.",
  },
  {
    href: "/admin/tags",
    title: "Tags",
    description: "Rename or merge event tags across all matches.",
  },
  {
    href: "/admin/join-link",
    title: "Join link",
    description: "Show the Club's join link and QR code to bring newcomers in.",
  },
  {
    href: "/admin/club",
    title: "Members and the Club",
    description: "Remove a Member, make a Club merge, or close or delete the Club.",
  },
  {
    href: "/admin/honours",
    title: "Honours",
    description: "Give a Member an Honour shown with their name in this Club, or take one back.",
  },
  {
    href: "/admin/roles",
    title: "Admins and Scorekeepers",
    description: "Choose who runs the Club, and who can record Matches they didn't play in.",
  },
  {
    href: "/admin/recompute",
    title: "Recompute Ratings",
    description: "Trigger a manual rating recompute or view run status.",
  },
  {
    href: "/admin/audit",
    title: "Audit Log",
    description: "Read-only record of all admin actions.",
  },
];

export default function AdminIndexPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-zinc-50">Admin Dashboard</h1>
      <div className="grid grid-cols-2 gap-3">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-xl border border-zinc-800 bg-zinc-900 p-3 hover:border-zinc-600 hover:bg-zinc-800 transition-colors"
          >
            <p className="font-semibold text-zinc-100">{link.title}</p>
            <p className="mt-1 text-sm text-zinc-400">{link.description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
