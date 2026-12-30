// The tabs a page opened from a tab can be opened from (docs/design.md › The header). Not a client
// module, so a server page can read its `from` address part with fromTab.

/** The first screen of each tab a page can be opened from. */
export const TAB_HOME = { home: "/command", stats: "/stats" } as const;

export type FromTab = keyof typeof TAB_HOME;

/**
 * The tab named by a page's `from` address part: Stats when it says so, Home otherwise. The app's
 * own links to such a page always say which tab they're on, so a page with no `from` was opened
 * from outside the app.
 */
export function fromTab(from: string | string[] | undefined): FromTab {
  return from === "stats" ? "stats" : "home";
}
