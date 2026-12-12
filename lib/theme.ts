export const THEME_STORAGE_KEY = "pb-theme:v1"

/** Runs before paint so the saved theme does not flash. */
export const themeBootScript = `(() => {
  try {
    var theme = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
    var light = theme === "light";
    var root = document.documentElement;
    if (light) root.classList.add("light-mode");
    root.style.colorScheme = light ? "light" : "dark";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", light ? "#f3efe4" : "#07141c");
  } catch (e) {}
})();`
