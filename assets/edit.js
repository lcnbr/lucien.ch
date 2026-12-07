// Edit in place: "Edit" slides the browser editor in from the right, docked
// beside this page, without leaving it. The page reflows to the left and its
// content is replaced live by each compile; closing restores the published page.
// The editor itself lives at /edit/ (opened with #!path it runs as this panel).
(function () {
  const link = document.querySelector("a.edit-link");
  const main = document.querySelector("main");
  if (!link || !main) return;
  const root = document.documentElement;
  const W_KEY = "edit.panelWidth";
  let dock = null, frame = null, published = null;

  // A tab on the right edge, so the editor is one click away from anywhere on the page.
  const tab = document.createElement("button");
  tab.type = "button"; tab.className = "edit-tab"; tab.title = "Edit this page (E)";
  tab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg><span>Edit</span>';
  document.body.append(tab);
  // On phones the tab is a button over the text, so it only shows in a
  // browser that has saved a GitHub token in the editor (the author's);
  // everyone else has the Edit link in the footer.
  try { if (localStorage.getItem("edit.token")) root.classList.add("edit-author"); } catch {}

  // The editor compiles in a worker only on a cross-origin isolated page.
  // Pages are served isolated only while the edit=1 cookie is set
  // (functions/_middleware.js), since isolation blocks the comments iframe
  // for readers. So Edit sets a one-shot cookie and reloads, and the cookie is
  // cleared immediately on load so other tabs and later navigations get normal
  // non-isolated pages where comments work.
  const REOPEN = "edit.reopen";
  const hasCookie = () => /(?:^|;\s*)edit=1(?:;|$)/.test(document.cookie);
  const setCookie = on => { document.cookie = "edit=" + (on ? "1; max-age=60" : "; max-age=0") + "; path=/; SameSite=Lax"; };

  function open(fromReopen = false) {
    if (dock) return;
    if (!self.crossOriginIsolated && !fromReopen) {
      setCookie(true);
      try { sessionStorage.setItem(REOPEN, "1"); } catch {}
      location.reload();
      return;
    }
    try { const w = localStorage.getItem(W_KEY); if (w) root.style.setProperty("--edit-w", w); } catch {}
    dock = document.createElement("div");
    dock.className = "edit-dock";
    const handle = document.createElement("div");
    handle.className = "edit-dock-handle"; handle.setAttribute("role", "separator"); handle.setAttribute("aria-label", "Resize editor");
    frame = document.createElement("iframe");
    frame.title = "Editor";
    const u = new URL(link.href, location.href);
    u.hash = "#!" + u.hash.slice(1);
    frame.src = u.href;
    dock.append(handle, frame);
    document.body.append(dock);
    dragToResize(handle);
    // Two frames so the start position is painted before the transition begins.
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("editing")));
    frame.addEventListener("load", () => { try { frame.contentWindow.focus(); } catch {} }, { once: true });
  }

  function close() {
    if (!dock) return;
    setCookie(false);
    root.classList.remove("editing");
    const d = dock; dock = null; frame = null;
    if (published) { main.replaceChildren(...published); published = null; }
    setTimeout(() => d.remove(), 400);
    tab.focus({ preventScroll: true });
  }

  function dragToResize(handle) {
    handle.addEventListener("pointerdown", e => {
      handle.setPointerCapture(e.pointerId);
      root.classList.add("edit-resizing");
      const move = ev => {
        const w = Math.round(Math.min(Math.max(window.innerWidth - ev.clientX, 340), window.innerWidth - 240)) + "px";
        root.style.setProperty("--edit-w", w);
        try { localStorage.setItem(W_KEY, w); } catch {}
      };
      const up = () => { root.classList.remove("edit-resizing"); handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); };
      handle.addEventListener("pointermove", move); handle.addEventListener("pointerup", up);
    });
  }

  // Compiled pages and close requests from the editor.
  window.addEventListener("message", e => {
    if (!frame || e.source !== frame.contentWindow) return;
    const m = e.data || {};
    if (m.source !== "lucien-edit") return;
    if (m.type === "close") close();
    if (m.type === "preview" && typeof m.html === "string") {
      const next = new DOMParser().parseFromString(m.html, "text/html").querySelector("main");
      if (next) {
        // Restore the live nodes (including graph listeners) when the dock closes.
        if (!published) published = [...main.childNodes];
        main.innerHTML = next.innerHTML;
        const anchor = m.anchor && document.getElementById(m.anchor);
        if (anchor && main.contains(anchor)) anchor.scrollIntoView();
        else if (m.changedPage) window.scrollTo(0, 0);
      }
    }
  });

  // Reopen the dock after the reload that made this page isolated, and clear
  // the one-shot cookie immediately so other tabs/navigations aren't stuck in
  // COEP isolation (which blocks giscus comments). If a stale edit=1 cookie
  // isolated a normal page load, clear it and reload once to restore comments.
  let reopen = false;
  try { if (sessionStorage.getItem(REOPEN)) { sessionStorage.removeItem(REOPEN); reopen = true; } } catch {}
  if (hasCookie()) {
    setCookie(false);
    if (!reopen && self.crossOriginIsolated) { location.reload(); return; }
  }
  if (reopen) open(true);

  const wants = e => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  main.addEventListener("click", e => {
    const target = e.target.closest("a[data-edit-path]");
    if (frame && published && target && wants(e)) {
      e.preventDefault();
      frame.contentWindow.postMessage({ type: "open-source", path: target.dataset.editPath, anchor: target.dataset.editAnchor }, location.origin);
    }
  });
  link.addEventListener("click", e => { if (wants(e)) { e.preventDefault(); open(); } });
  tab.addEventListener("click", () => open());
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && dock) close();
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if ((e.key === "e" || e.key === "E") && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && !dock) { e.preventDefault(); open(); }
  });
})();
