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
  const scriptEl = document.currentScript;
  const SITE_ROOT = new URL("../", scriptEl ? scriptEl.src : location.origin + "/assets/");
  const GRAPH_SRC = new URL("assets/graph.js" + (scriptEl ? new URL(scriptEl.src).search : ""), SITE_ROOT).href;
  const NON_PAGE_EXT = /\.(pdf|xml|json|zip|png|jpe?g|gif|svg|webp|avif|ico|css|js|mjs|woff2?|ttf|otf|wasm|gz|tar|txt|bib|csv)$/i;
  let dock = null, frame = null, published = null, graphScript = null;

  function siteUrlInfo(raw) {
    if (!raw) return null;
    let u;
    try { u = new URL(raw, location.href); } catch { return null; }
    if (u.origin !== SITE_ROOT.origin) return null;
    const base = SITE_ROOT.pathname.replace(/\/?$/, "/");
    if (!u.pathname.startsWith(base)) return null;
    let rel = "/" + u.pathname.slice(base.length);
    rel = rel.replace(/\/index\.html$/i, "/");
    if (rel !== "/" && !rel.endsWith("/") && !/\.[^/]+$/.test(rel)) rel += "/";
    if (rel === "/edit/" && u.hash) {
      const editPath = decodeURIComponent(u.hash.replace(/^#!?/, ""));
      return editPath ? { editPath } : null;
    }
    if (rel === "/edit/" || rel.startsWith("/edit/") || rel.startsWith("/assets/") ||
        rel.startsWith("/pagefind/") || rel.startsWith("/talks/") || NON_PAGE_EXT.test(rel)) return null;
    return { url: rel, anchor: u.hash ? decodeURIComponent(u.hash.slice(1)) : "" };
  }
  const normPath = raw => siteUrlInfo(raw)?.url || raw;
  function siteHref(url, anchor = "") {
    const u = new URL(url.replace(/^\//, ""), SITE_ROOT);
    if (/\/index\.html$/.test(location.pathname) && u.pathname.endsWith("/")) u.pathname += "index.html";
    if (anchor) u.hash = "#" + encodeURIComponent(anchor);
    return u.href;
  }

  const initialUrl = normPath(location.href);
  const initialPath = decodeURIComponent(new URL(link.href, location.href).hash.replace(/^#!?/, ""));
  let currentNav = { url: initialUrl, path: initialPath, localDraft: false, browseOnly: false };

  function ensureGraphs(scope) {
    if (!scope.querySelector(".garden-graph, .local-graph")) return;
    if (typeof window.__lucienDrawGraphs === "function") { window.__lucienDrawGraphs(scope); return; }
    if (!graphScript) {
      graphScript = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = GRAPH_SRC;
        s.onload = resolve; s.onerror = reject;
        document.head.append(s);
      }).catch(() => { graphScript = null; });
    }
    graphScript.then(() => { if (typeof window.__lucienDrawGraphs === "function") window.__lucienDrawGraphs(scope); });
  }

  function syncHeader(nextDoc) {
    const byUrl = new Map([...nextDoc.querySelectorAll(".site-header nav a[href]")]
      .map(a => [normPath(a.getAttribute("href")), a.getAttribute("aria-current")]));
    for (const a of document.querySelectorAll(".site-header nav a[href]")) {
      const cur = byUrl.get(normPath(a.getAttribute("href")));
      if (cur) a.setAttribute("aria-current", cur);
      else a.removeAttribute("aria-current");
    }
  }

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
    const startPath = decodeURIComponent(u.hash.replace(/^#!?/, ""));
    u.hash = "#!" + startPath;
    frame.src = u.href;
    dock.append(handle, frame);
    document.body.append(dock);
    dragToResize(handle);
    history.replaceState({ lucienEdit: true, path: startPath, url: normPath(location.href) }, "", location.href);
    // Two frames so the start position is painted before the transition begins.
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("editing")));
    frame.addEventListener("load", () => { try { frame.contentWindow.focus(); } catch {} }, { once: true });
  }

  function close() {
    if (!dock) return;
    setCookie(false);
    root.classList.remove("editing");
    const d = dock; dock = null; frame = null;
    const navigatedAway = currentNav.url !== initialUrl;
    if (navigatedAway && !currentNav.localDraft) {
      d.remove();
      location.reload();
      return;
    }
    if (!navigatedAway && published) {
      main.replaceChildren(...published.nodes);
      document.title = published.title;
      document.body.className = published.bodyClass;
      document.querySelectorAll(".site-header nav a").forEach((a, i) => {
        const cur = published.navCurrents[i];
        if (cur) a.setAttribute("aria-current", cur);
        else a.removeAttribute("aria-current");
      });
      link.href = published.editHref;
      published = null;
    } else if (navigatedAway) {
      published = null;
    }
    setTimeout(() => d.remove(), 400);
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
      const nextDoc = new DOMParser().parseFromString(m.html, "text/html");
      const next = nextDoc.querySelector("main");
      if (next) {
        // Restore the live nodes (including graph listeners) when closing on the original page.
        if (!published) {
          published = {
            nodes: [...main.childNodes],
            title: document.title,
            bodyClass: document.body.className,
            navCurrents: [...document.querySelectorAll(".site-header nav a")].map(a => a.getAttribute("aria-current")),
            editHref: link.href,
          };
        }
        document.querySelectorAll(".hover-card").forEach(el => el.remove());
        main.innerHTML = next.innerHTML;
        if (nextDoc.title) document.title = nextDoc.title;
        if (nextDoc.body?.className) document.body.className = nextDoc.body.className;
        syncHeader(nextDoc);
        if (m.path) link.href = new URL("edit/#" + m.path, SITE_ROOT).href;
        const targetUrl = m.url || currentNav.url;
        currentNav = { url: targetUrl, path: m.path || null, localDraft: !!m.localDraft, browseOnly: !!m.browseOnly };
        if (targetUrl && !m.fromHistory && targetUrl !== normPath(location.href)) {
          history.pushState({ lucienEdit: true, path: m.path || null, url: targetUrl }, "", siteHref(targetUrl, m.anchor || ""));
        }
        ensureGraphs(main);
        window.__lucienInitLightbox?.(main);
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
  function sendNav(info) {
    if (!frame || !info) return false;
    if (info.editPath) {
      frame.contentWindow.postMessage({ type: "open-source", path: info.editPath }, location.origin);
      return true;
    }
    if (info.url) {
      frame.contentWindow.postMessage({ type: "open-url", url: info.url, anchor: info.anchor || "" }, location.origin);
      return true;
    }
    return false;
  }
  document.addEventListener("click", e => {
    if (!dock || !frame || e.defaultPrevented || !wants(e)) return;
    if (e.target.closest(".compare-range, .filmstrip-btn")) return;
    const photoEl = e.target.closest("[data-photo-file]");
    if (photoEl && main.contains(photoEl) && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      frame.contentWindow.postMessage({ type: "focus-photo", file: photoEl.dataset.photoFile }, location.origin);
      return;
    }
    const target = e.target.closest("a[href]");
    if (!target || target.hasAttribute("download") || target.closest(".edit-dock")) return;
    if (target.dataset.editPath) {
      e.preventDefault();
      frame.contentWindow.postMessage({ type: "open-source", path: target.dataset.editPath, anchor: target.dataset.editAnchor || "" }, location.origin);
      return;
    }
    const rawHref = target.getAttribute("href") || "";
    if (rawHref.startsWith("#")) return;
    const linkTarget = target.getAttribute("target");
    if (linkTarget && linkTarget !== "_self") return;
    if (sendNav(siteUrlInfo(target.href))) e.preventDefault();
  });
  window.addEventListener("lucien:navigate", e => {
    if (dock && frame && e.detail?.url && sendNav(siteUrlInfo(e.detail.url))) e.preventDefault();
  });
  window.addEventListener("popstate", e => {
    if (!dock || !frame) return;
    const anchor = location.hash ? decodeURIComponent(location.hash.slice(1)) : "";
    const info = siteUrlInfo(location.href);
    const nextUrl = info?.url || normPath(location.href);
    const nextPath = e.state?.path || null;
    if (nextUrl === currentNav.url && (!nextPath || nextPath === currentNav.path)) return;
    if (nextPath) {
      frame.contentWindow.postMessage({ type: "open-source", path: nextPath, anchor, fromHistory: true }, location.origin);
    } else if (info?.url) {
      frame.contentWindow.postMessage({ type: "open-url", url: info.url, anchor: info.anchor || anchor, fromHistory: true }, location.origin);
    }
  });
  link.addEventListener("click", e => { if (!dock && wants(e)) { e.preventDefault(); open(); } });
  window.addEventListener("lucien:edit", () => open());
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && dock && !document.querySelector("dialog[open]")) close();
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if ((e.key === "e" || e.key === "E") && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && !dock) { e.preventDefault(); open(); }
  });
})();
