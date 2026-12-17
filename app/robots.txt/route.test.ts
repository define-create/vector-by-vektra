function loadRoute(vars: Record<string, string>) {
  const saved = { ...process.env };
  delete process.env.VERCEL;
  delete process.env.VERCEL_ENV;
  Object.assign(process.env, vars);
  let mod: typeof import("./route") | undefined;
  jest.isolateModules(() => {
    mod = jest.requireActual<typeof import("./route")>("./route");
  });
  process.env = saved;
  return mod!;
}

describe("GET /robots.txt", () => {
  it.each([
    ["a Preview", { VERCEL: "1", VERCEL_ENV: "preview" }],
    ["local", {}],
  ])("disallows everything on %s", async (_label, vars) => {
    const res = loadRoute(vars).GET();
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("User-agent: *\nDisallow: /\n");
  });

  it("isn't served in production, as before", () => {
    const res = loadRoute({ VERCEL: "1", VERCEL_ENV: "production" }).GET();
    expect(res.status).toBe(404);
  });
});
