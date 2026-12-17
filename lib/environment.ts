/**
 * Where the app is running, and everything that depends on it.
 *
 * - production: Vercel production.
 * - preview:    any Vercel Preview, including staging on feature/dev.
 * - local:      a developer's machine (also `vercel dev`).
 *
 * This is the only module that reads Vercel's environment variables.
 * Anything that isn't clearly production is treated as a test site:
 * it shows the strip and isn't indexed.
 */

export type EnvironmentName = "production" | "preview" | "local";

export interface AppEnvironment {
  name: EnvironmentName;
  isProduction: boolean;
  /** Origin for links in emails and invites, with no trailing slash. */
  baseUrl: string;
  /** Show "Test site, not real results" at the top of every page. */
  showTestStrip: boolean;
  /** Whether search engines may index pages. */
  allowIndexing: boolean;
  /** A Redis key for a counter, prefixed so environments never share one. */
  counterKey: (key: string) => string;
}

type Vars = Record<string, string | undefined>;

function nameOf(vars: Vars): EnvironmentName {
  if (vars.VERCEL_ENV === "production") return "production";
  if (vars.VERCEL_ENV === "development") return "local";
  // On Vercel, anything else (preview, unknown, missing) is a test site.
  if (vars.VERCEL_ENV || vars.VERCEL) return "preview";
  return "local";
}

function https(host: string | undefined): string | undefined {
  return host ? `https://${host}` : undefined;
}

function baseUrlOf(name: EnvironmentName, vars: Vars): string {
  const url =
    name === "production"
      ? // The auth URL is what production links use today; keep it first.
        vars.NEXTAUTH_URL || https(vars.VERCEL_PROJECT_PRODUCTION_URL) || https(vars.VERCEL_URL)
      : name === "preview"
        ? // The branch URL, never the auth URL: a Preview-wide one may point at production.
          https(vars.VERCEL_BRANCH_URL) || https(vars.VERCEL_URL)
        : undefined;
  return (url || `http://localhost:${vars.PORT || "3000"}`).replace(/\/+$/, "");
}

export function resolveEnvironment(vars: Vars): AppEnvironment {
  const name = nameOf(vars);
  const isProduction = name === "production";
  return {
    name,
    isProduction,
    baseUrl: baseUrlOf(name, vars),
    showTestStrip: !isProduction,
    allowIndexing: isProduction,
    counterKey: (key) => `${name}:${key}`,
  };
}

export const environment: AppEnvironment = resolveEnvironment(process.env);
