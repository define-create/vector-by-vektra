import { environment } from "@/lib/environment";

/**
 * Outside production, tell every crawler to stay out.
 * Production has never served a robots.txt; it still doesn't.
 */
export function GET() {
  if (environment.isProduction) {
    return new Response("Not Found", { status: 404 });
  }
  return new Response("User-agent: *\nDisallow: /\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
