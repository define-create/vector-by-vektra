/**
 * A page left open while a new version goes live asks for its own version's files, which the
 * address no longer has. Without them it loses its look or stops with "Application error". The
 * page reloads itself once, onto the new version.
 */
import { RELOAD_ON_NEW_VERSION } from "./new-version-reload";

type Listener = (event: { target: unknown }) => void;

/** A page with the script run on it, and what the script did. */
function pageWithScript() {
  const listeners: Listener[] = [];
  const stored = new Map<string, string>();
  const page = {
    addEventListener: (type: string, listener: Listener, capture?: boolean) => {
      // Missing files don't bubble, so only a listener that captures hears them.
      if (type === "error" && capture === true) listeners.push(listener);
    },
    sessionStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
    },
    location: { reload: jest.fn() },
  };
  new Function("window", RELOAD_ON_NEW_VERSION)(page);
  const failed = (target: unknown) => listeners.forEach((listener) => listener({ target }));
  return { page, failed };
}

const STYLES = { tagName: "LINK", href: "https://vector.example/_next/static/chunks/9c1a2374ba371fce.css" };
const CODE = { tagName: "SCRIPT", src: "https://vector.example/_next/static/chunks/0f3c1a.js" };

let now = 1_000_000;
beforeEach(() => {
  now = 1_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => now);
});
afterEach(() => jest.restoreAllMocks());

it("reloads the page when its styles are gone", () => {
  const { page, failed } = pageWithScript();
  failed(STYLES);
  expect(page.location.reload).toHaveBeenCalledTimes(1);
});

it("reloads the page when a piece of its code is gone", () => {
  const { page, failed } = pageWithScript();
  failed(CODE);
  expect(page.location.reload).toHaveBeenCalledTimes(1);
});

it("leaves the page alone when anything else fails: a picture from elsewhere, or an error in the page", () => {
  const { page, failed } = pageWithScript();
  failed({ tagName: "IMG", src: "https://pictures.example/kit-moss.png" });
  failed(page); // An error thrown by the page's code is reported on the window itself.
  expect(page.location.reload).not.toHaveBeenCalled();
});

it("reloads once, not again and again, when the new version is missing the file too", () => {
  const { page, failed } = pageWithScript();
  failed(STYLES);
  // The reloaded page fails the same way a few seconds later.
  const reloaded = pageWithScript();
  Object.assign(reloaded.page.sessionStorage, page.sessionStorage);
  now += 3_000;
  reloaded.failed(STYLES);
  failed(CODE);
  expect(page.location.reload).toHaveBeenCalledTimes(1);
  expect(reloaded.page.location.reload).not.toHaveBeenCalled();
});

it("reloads again for the next new version, later on", () => {
  const { page, failed } = pageWithScript();
  failed(STYLES);
  now += 60_000;
  failed(STYLES);
  expect(page.location.reload).toHaveBeenCalledTimes(2);
});
