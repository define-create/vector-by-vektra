import { type Metadata } from "next";
import { notFound } from "next/navigation";
import { SharedPodium, podiumSubtitle } from "@/components/events/SharedPodium";
import { countPodiumView, findPodiumShare } from "@/lib/services/podium-share";
import { environment } from "@/lib/environment";

// A shared Podium (#106): open to anyone with the link, signed in or not.

type Params = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { token } = await params;
  const snapshot = await findPodiumShare(token);
  if (!snapshot) return { title: "Podium not found — Vector" };

  const title = `${snapshot.event} Podium — Vector`;
  const description = podiumSubtitle(snapshot);
  // A full URL: chat apps fetch the picture from outside, with no page to resolve it against.
  const image = { url: `${environment.baseUrl}/api/og/podium/${token}`, width: 1200, height: 630 };
  return {
    title,
    description,
    openGraph: { title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

export default async function SharedPodiumPage({ params }: Params) {
  const { token } = await params;
  const snapshot = await findPodiumShare(token);
  if (!snapshot) notFound();

  countPodiumView(token);
  return <SharedPodium snapshot={snapshot} />;
}
