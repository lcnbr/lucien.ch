// Light/dark theme toggle: follows the OS setting until the reader toggles it,
// persists the choice in localStorage, and keeps giscus comments and other tabs
// in sync. An inline script in <head> (lib/base.typ) applies the stored choice
// before first paint to avoid a flash.
(function () {
  const KEY = "theme";
  const root = document.documentElement;
  const media = matchMedia("(prefers-color-scheme: dark)");
  let pendingGiscusSync = false;

  const effective = () => {
    const t = root.dataset.theme;
    return t === "light" || t === "dark" ? t : (media.matches ? "dark" : "light");
  };

  function giscusThemeUrl(theme) {
    const file = theme === "light" ? "/assets/giscus-light.css"
      : theme === "dark" ? "/assets/giscus-dark.css"
      : "/assets/giscus.css";
    return new URL(file, location.href).href;
  }

  function postGiscusTheme(frame) {
    if (!frame || !frame.contentWindow) return false;
    frame.contentWindow.postMessage(
      { giscus: { setConfig: { theme: giscusThemeUrl(root.dataset.theme) } } },
      "https://giscus.app"
    );
    return true;
  }

  function syncGiscus() {
    const frame = document.querySelector(".comments iframe.giscus-frame");
    if (!frame || frame.classList.contains("giscus-frame--loading")) {
      // Lazy iframe hasn't loaded yet; sync as soon as giscus announces itself.
      pendingGiscusSync = true;
      return;
    }
    pendingGiscusSync = false;
    postGiscusTheme(frame);
  }

  function syncButtons() {
    const next = effective() === "dark" ? "light" : "dark";
    const label = `Switch to ${next} mode`;
    document.querySelectorAll(".theme-toggle").forEach(btn => {
      btn.setAttribute("aria-label", label);
      btn.title = label;
    });
  }

  function apply(theme, save) {
    if (theme === "light" || theme === "dark") {
      root.dataset.theme = theme;
      if (save) try { localStorage.setItem(KEY, theme); } catch {}
    } else {
      delete root.dataset.theme;
      if (save) try { localStorage.removeItem(KEY); } catch {}
    }
    syncButtons();
    syncGiscus();
  }

  document.addEventListener("click", e => {
    if (!e.target.closest(".theme-toggle")) return;
    apply(effective() === "dark" ? "light" : "dark", true);
  });

  window.addEventListener("message", e => {
    if (!pendingGiscusSync || e.origin !== "https://giscus.app") return;
    if (!e.data || typeof e.data !== "object" || !e.data.giscus) return;
    const frame = document.querySelector(".comments iframe.giscus-frame");
    if (frame && postGiscusTheme(frame)) pendingGiscusSync = false;
  });

  window.addEventListener("storage", e => {
    if (e.key === KEY) apply(e.newValue, false);
  });

  if (media.addEventListener) media.addEventListener("change", syncButtons);
  syncButtons();
})();
