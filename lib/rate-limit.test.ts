/**
 * Every rate limiter's counters are kept apart by environment, so testing on
 * staging never locks a real user out of production.
 */

const prefixes: string[] = [];

jest.mock("@upstash/redis", () => ({ Redis: jest.fn() }));
jest.mock("@upstash/ratelimit", () => {
  const Ratelimit = jest.fn().mockImplementation((options: { prefix: string }) => {
    prefixes.push(options.prefix);
    return {};
  });
  Object.assign(Ratelimit, { slidingWindow: jest.fn() });
  return { Ratelimit };
});

function loadWith(vars: Record<string, string>) {
  prefixes.length = 0;
  const saved = { ...process.env };
  delete process.env.VERCEL;
  delete process.env.VERCEL_ENV;
  Object.assign(process.env, vars);
  let mod: typeof import("./rate-limit") | undefined;
  jest.isolateModules(() => {
    mod = jest.requireActual<typeof import("./rate-limit")>("./rate-limit");
  });
  process.env = saved;
  return mod!;
}

describe("rate limiters", () => {
  it.each([
    ["production", { VERCEL: "1", VERCEL_ENV: "production" }],
    ["preview", { VERCEL: "1", VERCEL_ENV: "preview" }],
    ["local", {}],
  ])("prefix every limiter with %s", (name, vars) => {
    loadWith(vars);
    expect(prefixes.length).toBe(6);
    for (const prefix of prefixes) {
      expect(prefix.startsWith(`${name}:rl:`)).toBe(true);
    }
  });

  it("prefix other counters with the environment too", () => {
    const { counterKey } = loadWith({ VERCEL: "1", VERCEL_ENV: "preview" });
    expect(counterKey("match-anomaly:user-1")).toBe("preview:match-anomaly:user-1");
  });
});
