/**
 * What every page carries, by environment: the test-site strip and the
 * search-engine rules. Production must look exactly as it did before.
 */
import { renderToStaticMarkup } from "react-dom/server";
import type { Metadata } from "next";
import { RELOAD_ON_NEW_VERSION } from "@/lib/new-version-reload";

jest.mock("next/font/google", () => ({ Geist: () => ({ variable: "font-geist" }) }));
jest.mock("./globals.css", () => ({}));
jest.mock("./providers", () => ({
  Providers: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

type LayoutModule = {
  default: (props: { children: React.ReactNode }) => React.ReactElement;
  metadata: Metadata;
};

function loadLayout(vars: Record<string, string>): LayoutModule {
  const saved = { ...process.env };
  delete process.env.VERCEL;
  delete process.env.VERCEL_ENV;
  Object.assign(process.env, vars);
  let mod: LayoutModule | undefined;
  jest.isolateModules(() => {
    mod = jest.requireActual<LayoutModule>("./layout");
  });
  process.env = saved;
  return mod!;
}

function renderPage(mod: LayoutModule) {
  const RootLayout = mod.default;
  return renderToStaticMarkup(
    <RootLayout>
      <p>Page content</p>
    </RootLayout>,
  );
}

const STRIP = "Test site, not real results";

describe("root layout in production", () => {
  const mod = loadLayout({ VERCEL: "1", VERCEL_ENV: "production" });

  it("shows no strip and sets no strip height", () => {
    const html = renderPage(mod);
    expect(html).not.toContain(STRIP);
    expect(html).not.toContain("--test-strip-height");
    expect(html).toContain("Page content");
  });

  it("reloads itself onto a new version that went live while it was open (in its head, before the page)", () => {
    const html = renderPage(mod);
    const head = html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
    expect(head).toContain(`<script>${RELOAD_ON_NEW_VERSION}</script>`);
  });

  it("lets search engines index pages, as before", () => {
    expect(mod.metadata).toEqual({
      title: "Vector by Vektra",
      description: "Pickleball rating and trajectory tracking",
    });
  });
});

describe.each([
  ["a Preview", { VERCEL: "1", VERCEL_ENV: "preview" }],
  ["local", {}],
])("root layout on %s", (_label, vars) => {
  const mod = loadLayout(vars);

  it("shows the strip above the page", () => {
    const html = renderPage(mod);
    expect(html).toContain(STRIP);
    expect(html.indexOf(STRIP)).toBeLessThan(html.indexOf("Page content"));
    expect(html).toContain("--test-strip-height:1.75rem");
  });

  it("tells search engines not to index or follow", () => {
    expect(mod.metadata.robots).toEqual({ index: false, follow: false });
  });
});
