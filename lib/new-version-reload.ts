/**
 * A page left open while a new version goes live still asks for its own version's styles and code,
 * and the address now has only the new version's. Without them the page loses its look, or stops
 * with "Application error". So when one of the app's own files fails to load, the page reloads
 * itself onto the new version: once, and not again within 10 seconds, so a file missing from the
 * new version too can't reload it over and over.
 *
 * It is plain code written into every page's head, so it runs before the app's own code, which is
 * what fails to load.
 */
export const RELOAD_ON_NEW_VERSION = `(function (w) {
  w.addEventListener("error", function (event) {
    var file = event.target && (event.target.src || event.target.href);
    if (typeof file !== "string" || file.indexOf("/_next/static/") < 0) return;
    try {
      var last = Number(w.sessionStorage.getItem("vector-reloaded-at")) || 0;
      if (Date.now() - last < 10000) return;
      w.sessionStorage.setItem("vector-reloaded-at", String(Date.now()));
    } catch (e) {
      return;
    }
    w.location.reload();
  }, true);
})(window);`;
