import BottomNav from "@/components/nav/BottomNav";
import TopHeader from "@/components/nav/TopHeader";

export default function TabsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // One screen tall, less the test-site strip when there is one (0 in production).
    <div className="flex h-[calc(100dvh_-_var(--test-strip-height,0px))] flex-col overflow-hidden">
      <TopHeader />
      {/* Main content scrolls within this container — header and footer are part of flex flow */}
      <main className="flex-1 min-w-0 overflow-x-hidden overflow-y-auto mx-auto w-full max-w-xl">{children}</main>
      <BottomNav />
    </div>
  );
}
