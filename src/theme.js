// A classic, synchronous script in <head>, not part of the options.js module:
// modules are deferred, so the page would paint in the wrong theme first,
// which is a white flash for someone who chose dark. With no saved choice, or
// if storage is blocked, the system setting decides.
(function () {
  let theme = null;
  try {
    theme = localStorage.getItem("theme");
  } catch {
    theme = null;
  }
  if (theme !== "dark" && theme !== "light") {
    theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  document.documentElement.dataset.theme = theme;
})();
