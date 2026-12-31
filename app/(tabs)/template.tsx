export default function Template({ children }: { children: React.ReactNode }) {
  // Every tab screen leaves room at its bottom for the round Match button, which rises above the
  // tab bar. An Enter Match screen instead fills the screen down to the bar, scrolls inside
  // itself, and leaves that room in its own colour (pb-tab-rise on its shell). A screen marked
  // fill-screen, such as Home, is at least as tall as the space, so its last part can sit at the
  // bottom (#142).
  return (
    <div className="page-enter pb-tab-rise has-[>.enter-screen]:h-full has-[>.enter-screen]:pb-0 has-[>.fill-screen]:flex has-[>.fill-screen]:min-h-full has-[>.fill-screen]:flex-col">
      {children}
    </div>
  );
}
