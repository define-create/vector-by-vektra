export default function Template({ children }: { children: React.ReactNode }) {
  // Every tab screen leaves room at its bottom for the round Match button, which rises above the
  // tab bar. An Enter Match screen instead fills the screen down to the bar, scrolls inside
  // itself, and leaves that room in its own colour (pb-tab-rise on its shell).
  return <div className="page-enter pb-tab-rise has-[>.enter-screen]:h-full has-[>.enter-screen]:pb-0">{children}</div>;
}
