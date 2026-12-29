export default function Template({ children }: { children: React.ReactNode }) {
  // Enter Match fills the screen down to the tab bar and scrolls inside itself; other screens
  // grow with what they show, so the tabs layout's room for the round Match button stays below them.
  return <div className="page-enter has-[>.enter-screen]:h-full">{children}</div>;
}
