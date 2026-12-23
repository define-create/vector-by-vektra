import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import WelcomeForm from "./WelcomeForm";

// A new Account is asked for its name once (#56): see WelcomeForm.
export default async function WelcomePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/sign-in");
  return <WelcomeForm initialName={session.user.name ?? ""} />;
}
