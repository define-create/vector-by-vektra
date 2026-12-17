import { resolveEnvironment } from "./environment";

// Vercel's system variables, as a Vercel deployment sees them. Made-up hosts.
const PROD_HOST = "vector.example.com";
const onVercel = (vars: Record<string, string>) => ({ VERCEL: "1", ...vars });

describe("resolveEnvironment", () => {
  describe("production on Vercel", () => {
    const env = resolveEnvironment(
      onVercel({
        VERCEL_ENV: "production",
        VERCEL_PROJECT_PRODUCTION_URL: PROD_HOST,
        VERCEL_URL: "vector-abc123.vercel.app",
        VERCEL_BRANCH_URL: "vector-git-main.vercel.app",
        NEXTAUTH_URL: `https://${PROD_HOST}`,
      }),
    );

    it("is production, with no strip and indexing allowed", () => {
      expect(env.name).toBe("production");
      expect(env.isProduction).toBe(true);
      expect(env.showTestStrip).toBe(false);
      expect(env.allowIndexing).toBe(true);
    });

    it("links to the production URL", () => {
      expect(env.baseUrl).toBe(`https://${PROD_HOST}`);
    });

    it("prefixes counters with production", () => {
      expect(env.counterKey("rl:sign-in")).toBe("production:rl:sign-in");
    });
  });

  describe("a Preview of feature/dev", () => {
    const env = resolveEnvironment(
      onVercel({
        VERCEL_ENV: "preview",
        VERCEL_GIT_COMMIT_REF: "feature/dev",
        VERCEL_URL: "vector-def456.vercel.app",
        VERCEL_BRANCH_URL: "vector-git-feature-dev.vercel.app",
        VERCEL_PROJECT_PRODUCTION_URL: PROD_HOST,
        NEXTAUTH_URL: "https://vector-git-feature-dev.vercel.app",
      }),
    );

    it("is a preview, with the strip and no indexing", () => {
      expect(env.name).toBe("preview");
      expect(env.isProduction).toBe(false);
      expect(env.showTestStrip).toBe(true);
      expect(env.allowIndexing).toBe(false);
    });

    it("links to the branch URL", () => {
      expect(env.baseUrl).toBe("https://vector-git-feature-dev.vercel.app");
    });

    it("prefixes counters with preview, apart from production", () => {
      expect(env.counterKey("rl:sign-in")).toBe("preview:rl:sign-in");
    });
  });

  describe("a Preview of another branch", () => {
    const env = resolveEnvironment(
      onVercel({
        VERCEL_ENV: "preview",
        VERCEL_GIT_COMMIT_REF: "try/new-entry",
        VERCEL_URL: "vector-ghi789.vercel.app",
        VERCEL_BRANCH_URL: "vector-git-try-new-entry.vercel.app",
        VERCEL_PROJECT_PRODUCTION_URL: PROD_HOST,
        // A Preview-wide auth URL that points at production must not leak into links.
        NEXTAUTH_URL: `https://${PROD_HOST}`,
      }),
    );

    it("is a preview with the strip and no indexing", () => {
      expect(env.name).toBe("preview");
      expect(env.showTestStrip).toBe(true);
      expect(env.allowIndexing).toBe(false);
    });

    it("links to its own branch URL, never production", () => {
      expect(env.baseUrl).toBe("https://vector-git-try-new-entry.vercel.app");
    });
  });

  describe("local", () => {
    it("is local, with the strip and no indexing, linking to localhost", () => {
      const env = resolveEnvironment({ NEXTAUTH_URL: "http://localhost:3000" });
      expect(env.name).toBe("local");
      expect(env.isProduction).toBe(false);
      expect(env.showTestStrip).toBe(true);
      expect(env.allowIndexing).toBe(false);
      expect(env.baseUrl).toBe("http://localhost:3000");
      expect(env.counterKey("rl:feedback")).toBe("local:rl:feedback");
    });

    it("uses the port the dev server runs on", () => {
      expect(resolveEnvironment({ PORT: "3100" }).baseUrl).toBe("http://localhost:3100");
    });

    it("never links to production, even if the local auth URL points there", () => {
      const env = resolveEnvironment({ NEXTAUTH_URL: `https://${PROD_HOST}` });
      expect(env.baseUrl).toBe("http://localhost:3000");
    });

    it("treats `vercel dev` as local", () => {
      expect(resolveEnvironment({ VERCEL_ENV: "development" }).name).toBe("local");
    });
  });

  describe("missing variables", () => {
    it("is local when nothing is set", () => {
      const env = resolveEnvironment({});
      expect(env.name).toBe("local");
      expect(env.baseUrl).toBe("http://localhost:3000");
    });

    it("is never production on Vercel without VERCEL_ENV", () => {
      const env = resolveEnvironment(onVercel({ VERCEL_URL: "vector-abc123.vercel.app" }));
      expect(env.name).toBe("preview");
      expect(env.showTestStrip).toBe(true);
      expect(env.allowIndexing).toBe(false);
    });

    it("is never production for an unknown VERCEL_ENV", () => {
      expect(resolveEnvironment(onVercel({ VERCEL_ENV: "staging" })).name).toBe("preview");
    });

    it("falls back to the deployment URL on a Preview without a branch URL", () => {
      const env = resolveEnvironment(
        onVercel({ VERCEL_ENV: "preview", VERCEL_URL: "vector-def456.vercel.app" }),
      );
      expect(env.baseUrl).toBe("https://vector-def456.vercel.app");
    });

    it("falls back to Vercel's production domain when production has no auth URL", () => {
      const env = resolveEnvironment(
        onVercel({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: PROD_HOST }),
      );
      expect(env.baseUrl).toBe(`https://${PROD_HOST}`);
    });

    it("drops a trailing slash from the base URL", () => {
      const env = resolveEnvironment(
        onVercel({ VERCEL_ENV: "production", NEXTAUTH_URL: `https://${PROD_HOST}/` }),
      );
      expect(env.baseUrl).toBe(`https://${PROD_HOST}`);
    });
  });
});
